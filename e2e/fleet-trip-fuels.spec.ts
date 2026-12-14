import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

async function fixture(page: Page, canView = true) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions: ["vehicles.view", "trips.view", "incidents.view", ...(canView ? ["fuels.view"] : [])] }
  const trip = { id: "use-history", vehicleId: "v1", driverId: "driver", driverName: "Motorista do uso", status: "completed", startedAt: "2026-11-18T10:00:00Z", endedAt: "2026-11-18T12:00:00Z", startOdometer: 1000, endOdometer: 1030, revision: 1, checklist: { items: [], answers: {} }, incidents: [{ id: "incident", description: "Ocorrência registrada no checkout", attachments: [] }] }
  const invoice = { id: "history-invoice", name: "comprovante-abastecimento-do-veiculo-durante-o-checkin-2026-11-18.pdf", url: "/api/v1/fleet/attachments/history-invoice", mimeType: "application/pdf" }
  const fuels = [
    { id: "fuel1", kind: "fuels", vehicleId: "v1", data: { tripId: trip.id, amount: 120.5, registeredAt: "2026-11-18T10:30:00Z", odometer: 1010, locationName: "Posto Central", invoice } },
    { id: "fuel2", kind: "fuels", vehicleId: "v1", data: { tripId: trip.id, amount: 80, registeredAt: "2026-11-18T11:30:00Z", odometer: 1020, locationName: "Posto da Avenida" } },
  ]
  const state = { requests: 0, fail: false, empty: false }
  await page.route("**/api/v1/fleet/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { data: me } })
    if (url.pathname.endsWith("/trips/use-history/fuels")) {
      state.requests++
      return state.fail ? route.fulfill({ status: 503, json: { message: "Consulta de abastecimentos indisponível." } }) : route.fulfill({ json: { data: state.empty ? [] : fuels } })
    }
    if (url.pathname.endsWith("/route")) return route.fulfill({ json: { data: { points: [], source: "wialon" } } })
    if (url.pathname.endsWith("/attachments/history-invoice")) return route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
    return route.fulfill({ json: { data: { me, vehicles: [{ id: "v1", plate: "ABC1D23", model: "Chevrolet Onix", typeId: "car", details: {}, telemetry: null, activeTrip: null }], trips: [trip], types: [], configs: [], records: [], integration: { configured: false, error: "", units: [] } } } })
  })
  return state
}

async function openHistory(page: Page) {
  await page.goto("/frotas/historico")
  await page.getByRole("button", { name: "ABC1D23", exact: true }).click()
  return page.getByRole("dialog", { name: "Registro de uso · ABC1D23", exact: true })
}

for (const width of [1440, 390, 320]) test(`abastecimentos do check-in aparecem após ocorrências no histórico ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 })
  const state = await fixture(page)
  const dialog = await openHistory(page)
  const section = dialog.getByRole("region", { name: "Abastecimentos deste uso", exact: true })
  await expect(section.getByRole("article")).toHaveCount(2)
  await expect(section.getByText("R$ 120,50", { exact: true })).toBeVisible()
  await expect(section.getByText("R$ 80,00", { exact: true })).toBeVisible()
  await expect(section.getByText("Total: R$ 200,50", { exact: true })).toBeVisible()
  await expect(section.getByText("Posto Central", { exact: true })).toBeVisible()
  await expect(section.getByText("Quilometragem: 1.010 km", { exact: true })).toBeVisible()
  await expect(section.getByRole("link", { name: /comprovante-abastecimento/ })).toHaveAttribute("href", /^blob:/)
  const occurrence = dialog.getByText("Ocorrência registrada no checkout", { exact: true })
  expect((await section.boundingBox())!.y).toBeGreaterThan((await occurrence.boundingBox())!.y)
  expect(state.requests).toBe(1)
  expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  await section.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-trip-fuels-${width}.png`, animations: "disabled" })
})

test("uso sem abastecimento exibe estado vazio depois das ocorrências", async ({ page }) => {
  const state = await fixture(page)
  state.empty = true
  const dialog = await openHistory(page)
  await expect(dialog.getByText("Nenhum abastecimento registrado durante este uso.", { exact: true })).toBeVisible()
})

test("falha na consulta permite tentar novamente sem esconder as ocorrências", async ({ page }) => {
  const state = await fixture(page)
  state.fail = true
  const dialog = await openHistory(page)
  await expect(dialog.getByRole("alert")).toContainText("Consulta de abastecimentos indisponível")
  await expect(dialog.getByText("Ocorrência registrada no checkout", { exact: true })).toBeVisible()
  state.fail = false
  await dialog.getByRole("button", { name: "Tentar novamente", exact: true }).click()
  await expect(dialog.getByRole("region", { name: "Abastecimentos deste uso", exact: true }).getByRole("article")).toHaveCount(2)
})

test("histórico não consulta ou exibe abastecimentos sem permissão", async ({ page }) => {
  const state = await fixture(page, false)
  const dialog = await openHistory(page)
  await expect(dialog.getByText("Ocorrência registrada no checkout", { exact: true })).toBeVisible()
  await expect(dialog.getByRole("region", { name: "Abastecimentos deste uso", exact: true })).toHaveCount(0)
  expect(state.requests).toBe(0)
})
