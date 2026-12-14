import { test, expect, type Page, type Locator } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

async function expectMapLoaded(map: Locator, route = false) {
  await map.scrollIntoViewIfNeeded()
  if (await map.locator("..").getAttribute("data-map-provider") === "google") {
    await expect(map.locator(".gm-style")).toBeVisible()
    if (route) {
      await expect(map.locator("gmp-advanced-marker")).toHaveCount(2)
      await expect(map.getByText("Retorno", { exact: true })).toBeVisible()
    } else await expect.poll(() => map.locator("gmp-advanced-marker").count()).toBeGreaterThan(1)
  } else {
    await expect(map.locator(".leaflet-overlay-pane path").first()).toBeVisible()
    await expect.poll(() => map.locator("img.leaflet-tile-loaded").count(), { timeout: 15000 }).toBeGreaterThan(0)
  }
}

async function login(page: Page, role: string) {
  const accounts = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8"))
  const account = accounts.find((entry: any) => entry.role === role)
  const response = await page.request.post("http://127.0.0.1:3433/api/v1/auth/login", {
    data: { identifier: account.email, password: account.password },
  })
  expect(response.ok()).toBe(true)
  const { data } = await response.json()
  await page.addInitScript((session) => {
    localStorage.setItem("depclean.accessToken", session.accessToken)
    localStorage.setItem("depclean.refreshToken", session.refreshToken)
    localStorage.setItem("depclean.user", JSON.stringify(session.user))
    localStorage.setItem("depclean.expiresAt", String(JSON.parse(atob(session.accessToken.split(".")[1])).exp * 1000))
  }, data)
  await page.goto("/frotas")
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
}

for (const width of [390, 320]) test(`motorista acompanha o próprio percurso durante o uso, no checkout e histórico ${width}px`, async ({ page }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width, height: 844 })
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  page.on("console", message => { if (/Google Maps JavaScript API error:/.test(message.text())) errors.push(message.text().replace(/key=[^&\s]+/g, "key=REDACTED")) })
  await login(page, "driver")
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?part=trips", { headers: { Authorization: `Bearer ${token}` } })
  const completed = (await response.json()).data.trips.find((trip: any) => trip.simulated && trip.status === "completed")
  expect(completed).toBeTruthy()
  expect(completed.route).toBeUndefined()
  await expect(page.locator("[data-map-provider]")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Rastreamento", exact: true })).toHaveCount(0)
  const activeTrip = { ...completed, status: "active", endedAt: null, startedAt: new Date(Date.now() - 3600000).toISOString() }
  let active = true
  await page.route("**/fleet/bootstrap**", async route => {
    const response = await route.fetch(), payload = await response.json()
    if (active) {
      payload.data.trips = payload.data.trips.map((trip: any) => trip.id === completed.id ? activeTrip : trip)
      payload.data.vehicles = payload.data.vehicles.map((vehicle: any) => ({ ...vehicle, activeTrip: vehicle.id === completed.vehicleId ? activeTrip : null, telemetry: { ...vehicle.telemetry, fresh: true, odometer: completed.endOdometer, ignition: false, speed: 0 } }))
    }
    await route.fulfill({ response, json: payload })
  })
  await page.route(`**/fleet/trips/${completed.id}/checkout`, async route => {
    active = false
    await route.fulfill({ json: { success: true, data: completed } })
  })
  await page.reload()
  await expect(page.getByTestId("driver-active-trip")).toBeVisible({ timeout: 30000 })
  await expect(page.getByTestId("driver-active-trip").getByRole("region", { name: "Mapa do percurso do uso atual", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Fazer checkout", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  const slider = dialog.getByRole("button", { name: "Arraste para concluir o checkout", exact: true })
  await slider.scrollIntoViewIfNeeded()
  await expect(slider).toBeEnabled()
  const handle = (await slider.boundingBox())!, track = (await slider.locator("..").boundingBox())!
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width - handle.width / 2 - 5, handle.y + handle.height / 2, { steps: 15 })
  await page.mouse.up()
  await expect(dialog.getByRole("heading", { name: /Checkout concluído/ })).toBeVisible()
  const map = dialog.getByRole("region", { name: "Mapa do percurso entre check-in e checkout" })
  await expect(map).toBeVisible()
  await expectMapLoaded(map, true)
  await map.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-checkout-route-${width}.png` })
  await dialog.getByRole("button", { name: "Fechar", exact: true }).last().click()
  await page.goto("/frotas/historico")
  await expect(page.getByRole("heading", { name: "Histórico de uso", exact: true })).toBeVisible()
  await page.locator("tbody tr").filter({ hasText: "Simulação" }).first().getByRole("button").last().click()
  await page.getByRole("menuitem", { name: "Ver detalhes", exact: true }).click()
  await expect(map).toBeVisible()
  await expectMapLoaded(map, true)
  await expect(dialog.locator('[data-slot="dialog-header"]').getByText("Simulação", { exact: true })).toBeVisible()
  const departure = map.getByText("Saída", { exact: true })
  const arrival = map.getByText("Retorno", { exact: true })
  await expect(departure).toBeVisible()
  await expect(arrival).toBeVisible()
  expect(await departure.getAttribute("style")).toBe(await arrival.getAttribute("style"))
  await expect(departure).toHaveCSS("background-color", "rgb(255, 255, 255)")
  expect(await departure.locator("..").locator("img").getAttribute("src")).toBe(await arrival.locator("..").locator("img").getAttribute("src"))
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(errors).toEqual([])
})

test("administrador acompanha toda frota em um mapa", async ({ page }) => {
  test.setTimeout(90000)
  await login(page, "admin")
  const readings = page.waitForResponse((response) => response.url().includes("/fleet/bootstrap") && new URL(response.url()).searchParams.get("part") === "telemetry" && response.ok())
  await page.goto("/frotas/rastreamento")
  const map = page.getByRole("region", { name: "Localização da frota", exact: true })
  await expect(map).toBeVisible({ timeout: 30000 })
  await expect(page.locator("[data-map-provider]")).toHaveCount(1)
  await expectMapLoaded(map)
  const inventory = (await (await readings).json()).data
  const oriented = inventory.vehicles.filter((vehicle: any) => typeof vehicle.telemetry?.heading === "number")
  expect(oriented.length).toBeGreaterThan(0)
  for (const vehicle of oriented) {
    const icon = map.locator(`[data-fleet-marker='${vehicle.id}'] img`)
    if (await icon.count()) expect(await icon.evaluate((image: HTMLElement) => image.style.transform)).toBe(`rotate(${vehicle.telemetry.heading}deg)`)
  }
  await page.screenshot({ path: "test-results/fleet-tracking-one-map.png" })
})
