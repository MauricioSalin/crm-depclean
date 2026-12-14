import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

async function fixture(page: Page, role: "driver" | "admin" = "driver", active = true, canFuel = true, canProfileFuel = role === "admin") {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const saved: Record<string, unknown>[] = []
  const me = { id: E2E_USER.id, name: "João Motorista", dashboard: role, profileId: `fleet-${role}`, permissions: ["vehicles.view", "trips.view", "trips.edit", "requests.view", "requests.create", "fuels.view", ...(canFuel ? ["fuels.create"] : []), ...(canProfileFuel ? ["fuels.create_from_profile"] : [])] }
  const trip = { id: "trip-current", vehicleId: "v1", driverId: me.id, driverName: me.name, status: "active", startedAt: new Date(Date.now() - 65 * 60000).toISOString(), endedAt: null, startOdometer: 100000, endOdometer: null, incidents: [], revision: 1, acceptance: { html: "Termo", acceptedAt: new Date().toISOString() }, checklist: { items: [], answers: {} } }
  const vehicles = ["v1", "v2"].map((id, index) => ({ id, plate: index ? "DEF4G56" : "ABC1D23", typeId: "car", model: "Chevrolet Onix", color: "Branco", year: 2024, details: {}, detailsRevision: 0, activeTrip: active && !index ? trip : null, telemetry: { fresh: true, observedAt: new Date().toISOString(), odometer: 100012.5, ignition: false, speed: 0, latitude: role === "admin" ? -30 : null, longitude: role === "admin" ? -51 : null } }))
  const state = { routeCalls: 0, failRoute: false, points: [65, 55, 45, 35, 25, 15, 5, 0].map((minutes, index) => ({
    latitude: -30.02 - index * 0.01 / 7, longitude: -51.18 + index * 0.01 / 7,
    at: new Date(Date.now() - minutes * 60000).toISOString(),
  })) }
  const note = { id: "widget-note", name: "nota.png", url: "/api/v1/fleet/attachments/widget-note", mimeType: "image/png" }
  const image = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=", "base64")
  await page.route("**/api/v1/fleet/**", async (route) => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.endsWith("/trips/trip-current/route")) {
      state.routeCalls++
      return state.failRoute ? route.fulfill({ status: 503, json: { message: "Rastreador indisponível." } }) : route.fulfill({ json: { data: { source: "wialon", points: state.points } } })
    }
    if (url.pathname.endsWith("/attachments") && request.method() === "POST") return route.fulfill({ json: { data: [note] } })
    if (url.pathname.endsWith("/attachments/widget-note")) return route.fulfill({ contentType: "image/png", body: image })
    if (url.pathname.endsWith("/fuels") && request.method() === "POST") { saved.push(request.postDataJSON()); return route.fulfill({ json: { success: true, data: null } }) }
    return route.fulfill({ json: { success: true, data: { me, vehicles, types: [{ id: "car", name: "Carro" }], trips: active ? [trip] : [], configs: [], records: [], maintenanceForecasts: [], integration: { configured: true, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  return { state, saved, image, me }
}

for (const width of [1440, 390, 320]) test(`uso ativo ocupa toda a linha com percurso, dados e ações ${width}px`, async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width, height: 1000 })
  const { saved, image } = await fixture(page)
  await page.goto("/frotas")
  const widget = page.getByTestId("driver-active-trip")
  await expect(widget).toBeVisible()
  await expect(widget.getByRole("link", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(widget.getByText("12,5 km", { exact: true })).toBeVisible()
  await expect(widget.getByText("1h 5min", { exact: true })).toBeVisible()
  await expect(widget.locator('[data-vehicle-visual="3d"]')).toHaveCount(1)
  expect((await widget.locator('[data-vehicle-visual]').boundingBox())!.width).toBeGreaterThanOrEqual(80)
  const bounds = (await widget.boundingBox())!, parent = (await widget.locator("..").boundingBox())!
  expect(Math.abs(bounds.width - parent.width)).toBeLessThan(2)
  const map = widget.getByRole("region", { name: "Mapa do percurso do uso atual", exact: true })
  await expect(map).toBeVisible()
  await expect(widget.getByText("Atual", { exact: true })).toBeVisible({ timeout: 30000 })
  await expect(widget.getByText("Saída", { exact: true })).toBeVisible()
  await expect(widget.getByText("Retorno", { exact: true })).toHaveCount(0)
  await expect(widget.getByRole("button", { name: "Solicitar manutenção", exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Rastreamento", exact: true })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await widget.scrollIntoViewIfNeeded()
  await page.screenshot({ path: `test-results/fleet-active-trip-widget-${width}.png`, animations: "disabled" })
  await widget.getByRole("button", { name: "Fazer checkout", exact: true }).click()
  const checkout = page.getByRole("dialog")
  await expect(checkout).toContainText("ABC1D23")
  await page.keyboard.press("Escape")
  await expect(checkout).toHaveCount(0)
  await widget.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  const fuel = page.getByRole("dialog", { name: "Registrar abastecimento", exact: true })
  await expect(fuel.getByText("ABC1D23", { exact: true })).toBeVisible()
  await expect(fuel.getByRole("combobox", { name: "Veículo", exact: true })).toHaveCount(0)
  await fuel.getByLabel("Valor total (R$)", { exact: true }).fill("150,50")
  await fuel.getByRole("button", { name: "Continuar", exact: true }).click()
  await fuel.locator('input[type="file"][aria-label="Nota fiscal do abastecimento"]').setInputFiles({ name: "nota.png", mimeType: "image/png", buffer: image })
  await fuel.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  await expect(fuel).toHaveCount(0)
  expect(saved).toHaveLength(1)
  expect(saved[0].amount).toBe(150.5)
  expect(saved[0].vehicleId).toBeUndefined()
  await page.goto("/frotas/veiculos/v1")
  await expect(page.getByRole("heading", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await page.goto("/frotas/veiculos/v2")
  await expect(page.getByRole("heading", { name: "DEF4G56", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
})

test("percurso atual atualiza e uma falha mantém as ações disponíveis", async ({ page }) => {
  test.setTimeout(90000)
  await page.clock.install()
  const { state } = await fixture(page)
  state.failRoute = true
  await page.goto("/frotas")
  const widget = page.getByTestId("driver-active-trip")
  await expect(widget.getByRole("alert")).toContainText("Rastreador indisponível")
  await expect(widget.getByRole("button", { name: "Registrar abastecimento", exact: true })).toBeEnabled()
  await expect(widget.getByRole("button", { name: "Fazer checkout", exact: true })).toBeEnabled()
  state.failRoute = false
  await widget.getByRole("button", { name: "Tentar novamente", exact: true }).click()
  await expect(widget.getByRole("region", { name: "Mapa do percurso do uso atual", exact: true })).toBeVisible()
  await expect.poll(() => state.routeCalls).toBe(2)
  state.points.push({ latitude: -30.04, longitude: -51.16, at: new Date().toISOString() })
  await page.clock.fastForward(61000)
  await expect.poll(() => state.routeCalls).toBe(3)
  state.failRoute = true
  await page.clock.fastForward(61000)
  await expect(widget.getByText("Não foi possível atualizar o percurso. Exibindo a última consulta.", { exact: true })).toBeVisible()
  await expect(widget.getByRole("region", { name: "Mapa do percurso do uso atual", exact: true })).toBeVisible()
})

test("motorista sem uso ativo solicita ao supervisor e não registra pelo perfil", async ({ page }) => {
  await fixture(page, "driver", false)
  await page.goto("/frotas")
  await expect(page.getByRole("heading", { name: "Olá, João.", exact: true })).toBeVisible()
  await expect(page.getByTestId("driver-active-trip")).toHaveCount(0)
  await page.goto("/frotas/veiculos/v1")
  await expect(page.getByRole("heading", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await page.goto("/frotas/abastecimentos")
  await expect(page.getByText("Esqueceu de registrar um abastecimento? Solicite ao seu supervisor.", { exact: true })).toBeVisible()
})

test("administrador abre abastecimento pelo perfil com veículo selecionado", async ({ page }) => {
  await fixture(page, "admin", false)
  await page.goto("/frotas/veiculos/v2")
  await page.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Registrar abastecimento", exact: true })
  await expect(dialog.getByRole("combobox", { name: "Veículo", exact: true })).toContainText("DEF4G56")
  await expect(dialog.getByText("DEF4G56", { exact: true })).toBeVisible()
})

test("permissões de abastecimento são respeitadas no widget e no perfil", async ({ page }) => {
  await fixture(page, "driver", true, false)
  await page.goto("/frotas")
  const widget = page.getByTestId("driver-active-trip")
  await expect(widget).toBeVisible()
  await expect(widget.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await page.goto("/frotas/veiculos/v1")
  await expect(page.getByRole("heading", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
})

test("administrador sem permissão de perfil registra apenas no próprio check-in", async ({ page }) => {
  await fixture(page, "admin", true, true, false)
  await page.goto("/frotas/veiculos/v1")
  await expect(page.getByRole("heading", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await page.goto("/frotas")
  await page.getByTestId("driver-active-trip").getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Registrar abastecimento", exact: true })
  await expect(dialog.getByText("ABC1D23", { exact: true })).toBeVisible()
  await expect(dialog.getByRole("combobox", { name: "Veículo", exact: true })).toHaveCount(0)
})

test("permissão de perfil atribuída a motorista não libera o atalho administrativo", async ({ page }) => {
  await fixture(page, "driver", true, true, true)
  await page.goto("/frotas/veiculos/v1")
  await expect(page.getByRole("heading", { name: "ABC1D23", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
})

test("administrador sem concessão não registra fora de um check-in", async ({ page }) => {
  await fixture(page, "admin", false, true, false)
  for (const destination of ["/frotas/veiculos/v1", "/frotas/abastecimentos?registrar=1"]) {
    await page.goto(destination)
    await expect(page.getByRole("heading", { name: destination.includes("veiculos") ? "ABC1D23" : "Abastecimentos", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  }
})

test("permissão de perfil funciona independentemente da permissão de registrar no check-in", async ({ page }) => {
  await fixture(page, "admin", false, false, true)
  await page.goto("/frotas/veiculos/v2")
  await page.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
  await expect(page.getByRole("dialog").getByText("DEF4G56", { exact: true })).toBeVisible()
})

test("permissão granular pode ser configurada separadamente no perfil de administrador", async ({ page }) => {
  const { me } = await fixture(page, "admin", false)
  me.permissions.push("profiles.view", "profiles.create")
  let payload: { data: { permissions: string[]; dashboard: string } } | undefined
  await page.route("**/fleet/config/profiles", async (route) => {
    payload = route.request().postDataJSON()
    await route.fulfill({ json: { success: true, data: null } })
  })
  await page.goto("/frotas/configuracoes?tab=profiles")
  await page.getByRole("button", { name: "Novo perfil", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome", { exact: true }).fill("Supervisor de abastecimento")
  await dialog.getByRole("button", { name: /Abastecimentos/ }).click()
  const permission = dialog.getByRole("checkbox", { name: "Registrar abastecimento pelo perfil do veículo", exact: true })
  await expect(permission).toHaveCount(0)
  await dialog.getByRole("combobox", { name: "Dashboard", exact: true }).click()
  await page.getByRole("option", { name: "Administrador", exact: true }).click()
  await permission.check()
  await expect(dialog.getByRole("checkbox", { name: "Registrar abastecimento no check-in", exact: true })).not.toBeChecked()
  await dialog.getByRole("combobox", { name: "Dashboard", exact: true }).click()
  await page.getByRole("option", { name: "Motorista", exact: true }).click()
  await expect(permission).toHaveCount(0)
  await dialog.getByRole("combobox", { name: "Dashboard", exact: true }).click()
  await page.getByRole("option", { name: "Administrador", exact: true }).click()
  await expect(permission).not.toBeChecked()
  await permission.check()
  await dialog.getByRole("button", { name: "Criar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(payload?.data.permissions).toEqual(["fuels.create_from_profile"])
  expect(payload?.data.dashboard).toBe("admin")
})
