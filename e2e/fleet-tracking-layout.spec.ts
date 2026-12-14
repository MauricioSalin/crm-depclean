import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

async function setup(page: Page) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["tracking.view", "vehicles.view"], profileId: "fleet-admin" }
  const vehicles = Array.from({ length: 24 }, (_, index) => ({
    id: `tracking-${index}`, typeId: "car", plate: `ABC${String(index).padStart(4, "0")}`, model: "Volkswagen Saveiro", details: {},
    activeTrip: index === 0 ? { id: "trip", driverName: "João da Silva" } : null,
    telemetry: index === 23 ? null : { latitude: -29.91 - index * 0.012, longitude: -51.12 - (index % 5) * 0.015, fresh: index % 2 === 0, odometer: 112794, speed: index === 0 ? 0 : 35, ignition: index === 0 ? false : true, observedAt: "2026-11-16T15:30:00Z" },
  }))
  await page.route("**/api/v1/fleet/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: { me, vehicles, types: [], configs: [], trips: [], records: [], integration: { configured: true, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas/rastreamento")
  await expect(page.locator('[data-fleet-marker="tracking-0"]')).toBeVisible({ timeout: 30000 })
  return { errors, vehicles }
}

test("rastreamento tem mapa mais largo, filtro segue CRM e cartões abrem por hover, clique e lista", async ({ page }) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 1674, height: 900 })
  const { errors, vehicles } = await setup(page)
  const map = page.getByRole("region", { name: "Localização da frota", exact: true })
  const list = page.getByRole("region", { name: "Lista de veículos", exact: true })
  const marker = page.locator('[data-fleet-marker="tracking-0"]')
  const info = page.getByRole("region", { name: "Informações de ABC0000", exact: true })
  const mapPanel = page.getByRole("region", { name: "Mapa da frota", exact: true })
  const vehiclePanel = page.getByRole("complementary", { name: "Veículos da frota", exact: true })
  const viewAll = vehiclePanel.getByRole("button", { name: "Ver todos", exact: true })
  await expect(viewAll).toHaveCount(0)
  const mapBox = (await map.boundingBox())!, listBox = (await list.boundingBox())!
  expect(listBox.x).toBeGreaterThan(mapBox.x + mapBox.width)
  expect((await mapPanel.boundingBox())!.width / (await vehiclePanel.boundingBox())!.width).toBeCloseTo(1.5, 1)
  const filterBox = (await page.getByTestId("tracking-filters").boundingBox())!
  const titleBox = (await page.getByRole("heading", { name: "Rastreamento", exact: true }).boundingBox())!
  expect(filterBox.y).toBeGreaterThan(titleBox.y + titleBox.height)
  expect(filterBox.y + filterBox.height).toBeLessThanOrEqual(mapBox.y)
  await expect(vehiclePanel.getByRole("textbox")).toHaveCount(0)
  expect(await vehiclePanel.evaluate((node) => getComputedStyle(node).borderWidth)).toBe("0px")
  expect(mapBox.height).toBeGreaterThan(600)
  expect(mapBox.y + mapBox.height).toBeLessThanOrEqual(900)
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
  await list.evaluate((node) => { node.scrollTop = 400 })
  expect(await list.evaluate((node) => node.scrollTop)).toBeGreaterThan(0)
  expect((await map.boundingBox())!.y).toBe(mapBox.y)
  await list.evaluate((node) => { node.scrollTop = 0 })

  await marker.hover()
  await expect(info).toBeVisible()
  for (const value of ["João da Silva", "Desligada", "0 km/h", "112.794 km", "16/11/2026, 12:30"]) await expect(info).toContainText(value)
  await page.getByRole("heading", { name: "Rastreamento", exact: true }).hover()
  await expect(info).toHaveCount(0)
  await marker.click()
  await page.getByRole("heading", { name: "Rastreamento", exact: true }).hover()
  await expect(info).toBeVisible()
  await expect(info.getByRole("link", { name: "ABC0000", exact: true })).toHaveAttribute("href", "/frotas/veiculos/tracking-0")
  await info.getByRole("button", { name: "Fechar informações do veículo", exact: true }).click()
  await expect(info).toHaveCount(0)
  await page.getByRole("button", { name: "Localizar ABC0000 no mapa", exact: true }).click()
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(1)
  await expect(list.getByRole("button", { name: "Localizar ABC0000 no mapa", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(map.locator("[data-fleet-marker]")).toHaveCount(1)
  await expect(viewAll).toBeVisible()
  const headingBox = (await vehiclePanel.getByRole("heading", { name: "Veículos", exact: true }).boundingBox())!
  const viewAllBox = (await viewAll.boundingBox())!
  expect(viewAllBox.x).toBeGreaterThan(headingBox.x + headingBox.width)
  expect(Math.abs(viewAllBox.y + viewAllBox.height / 2 - headingBox.y - headingBox.height / 2)).toBeLessThanOrEqual(1)
  await expect(info).toBeVisible()
  const canvas = await map.elementHandle()
  vehicles[0].telemetry!.speed = 42
  const refreshed = page.waitForResponse((response) => response.url().includes("/fleet/bootstrap") && new URL(response.url()).searchParams.get("part") === "telemetry")
  await page.getByRole("button", { name: "Abrir notificações", exact: true }).click()
  await refreshed
  await page.keyboard.press("Escape")
  await expect(info).toContainText("42 km/h")
  expect(await canvas!.evaluate((node) => node.isConnected)).toBe(true)
  await expect(page.locator("[data-map-provider]")).toHaveCount(1)
  await page.screenshot({ path: "test-results/fleet-tracking-desktop.png", animations: "disabled" })

  await list.getByRole("button", { name: "Localizar ABC0001 no mapa", exact: true }).click()
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(1)
  await expect(list.getByRole("button", { name: "Localizar ABC0000 no mapa", exact: true })).toHaveAttribute("aria-pressed", "false")
  await expect(map.locator("[data-fleet-marker]")).toHaveCount(1)
  await expect(map.locator('[data-fleet-marker="tracking-1"]')).toBeVisible()
  await expect(page.getByRole("region", { name: "Informações de ABC0001", exact: true })).toBeVisible()
  await expect(map.locator('[data-fleet-marker="tracking-0"]')).toHaveCount(0)

  await list.getByRole("button", { name: "Localizar ABC0001 no mapa", exact: true }).click()
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(0)
  await expect(viewAll).toHaveCount(0)
  await expect(map.locator("[data-fleet-marker]")).toHaveCount(23)
  await expect(map.locator('[data-fleet-marker="tracking-22"]')).toBeInViewport()
  await expect(page.getByRole("region", { name: "Informações de ABC0001", exact: true })).toHaveCount(0)
  await list.getByRole("button", { name: "Localizar ABC0000 no mapa", exact: true }).click()
  await viewAll.click()
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(0)
  await expect(viewAll).toHaveCount(0)
  await expect(map.locator("[data-fleet-marker]")).toHaveCount(23)
  await expect(map.locator('[data-fleet-marker="tracking-22"]')).toBeInViewport()
  expect(await canvas!.evaluate(node => node.isConnected)).toBe(true)

  await page.getByRole("textbox", { name: "Buscar veículo no rastreamento", exact: true }).fill("ABC0023")
  await expect(list.getByText("Sem localização", { exact: true })).toBeVisible()
  await list.getByRole("button", { name: "Localizar ABC0023 no mapa", exact: true }).click()
  await expect(list.getByRole("button", { name: "Localizar ABC0023 no mapa", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByText("Veículo sem localização disponível.", { exact: true })).toBeVisible()
  await expect(page.locator("[data-fleet-marker]")).toHaveCount(0)
  for (const viewport of [{ width: 1916, height: 903 }, { width: 1024, height: 719 }]) {
    await page.setViewportSize(viewport)
    const left = (await mapPanel.boundingBox())!, right = (await vehiclePanel.boundingBox())!
    expect(left.width / right.width).toBeCloseTo(1.5, 1)
    expect(right.x).toBeGreaterThan(left.x + left.width)
    expect(left.height).toBeGreaterThan(320)
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)
  }
  expect(errors).toEqual([])
})

test("rastreamento mantém mapa e lista acessíveis no celular e abre informações por toque", async ({ page }) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 390, height: 844 })
  const { errors } = await setup(page)
  const map = page.getByRole("region", { name: "Localização da frota", exact: true })
  const list = page.getByRole("region", { name: "Lista de veículos", exact: true })
  await page.getByRole("button", { name: "Localizar ABC0000 no mapa", exact: true }).click()
  await expect(list.getByRole("button", { pressed: true })).toHaveCount(1)
  await expect(map.locator("[data-fleet-marker]")).toHaveCount(1)
  const info = page.getByRole("region", { name: "Informações de ABC0000", exact: true })
  await expect(info).toBeVisible()
  await map.scrollIntoViewIfNeeded()
  await expect(info.getByRole("button", { name: "Fechar informações do veículo", exact: true })).toBeInViewport()
  await info.getByRole("button", { name: "Fechar informações do veículo", exact: true }).click()
  await page.locator('[data-fleet-marker="tracking-0"]').click()
  await expect(info).toBeVisible()
  expect(await info.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
  await expect(info.getByRole("button", { name: "Fechar informações do veículo", exact: true })).toBeInViewport()
  await page.screenshot({ path: "test-results/fleet-tracking-mobile.png", animations: "disabled" })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    expect((await map.boundingBox())!.height).toBeGreaterThan(320)
    expect((await list.boundingBox())!.y).toBeGreaterThan((await map.boundingBox())!.y)
  }
  expect(errors).toEqual([])
})
