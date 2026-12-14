import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test("balão do mapa aparece acima da página, fora dos limites do mapa, e mantém rolagem", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions: ["tracking.view", "vehicles.view"] }
  await page.route("**/api/v1/fleet/**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: { me, types: [], configs: [], trips: [], records: [], vehicles: [{ id: "van", plate: "JAN9J86", model: "Fiorino Endurance", details: {}, activeTrip: null, telemetry: { latitude: -29.9, longitude: -51.1, speed: 0, ignition: false, fresh: false, odometer: 161914, observedAt: "2026-11-17T02:33:00Z" } }], integration: { configured: true, error: "", units: [] } } } })
  })
  await page.goto("/frotas/rastreamento")
  await expect(page.locator('[data-map-provider="google"]')).toBeVisible()
  await page.getByRole("button", { name: "Localizar JAN9J86 no mapa", exact: true }).click()
  const popup = page.locator(".fleet-map-popup-content")
  await expect(popup).toBeVisible({ timeout: 30000 })
  await expect(popup.getByRole("link", { name: "JAN9J86", exact: true })).toHaveAttribute("href", "/frotas/veiculos/van")
  await expect(popup.getByRole("link", { name: "Ver veículo", exact: true })).toHaveCount(0)
  await expect(popup.locator(".border-t")).toHaveCount(0)
  const overlay = page.locator("[data-fleet-map-popup]")
  expect(await overlay.evaluate(element => getComputedStyle(element).padding)).toBe("16px")
  expect(await popup.locator("section").evaluate(element => ({ width: element.clientWidth, parent: element.parentElement!.clientWidth, padding: getComputedStyle(element).padding }))).toEqual({ width: 286, parent: 286, padding: "0px" })
  await expect.poll(() => overlay.evaluate(element => element.matches(":popover-open"))).toBe(true)
  expect(await overlay.evaluate(element => element.closest("[data-map-provider]") === null)).toBe(true)
  const map = page.getByRole("region", { name: "Localização da frota", exact: true })
  await expect.poll(async () => (await overlay.boundingBox())!.y < (await map.boundingBox())!.y).toBe(true)
  expect(await overlay.evaluate(element => {
    const box = element.getBoundingClientRect()
    return element.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 10))
  })).toBe(true)
  expect(await popup.evaluate((element) => {
    const style = getComputedStyle(element)
    return { scrollbar: style.scrollbarWidth, horizontal: style.overflowX, vertical: style.overflowY, webkit: getComputedStyle(element, "::-webkit-scrollbar").display }
  })).toEqual({ scrollbar: "none", horizontal: "hidden", vertical: "auto", webkit: "none" })
  await page.screenshot({ path: "test-results/fleet-map-popup-above-map.png", animations: "disabled" })
  // A smaller map can still scroll through every field with wheel/touch.
  expect(await popup.evaluate((element) => {
    const previous = (element as HTMLElement).style.maxHeight
    ;(element as HTMLElement).style.maxHeight = "80px"
    element.scrollTop = 30
    const scrolled = element.scrollTop > 0
    ;(element as HTMLElement).style.maxHeight = previous
    return scrolled
  })).toBe(true)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await map.scrollIntoViewIfNeeded()
    await expect(overlay).toBeVisible()
    const bounds = (await overlay.boundingBox())!
    expect(bounds.x).toBeGreaterThanOrEqual(0)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
    expect(bounds.y).toBeGreaterThanOrEqual(0)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(844)
  }
  await popup.getByRole("button", { name: "Fechar informações do veículo", exact: true }).click()
  await expect(overlay).toBeHidden()
  await page.goto("/frotas/veiculos")
  await expect(overlay).toHaveCount(0)
})
