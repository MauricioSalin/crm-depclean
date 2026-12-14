import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

for (const portal of ["crm", "frotas"] as const) {
  test(`${portal} ignores obsolete PWA JavaScript without clearing the session`, async ({ page }) => {
    const errors: string[] = []
    page.on("console", message => { if (/No queryFn|Missing queryFn/.test(message.text())) errors.push(message.text()) })
    page.on("pageerror", error => errors.push(error.message))
    await installAuthenticatedSession(page)
    await installApiMock(page)
    if (portal === "frotas") await page.route("**/api/v1/fleet/**", route => {
      const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: [], profileId: "fleet-admin" }
      return route.fulfill({ json: { success: true, data: new URL(route.request().url()).pathname.endsWith("/session") ? me : { me, vehicles: [], types: [], configs: [], trips: [], records: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
    })
    await page.goto(portal === "frotas" ? "/frotas" : "/notificacoes")
    await expect(page.getByRole("combobox").first()).toBeVisible()
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toContain(portal === "frotas" ? "/frotas/sw.js" : "/sw.js")
    const result = await page.evaluate(async portal => {
      const script = Array.from(document.scripts).find(script => script.src.includes("/_next/static/") && new URL(script.src).pathname.endsWith(".js"))!
      const before = localStorage.getItem("depclean.accessToken")
      const marker = "/* obsolete-depclean-client */"
      for (const version of ["v1", "v2"]) {
        const cache = await caches.open(`depclean-${portal}-assets-${version}`)
        await cache.put(script.src, new Response(marker, { headers: { "Content-Type": "application/javascript" } }))
      }
      const body = await (await fetch(script.src)).text()
      return { obsolete: body === marker, sameSession: before === localStorage.getItem("depclean.accessToken"), authenticated: Boolean(before) }
    }, portal)
    expect(result).toEqual({ obsolete: false, sameSession: true, authenticated: true })
    expect(errors).toEqual([])
  })
}

for (const mode of ["crm", "fleet-catalog", "fleet-no-catalog"] as const) {
  test(`busca global inicia sem queryFn ausente: ${mode}`, async ({ page }) => {
    const errors: string[] = [], crmRequests: string[] = []
    let vehicleLoads = 0
    page.on("console", (message) => { if (/No queryFn|Missing queryFn/.test(message.text())) errors.push(message.text()) })
    page.on("pageerror", (error) => errors.push(error.message))
    await installAuthenticatedSession(page)
    await installApiMock(page)
    if (mode !== "crm") {
      page.on("request", (request) => { if (/\/api\/v1\/(clients|contracts|services)(\?|$|\/)/.test(request.url())) crmRequests.push(request.url()) })
      const vehicle = { id: "v-search", plate: "ABC1D23", model: "Veículo de busca", typeId: "heavy", details: {}, detailsRevision: 0, telemetry: null, activeTrip: null }
      const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: mode === "fleet-catalog" ? ["vehicles.view"] : [], profileId: "fleet-admin" }
      await page.route("**/api/v1/fleet/**", async (route) => {
        const url = new URL(route.request().url())
        if (url.pathname.endsWith("/session")) { await route.fulfill({ json: { success: true, data: me } }); return }
        if (url.searchParams.get("part") === "vehicles") vehicleLoads++
        await route.fulfill({ json: { success: true, data: { me, vehicles: [vehicle], types: [{ id: "heavy", name: "Caminhão" }], configs: [], trips: [], records: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
      })
    }
    await page.goto(mode === "crm" ? "/notificacoes" : "/frotas")
    const search = page.getByRole("combobox").first()
    await expect(search).toBeVisible()
    expect(errors).toEqual([])
    const initialLoads = vehicleLoads
    await search.fill(mode === "crm" ? "Condomínio" : "ABC1D23")
    if (mode === "crm") await expect(page.getByRole("button", { name: /Condomínio E2E/ }).first()).toBeVisible()
    else if (mode === "fleet-catalog") {
      await expect(page.getByRole("button", { name: /ABC1D23/ }).first()).toBeVisible()
      await expect.poll(() => vehicleLoads).toBeGreaterThan(initialLoads)
    } else await expect(page.getByText(/Nenhum resultado encontrado/)).toBeVisible()
    expect(errors).toEqual([])
    expect(crmRequests).toEqual([])
  })
}

test("busca do Frotas recebe o carregador após a sessão e troca de usuário sem consulta vazia", async ({ page }) => {
  const errors: string[] = [], crmRequests: string[] = []
  page.on("console", message => { if (/No queryFn|Missing queryFn|skipToken/.test(message.text())) errors.push(message.text()) })
  page.on("pageerror", error => errors.push(error.message))
  page.on("request", request => { if (/\/api\/v1\/(clients|contracts|services)(\?|$|\/)/.test(request.url())) crmRequests.push(request.url()) })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  let release!: () => void
  const sessionReady = new Promise<void>(resolve => { release = resolve })
  let userId = E2E_USER.id, plate = "ABC1D23"
  const loadedCatalogs: string[] = []
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    const me = { id: userId, name: E2E_USER.name, dashboard: "admin", permissions: ["vehicles.view"], profileId: "fleet-admin" }
    if (url.pathname.endsWith("/session")) {
      await sessionReady
      await route.fulfill({ json: { success: true, data: me } })
      return
    }
    if (url.searchParams.get("part") === "vehicles") loadedCatalogs.push(userId)
    const vehicle = { id: `v-${userId}`, plate, model: "Busca de teste", typeId: "heavy", details: {}, detailsRevision: 0, telemetry: null, activeTrip: null }
    await route.fulfill({ json: { success: true, data: { me, vehicles: [vehicle], types: [], configs: [], trips: [], records: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas")
  const search = page.getByRole("combobox").first()
  await search.fill("Busca")
  await expect(page.getByText(/Nenhum resultado encontrado/)).toBeVisible()
  expect(loadedCatalogs).toEqual([])
  release()
  await expect(page.getByRole("button", { name: /ABC1D23/ }).first()).toBeVisible()
  userId = "user-e2e-second"
  plate = "DEF4G56"
  await page.evaluate(user => {
    localStorage.setItem("depclean.user", JSON.stringify(user))
    window.dispatchEvent(new Event("depclean:session"))
  }, { ...E2E_USER, id: userId })
  await expect.poll(() => loadedCatalogs.includes(userId)).toBe(true)
  await expect(page.getByRole("button", { name: /DEF4G56/ }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: /ABC1D23/ })).toHaveCount(0)
  expect(errors).toEqual([])
  expect(crmRequests).toEqual([])
})
