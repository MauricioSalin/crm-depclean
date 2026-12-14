import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

for (const width of [1440, 390]) test(`ficha mostra o motorista responsável e a observação ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view", "trips.view", "fuels.view"], profileId: "fleet-admin" }
  let responsibleDriverName: string | null = "Responsável selecionado no formulário"
  let fuels = [
    { id: "fuel-old", kind: "fuels", vehicleId: "v1", createdAt: "2026-11-17T12:00:00Z", data: { registeredAt: "2026-11-10T12:00:00Z" } },
    { id: "fuel-other", kind: "fuels", vehicleId: "v2", createdAt: "2026-11-17T12:00:00Z", data: { registeredAt: "2026-11-17T12:00:00Z" } },
    { id: "fuel-latest", kind: "fuels", vehicleId: "v1", createdAt: "2026-11-16T12:00:00Z", data: {} },
    { id: "maintenance", kind: "maintenance", vehicleId: "v1", createdAt: "2026-11-17T12:00:00Z", data: {} },
  ]
  await page.route("**/api/v1/fleet/**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    return route.fulfill({ json: { success: true, data: {
      me,
      vehicles: [{ id: "v1", typeId: "heavy", plate: "ABC1D23", model: "Caminhão", year: 2020, color: "Branco", details: { responsibleDriverId: responsibleDriverName ? "driver-responsible" : null, notes: "Dados consultados pela placa." }, responsibleDriverName, detailsRevision: 0, telemetry: null, activeTrip: null }],
      types: [{ id: "heavy", name: "Caminhão" }], configs: [],
      trips: [{ id: "trip1", vehicleId: "v1", driverId: "driver-frequent", driverName: "Motorista do histórico", status: "completed", startedAt: "2026-11-16T12:00:00Z", endedAt: "2026-11-16T13:00:00Z", incidents: [] }],
      records: new URL(route.request().url()).searchParams.get("part") === "fuels" ? fuels : [], integration: { configured: false, mode: "read_only", commandsEnabled: false, units: [], error: "" },
    } } })
  })
  await page.goto("/frotas/veiculos/v1")
  const label = page.getByText("Motorista responsável", { exact: true })
  await expect(label.locator("..")).toContainText(responsibleDriverName!)
  await expect(page.getByText("Motoristas frequentes", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Observação", { exact: true }).locator("..")).toContainText("Dados consultados pela placa.")
  const lastFuel = page.getByText("Último abastecimento", { exact: true }).locator("..")
  await expect(lastFuel).toContainText("16/11/2026, 09:00")
  await expect(page.getByText("Nível no tanque", { exact: true })).toHaveCount(0)
  await expect(page.getByText("Sem sensor de nível configurado", { exact: true })).toHaveCount(0)
  await label.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-vehicle-summary-${width}.png` })
  responsibleDriverName = null
  fuels = []
  await page.reload()
  await expect(label.locator("..")).toContainText("Sem motorista responsável")
  await expect(lastFuel).toContainText("Nenhum abastecimento registrado")
  await page.unrouteAll({ behavior: "ignoreErrors" })
})
