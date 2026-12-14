import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test("mapa do perfil acompanha novas posições do veículo sem perder o zoom nem recriar o mapa", async ({ page }) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view", "tracking.view"], profileId: "fleet-admin" }
  let position = { latitude: -29.9, longitude: -51.1 }
  await page.route("**/api/v1/fleet/**", route => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    return route.fulfill({ json: { success: true, data: {
      me, types: [{ id: "truck", name: "Caminhão" }], configs: [], trips: [], records: [],
      vehicles: [{ id: "moving-truck", typeId: "truck", plate: "BCX3B87", model: "Cargo 2431 L", details: {}, detailsRevision: 0, activeTrip: null, telemetry: { ...position, speed: 40, ignition: true, fresh: true, odometer: 112914, observedAt: new Date().toISOString() } }],
      integration: { configured: true, mode: "read_only", commandsEnabled: false, units: [], error: "" },
    } } })
  })
  await page.goto("/frotas/veiculos/moving-truck")
  const map = page.getByRole("region", { name: "Localização de BCX3B87", exact: true })
  const marker = map.locator("[data-fleet-marker]")
  await expect(marker).toBeVisible({ timeout: 30000 })
  const originalMap = await map.elementHandle()
  const mapsLink = map.locator('a[href*="maps.google.com/maps"]')
  const zoom = async () => new URL((await mapsLink.getAttribute("href"))!).searchParams.get("z")
  await expect.poll(zoom).toBe("15")
  const mapRegion = map.getByRole("region", { name: "Mapa", exact: true })
  await mapRegion.focus()
  await mapRegion.press("-")
  await expect.poll(zoom).toBe("14")
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 })
    await map.scrollIntoViewIfNeeded()
    for (let update = 0; update < 2; update++) {
      position = { latitude: position.latitude - 0.3, longitude: position.longitude - 0.3 }
      const refreshed = page.waitForResponse(response => response.url().includes("/fleet/bootstrap") && new URL(response.url()).searchParams.get("part") === "telemetry")
      await page.getByRole("button", { name: "Abrir notificações", exact: true }).click()
      await refreshed
      await page.keyboard.press("Escape")
      await map.scrollIntoViewIfNeeded()
      await expect.poll(async () => {
        const center = new URL((await mapsLink.getAttribute("href"))!).searchParams.get("ll")!.split(",").map(Number)
        return Math.max(Math.abs(center[0] - position.latitude), Math.abs(center[1] - position.longitude))
      }).toBeLessThan(0.00001)
      await expect.poll(async () => {
        const point = (await marker.boundingBox())!, bounds = (await map.boundingBox())!
        return Math.max(Math.abs(point.x + point.width / 2 - bounds.x - bounds.width / 2), Math.abs(point.y + point.height / 2 - bounds.y - bounds.height / 2))
      }).toBeLessThan(30)
      await expect(marker).toBeInViewport()
      expect(await zoom()).toBe("14")
      expect(await originalMap!.evaluate(node => node.isConnected)).toBe(true)
    }
    await page.screenshot({ path: `test-results/fleet-vehicle-map-follow-${width}.png`, animations: "disabled" })
  }
  await page.unrouteAll({ behavior: "ignoreErrors" })
})
