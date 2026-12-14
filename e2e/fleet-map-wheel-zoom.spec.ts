import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

for (const view of [
  { path: "/frotas/rastreamento", title: "Localização da frota" },
  { path: "/frotas/veiculos/wheel-zoom", title: "Localização de ABC1D23" },
]) test(`scroll amplia e reduz o mapa sem Ctrl em ${view.path}`, async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view", "tracking.view"], profileId: "fleet-admin" }
  await page.route("**/api/v1/fleet/**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    return route.fulfill({ json: { success: true, data: {
      me, types: [], configs: [], trips: [], records: [],
      vehicles: [{ id: "wheel-zoom", plate: "ABC1D23", model: "Fiorino", details: {}, activeTrip: null, telemetry: { latitude: -29.9, longitude: -51.1, speed: 0, ignition: false, fresh: true, observedAt: new Date().toISOString() } }],
      integration: { configured: true, mode: "read_only", commandsEnabled: false, units: [], error: "" },
    } } })
  })
  await page.goto(view.path)
  const map = page.getByRole("region", { name: view.title, exact: true })
  await expect(map.locator("[data-fleet-marker]")).toBeVisible({ timeout: 30000 })
  await map.scrollIntoViewIfNeeded()
  const mapsLink = map.locator('a[href*="maps.google.com/maps"]')
  const zoom = async () => Number(new URL((await mapsLink.getAttribute("href"))!).searchParams.get("z"))
  await expect.poll(zoom).toBe(15)
  const bounds = (await map.boundingBox())!
  // Hover an empty map area so no click or keyboard focus is needed.
  await page.mouse.move(bounds.x + bounds.width * 0.35, bounds.y + bounds.height * 0.35)
  const scrollBefore = await page.evaluate(() => window.scrollY)
  await page.mouse.wheel(0, -240)
  await expect.poll(zoom).toBeGreaterThan(15)
  const enlargedZoom = await zoom()
  await page.mouse.wheel(0, 240)
  await expect.poll(zoom).toBeLessThan(enlargedZoom)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore)
  await expect(map.getByText(/Pressione Ctrl/)).toBeHidden()
})
