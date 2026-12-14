import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

async function setup(page: Page) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions: ["tracking.view", "vehicles.view", "vehicles.edit"] }
  const vehicles = ["van", "truck"].map((kind, index) => ({
    id: kind, typeId: kind, plate: index ? "PRO1H55" : "JAN9J86", model: index ? "Cargo 2431 L" : "Fiorino Endurance", details: {},
    activeTrip: { id: `trip-${kind}`, vehicleId: kind, driverId: `driver-${kind}`, driverName: `Motorista ${index + 1}`, startedAt: "2026-11-16T12:00:00Z" },
    telemetry: { latitude: -29.9 - index * 0.01, longitude: -51.1, fresh: true, odometer: 161914 },
  }))
  await page.route("**/api/v1/fleet/**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: { me, vehicles, types: [{ id: "van", name: "Furgão" }, { id: "truck", name: "Caminhão" }], configs: [], trips: [], records: [], integration: { configured: true, error: "", units: [] } } } })
  })
}

test("operação mostra ícones sem fundo, cursor de clique e modal de mapa ampliada", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await setup(page)
  await page.goto("/frotas")
  const items = page.getByTestId("fleet-active-vehicle")
  await expect(items).toHaveCount(2)
  const assets = ["fiat-fiorino-endurance.webp", "ford-cargo-2431-l.webp"]
  for (const [index, asset] of assets.entries()) {
    await expect(items.nth(index).locator("img")).toHaveAttribute("src", `/frotas/official-v2/vehicles/${asset}`)
    await expect(items.nth(index)).toHaveCSS("cursor", "pointer")
    await expect(items.nth(index).locator("[data-vehicle-visual]")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  }
  await page.getByTestId("fleet-operation-widget").screenshot({ path: "test-results/fleet-operation-vehicle-icons.png", animations: "disabled" })
  await items.first().click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByRole("heading", { name: "Localização · JAN9J86" })).toBeVisible()
  await expect.poll(async () => (await dialog.boundingBox())!.width).toBeGreaterThan(1024)
  await expect.poll(async () => (await dialog.boundingBox())!.height).toBeGreaterThan(700)
  await expect.poll(async () => (await dialog.locator("[data-map-provider]").boundingBox())!.height).toBeGreaterThan(600)
  await expect(dialog.locator("[data-fleet-marker] img")).toBeVisible({ timeout: 30000 })
  await expect.poll(() => dialog.locator("[data-fleet-marker] img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  await page.screenshot({ path: "test-results/fleet-operation-expanded-map.png", animations: "disabled" })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(async () => (await dialog.boundingBox())!.width).toBeLessThan(390)
  const box = (await dialog.boundingBox())!
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.y + box.height).toBeLessThanOrEqual(844)
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/frotas/veiculos")
  await page.getByRole("tab", { name: "Visualizar em tabela", exact: true }).click()
  const icons = page.locator('[data-slot="fleet-row-icon"]')
  await expect(icons).toHaveCount(2)
  for (const icon of await icons.all()) await expect(icon).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await page.getByRole("button", { name: "Tipos de veículo", exact: true }).click()
  for (const icon of await page.getByRole("dialog").locator('[data-slot="fleet-row-icon"]').all()) await expect(icon).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
})
