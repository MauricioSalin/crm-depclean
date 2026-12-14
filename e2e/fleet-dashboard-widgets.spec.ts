import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

for (const width of [1440, 1024, 768, 390, 320]) test(`dashboard separa operação e previsões em widgets com filtros ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 })
  const now = Date.now()
  await page.clock.install({ time: now })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
  const date = (days: number) => new Date(Date.parse(today) + days * 86400000).toISOString().slice(0, 10)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view", "trips.view", "maintenance.view", "alerts.view"], profileId: "fleet-admin" }
  const vehicles = [
    { id: "v1", plate: "ABC1D23", driverId: "ana", driverName: "Ana", odometer: 100000, usageMinutes: 135 },
    { id: "v2", plate: "DEF4G56", driverId: "bruno", driverName: "Bruno", odometer: 50000, usageMinutes: 1560 },
    { id: "v3", plate: "GHI7J89", driverId: "carla", driverName: "Carla", odometer: 40000, usageMinutes: 35 },
  ].map(item => ({ ...item, typeId: "heavy", model: "Veículo de teste", details: {}, detailsRevision: 0, activeTrip: { id: `trip-${item.id}`, vehicleId: item.id, driverId: item.driverId, driverName: item.driverName, startedAt: new Date(now - item.usageMinutes * 60000).toISOString(), status: "active" }, telemetry: { fresh: true, odometer: item.odometer, latitude: -30, longitude: -51, ignition: false, speed: 0 } }))
  let release!: () => void
  const maintenanceReady = new Promise<void>(resolve => { release = resolve })
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) { await route.fulfill({ json: { success: true, data: me } }); return }
    if (url.searchParams.get("part") === "maintenance") await maintenanceReady
    await route.fulfill({ json: { success: true, data: { me, vehicles, types: [{ id: "heavy", name: "Caminhão" }], configs: [], trips: [], records: [{ id: "historical", kind: "maintenance", vehicleId: "v1", name: "Histórico sem previsão", data: { executedAt: "2025-01-01", amount: 450 } }], maintenanceForecasts: [
      { id: "oil", vehicleId: "v1", typeId: "oil", name: "Troca de óleo", nextDate: date(10), nextOdometer: 100500 },
      { id: "tires", vehicleId: "v1", typeId: "tires", name: "Troca de pneus", nextDate: date(-2), nextOdometer: null },
      { id: "battery", vehicleId: "v2", typeId: "battery", name: "Troca de bateria", nextDate: date(60), nextOdometer: 55000 },
    ], integration: { configured: true, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas")
  const operation = page.getByTestId("fleet-operation-widget"), maintenance = page.getByTestId("fleet-upcoming-maintenance-widget")
  await expect(operation).toBeVisible()
  await expect(page.getByRole("status", { name: "Carregando Próximas manutenções", exact: true })).toBeVisible()
  await expect(operation.getByTestId("fleet-active-vehicle")).toHaveCount(3)
  await expect(operation.getByText("35 min em uso", { exact: true })).toBeVisible()
  await expect(operation.getByText("2 h 15 min em uso", { exact: true })).toBeVisible()
  await expect(operation.getByText("1 dia 2 h em uso", { exact: true })).toBeVisible()
  await expect(operation).not.toContainText("24h+")
  release()
  await expect(maintenance).toBeVisible()
  await expect(maintenance.getByTestId("fleet-maintenance-forecast")).toHaveCount(3)
  await expect(maintenance.locator("table")).toHaveCount(0)
  await expect(maintenance).not.toContainText("R$")
  await expect(maintenance).not.toContainText("Histórico sem previsão")
  await expect(maintenance.getByText("Faltam 500 km", { exact: false })).toBeVisible()
  await expect(maintenance.getByTestId("fleet-maintenance-forecast").first()).toContainText("Troca de pneus")
  for (const [widget, itemId] of [[operation, "fleet-active-vehicle"], [maintenance, "fleet-maintenance-forecast"]] as const) {
    const items = widget.getByTestId(itemId)
    const first = items.nth(0), second = items.nth(1), third = items.nth(2)
    const firstBounds = (await first.boundingBox())!, secondBounds = (await second.boundingBox())!, thirdBounds = (await third.boundingBox())!
    if (width === 1440 || width === 768) {
      expect(Math.abs(firstBounds.y - secondBounds.y)).toBeLessThan(2)
      expect(secondBounds.x).toBeGreaterThanOrEqual(firstBounds.x + firstBounds.width)
      expect(thirdBounds.y).toBeGreaterThanOrEqual(firstBounds.y + firstBounds.height)
    } else {
      expect(secondBounds.y).toBeGreaterThanOrEqual(firstBounds.y + firstBounds.height)
      expect(Math.abs(secondBounds.x - firstBounds.x)).toBeLessThan(2)
    }
    const border = await widget.evaluate(node => getComputedStyle(node).borderTopColor)
    const background = await first.evaluate(node => getComputedStyle(node).backgroundColor)
    await expect(first).toHaveCSS("border-top-width", "1px")
    await expect(first).toHaveCSS("border-top-color", border)
    const radius = await widget.evaluate(node => getComputedStyle(node).borderTopLeftRadius)
    await expect(first).toHaveCSS("border-top-left-radius", radius)
    await first.hover()
    await expect(first).not.toHaveCSS("border-top-color", border)
    await expect(first).toHaveCSS("background-color", background)
    await page.getByRole("heading", { name: "Dashboard", exact: true }).hover()
    await expect(first).toHaveCSS("border-top-color", border)
    expect(await widget.evaluate(node => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
  }
  await page.getByTestId("fleet-dashboard-widgets").scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-dashboard-items-${width}.png`, animations: "disabled" })
  const boundsA = (await operation.boundingBox())!, boundsB = (await maintenance.boundingBox())!
  if (width >= 1024) {
    expect(Math.abs(boundsA.y - boundsB.y)).toBeLessThan(2)
    expect(boundsB.x).toBeGreaterThanOrEqual(boundsA.x + boundsA.width)
    expect(Math.abs(boundsA.height - boundsB.height)).toBeLessThan(2)
  } else {
    expect(boundsB.y).toBeGreaterThanOrEqual(boundsA.y + boundsA.height)
    expect(Math.abs(boundsA.x - boundsB.x)).toBeLessThan(2)
  }
  await maintenance.getByRole("combobox", { name: "Situação das próximas manutenções", exact: true }).click()
  await page.getByRole("option", { name: "Vencidas", exact: true }).click()
  await expect(maintenance.getByTestId("fleet-maintenance-forecast")).toHaveCount(1)
  await maintenance.getByRole("combobox", { name: "Veículo das próximas manutenções", exact: true }).click()
  await page.getByRole("option", { name: "DEF4G56", exact: true }).click()
  await expect(maintenance.getByText("Nenhuma previsão para estes filtros.", { exact: true })).toBeVisible()
  await maintenance.getByRole("combobox", { name: "Situação das próximas manutenções", exact: true }).click()
  await page.getByRole("option", { name: "Todas as situações", exact: true }).click()
  await expect(maintenance.getByTestId("fleet-maintenance-forecast")).toHaveCount(1)
  await expect(maintenance.getByText("Troca de bateria", { exact: true })).toBeVisible()
  await operation.getByRole("combobox", { name: "Motorista em operação", exact: true }).click()
  await page.getByRole("option", { name: "Bruno", exact: true }).click()
  await expect(operation.getByTestId("fleet-active-vehicle")).toHaveCount(1)
  await expect(operation.getByText("1 dia 2 h em uso", { exact: true })).toBeVisible()
  await operation.getByRole("combobox", { name: "Motorista em operação", exact: true }).click()
  await expect(page.getByRole("option", { name: "Bruno", exact: true })).toHaveAttribute("data-current", "true")
  await expect(page.getByRole("listbox").locator(".lucide-check")).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.clock.fastForward(3600000)
  await expect(operation.getByText("1 dia 3 h em uso", { exact: true })).toBeVisible()
  await expect(page.locator('[data-slot="popover-content"]')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.getByTestId("fleet-dashboard-widgets").scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-dashboard-widgets-${width}.png` })
  expect(errors).toEqual([])
})
