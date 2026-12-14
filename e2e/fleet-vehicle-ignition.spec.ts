import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

async function fixture(page: Page) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const saved: Array<{ details: { requireCheckinForIgnition: boolean } }> = []
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view", "vehicles.edit"], profileId: "fleet-admin" }
  const vehicle = { id: "v1", typeId: "heavy", plate: "ABC1D23", model: "Caminhão", color: "Branco", year: 2020, details: {}, detailsRevision: 0, telemetry: null, activeTrip: null }
  await page.route("**/api/v1/fleet/**", async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.endsWith("/drivers")) return route.fulfill({ json: { success: true, data: [] } })
    if (request.method() === "PATCH" && url.pathname.endsWith("/vehicles/v1")) {
      const payload = request.postDataJSON()
      saved.push(payload)
      Object.assign(vehicle, payload, { detailsRevision: vehicle.detailsRevision + 1 })
      return route.fulfill({ json: { success: true, data: { id: vehicle.id } } })
    }
    return route.fulfill({ json: { success: true, data: { me, vehicles: [vehicle], types: [{ id: "heavy", name: "Caminhão" }], configs: [], trips: [], records: [], integration: { configured: true, mode: "read_only", commandsEnabled: false, units: [], error: "" } } } })
  })
  return saved
}

for (const width of [1440, 390, 320]) test(`exigência de check-in para ignição confirma ambas as alterações ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 })
  const saved = await fixture(page)
  await page.goto("/frotas/veiculos/v1")
  const edit = page.getByRole("button", { name: "Editar veículo", exact: true })
  await edit.click()
  const form = page.getByRole("dialog", { name: "Editar veículo · ABC1D23", exact: true })
  const setting = form.getByRole("checkbox", { name: /^Exigir check-in para ligar o veículo/ })
  await expect(setting).not.toBeChecked()
  await setting.click()
  const enable = page.getByRole("dialog", { name: "Exigir check-in para ligar o veículo?", exact: true })
  await expect(enable).toBeVisible()
  await expect(enable).toContainText("nenhum comando será enviado ao rastreador")
  await enable.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(setting).not.toBeChecked()
  expect(saved).toHaveLength(0)

  await setting.click()
  await enable.getByRole("button", { name: "Confirmar alteração", exact: true }).click()
  await expect(setting).toBeChecked()
  await form.getByRole("button", { name: "Cancelar", exact: true }).click()
  await edit.click()
  await expect(setting).not.toBeChecked()
  expect(saved).toHaveLength(0)

  await setting.click()
  await enable.getByRole("button", { name: "Confirmar alteração", exact: true }).click()
  await form.getByRole("button", { name: "Continuar", exact: true }).click()
  await form.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(form).toHaveCount(0)
  expect(saved[0].details.requireCheckinForIgnition).toBe(true)
  await page.reload()
  await edit.click()
  await expect(setting).toBeChecked()

  await setting.click()
  const disable = page.getByRole("dialog", { name: "Permitir ligar o veículo sem check-in?", exact: true })
  await expect(disable).toBeVisible()
  expect(await disable.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
  await page.screenshot({ path: `test-results/fleet-ignition-confirmation-${width}.png`, animations: "disabled" })
  await disable.getByRole("button", { name: "Cancelar", exact: true }).click()
  await expect(setting).toBeChecked()
  await setting.click()
  await disable.getByRole("button", { name: "Confirmar alteração", exact: true }).click()
  await expect(setting).not.toBeChecked()
  await form.getByRole("button", { name: "Continuar", exact: true }).click()
  await form.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(form).toHaveCount(0)
  expect(saved[1].details.requireCheckinForIgnition).toBe(false)
})
