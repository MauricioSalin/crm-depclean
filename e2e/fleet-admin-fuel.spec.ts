import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })
async function fixture(page: Page, role = "admin", active = false, canCreate = true) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const saved: any[] = []
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: role, permissions: ["vehicles.view", "fuels.view", ...(canCreate ? ["fuels.create", ...(role === "admin" ? ["fuels.create_from_profile"] : [])] : []), ...(active ? ["trips.view"] : [])], profileId: `fleet-${role}` }
  const trip = { id: "active-test", status: "active", vehicleId: "v1", driverId: me.id, driverName: me.name }
  const vehicles = [{ id: "v1", plate: "ABC1D23" }, { id: "v2", plate: "DEF4G56" }].map(vehicle => ({ ...vehicle, model: "Veículo de teste", typeId: "heavy", details: {}, detailsRevision: 0, activeTrip: active && vehicle.id === "v1" ? trip : null, telemetry: { fresh: active, odometer: 123456, latitude: null, longitude: null } }))
  const note = { id: "fuel-test-note", name: "nota-fiscal.png", url: "/api/v1/fleet/attachments/fuel-test-note", mimeType: "image/png" }
  await page.route("**/api/v1/fleet/**", async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith("/session")) { await route.fulfill({ json: { success: true, data: me } }); return }
    if (url.pathname.endsWith("/attachments") && request.method() === "POST") { await route.fulfill({ json: { success: true, data: [note] } }); return }
    if (url.pathname.endsWith("/attachments/fuel-test-note")) { await route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=", "base64") }); return }
    if (url.pathname.endsWith("/fuels") && request.method() === "POST") { saved.push(request.postDataJSON()); await route.fulfill({ json: { success: true, data: null } }); return }
    const records = url.searchParams.get("part") === "fuels" ? saved.map((data, index) => ({ id: `fuel-${index}`, kind: "fuels", vehicleId: data.vehicleId ?? "v1", name: "Abastecimento", createdAt: new Date().toISOString(), revision: 1, data: { ...data, odometer: 123456 } })) : []
    await route.fulfill({ json: { success: true, data: { me, vehicles, trips: active ? [trip] : [], types: [], configs: [], records, integration: { configured: true, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  return saved
}

for (const width of [1440, 390, 320]) test(`administrador registra abastecimento pela página escolhendo veículo ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 })
  const saved = await fixture(page)
  await page.goto("/frotas/abastecimentos")
  await page.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("button", { name: "Continuar", exact: true })).toBeDisabled()
  await dialog.getByRole("combobox", { name: "Veículo", exact: true }).click()
  await page.getByRole("option", { name: "DEF4G56 · Veículo de teste", exact: true }).click()
  await dialog.getByLabel("Valor total (R$)", { exact: true }).fill("250,75")
  await expect(dialog.getByRole("status")).toContainText("última quilometragem disponível")
  await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
  await page.screenshot({ path: `test-results/fleet-admin-fuel-form-${width}.png` })
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Registrar abastecimento", exact: true })).toBeDisabled()
  await dialog.locator('input[type="file"][aria-label="Nota fiscal do abastecimento"]').setInputFiles({ name: "nota-fiscal.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=", "base64") })
  await expect(dialog.getByText("nota-fiscal.png", { exact: true })).toBeVisible()
  await dialog.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(saved).toHaveLength(1)
  expect(saved[0].vehicleId).toBe("v2")
  expect(saved[0].amount).toBe(250.75)
  expect(saved[0].odometer).toBeUndefined()
  await expect(page.getByText("R$ 250,75", { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.screenshot({ path: `test-results/fleet-admin-fuel-${width}.png` })
  await page.goto("/frotas/abastecimentos?registrar=1")
  await expect(page.getByRole("dialog").getByRole("combobox", { name: "Veículo", exact: true })).toBeVisible()
})

test("motorista continua com veículo automático e check-in obrigatório", async ({ page }) => {
  await fixture(page, "driver", true)
  await page.goto("/frotas/abastecimentos")
  await page.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("combobox", { name: "Veículo", exact: true })).toHaveCount(0)
  await expect(dialog.getByText("ABC1D23", { exact: true })).toBeVisible()
})

test("motorista sem check-in não pode iniciar registro de abastecimento", async ({ page }) => {
  await fixture(page, "driver")
  await page.goto("/frotas/abastecimentos?registrar=1")
  await expect(page.getByRole("heading", { name: "Abastecimentos", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await expect(page.getByRole("dialog")).toHaveCount(0)
})

test("administrador sem permissão de criação não recebe o botão de abastecimento", async ({ page }) => {
  await fixture(page, "admin", false, false)
  await page.goto("/frotas/abastecimentos")
  await expect(page.getByRole("heading", { name: "Abastecimentos", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
})
