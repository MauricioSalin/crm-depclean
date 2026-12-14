import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

function gate() {
  let release!: () => void
  const promise = new Promise<void>(resolve => { release = resolve })
  return { promise, release }
}

async function fixture(page: Page, holds: Record<string, ReturnType<typeof gate>> = {}, driver = false, failures = new Set<string>()) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  page.on("console", message => { if (message.type() === "error" && /queryFn|cannot be a descendant|hydration/i.test(message.text())) errors.push(message.text()) })
  const permissions = ["vehicles", "trips", "requests", "maintenance", "fuels", "checklists", "reports", "tracking", "users", "profiles", "terms", "stations", "alerts", "maintenance_types", "incidents"].flatMap(resource => ["view", "create", "edit", "delete", "export"].map(action => `${resource}.${action}`))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: driver ? "driver" : "admin", permissions, profileId: driver ? "fleet-driver" : "fleet-admin" }
  const vehicle = { id: "v1", plate: "ABC1D23", model: "Caminhão de teste", typeId: "heavy", year: 2020, color: "Branco", details: {}, detailsRevision: 0, telemetry: null, activeTrip: null }
  const record = (kind: string, id = kind) => ({ id, kind, name: `Teste ${kind}`, status: "waiting", vehicleId: "v1", driverId: me.id, revision: 1, createdAt: "2026-11-01T12:00:00Z", updatedAt: "2026-11-01T12:00:00Z", data: {} })
  const configs = [
    { ...record("profiles", "fleet-admin"), data: { name: "Administrador", description: "Teste", permissions, dashboard: "admin" } },
    { ...record("terms"), data: { active: true, html: "<p>Termo de uso</p>" } },
    { ...record("checklists"), data: { active: true, typeIds: [], items: [{ id: "item", label: "Conferir o veículo", required: true }] } },
    { ...record("stations"), data: { active: true, address: "Rua de teste", radius: 200, latitude: -30, longitude: -51 } },
    { ...record("maintenance_types"), data: { active: true, fields: [], recurrence: { km: null, count: null, unit: "months" } } },
    { ...record("alerts", "checkout_return"), data: { enabled: true, channels: ["system"], recipientIds: [], minutes: 15, radius: 200, maintenanceRules: [] } },
  ]
  const trips = [{ id: "trip", vehicleId: "v1", driverId: me.id, driverName: me.name, status: "completed", startedAt: "2026-11-01T12:00:00Z", endedAt: "2026-11-01T14:00:00Z", startOdometer: 100000, endOdometer: 100020, incidents: [], revision: 1 }]
  const records = [record("requests"), { ...record("maintenance"), data: { amount: 100, executedAt: "2026-11-01", typeId: "maintenance_types", values: {} } }, { ...record("fuels"), data: { amount: 200, odometer: 100020 } }, { ...record("alert_events"), data: { recipientId: me.id, message: "Mensagem de teste" } }]
  let calls = 0
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) {
      await holds.session?.promise
      return route.fulfill({ json: { success: true, data: me } })
    }
    if (url.pathname.endsWith("/users")) {
      await holds.users?.promise
      return route.fulfill({ json: { success: true, data: [{ ...E2E_USER, profileId: "fleet-admin" }] } })
    }
    if (url.pathname.endsWith("/reports")) {
      await holds.reports?.promise
      return route.fulfill({ json: { success: true, data: { vehicles: [vehicle], trips: trips.map(trip => ({ ...trip, incidentCount: 0 })), records: records.filter(record => ["fuels", "maintenance"].includes(record.kind)) } } })
    }
    if (url.pathname.endsWith("/appointments")) {
      await holds.appointments?.promise
      return route.fulfill({ json: { success: true, data: [{ id: "appointment", date: "2026-11-01", time: "10:00", status: "completed", clientName: "Cliente de teste" }] } })
    }
    const part = url.searchParams.get("part") ?? ""
    if (part === "vehicles") calls++
    await holds[part]?.promise
    if (failures.has(part)) return route.fulfill({ status: 503, json: { message: "Temporary test failure" } })
    const kind = part === "notifications" ? "alert_events" : part
    return route.fulfill({ json: { success: true, data: { me, vehicles: [vehicle], types: [{ id: "heavy", name: "Caminhão" }], configs, trips, records: records.filter(record => record.kind === kind), maintenanceForecasts: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, units: [], error: "" } } } })
  })
  return { errors, vehicleCalls: () => calls }
}

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

const pages = [
  { path: "/veiculos", hold: "vehicles", variant: "vehicles" },
  { path: "/veiculos/v1", hold: "vehicles", variant: "profile" },
  { path: "/rastreamento", hold: "vehicles", variant: "tracking" },
  { path: "/historico", hold: "trips", variant: "table" },
  { path: "/solicitacoes", hold: "requests", variant: "table" },
  { path: "/manutencoes", hold: "maintenance", variant: "table" },
  { path: "/abastecimentos", hold: "fuels", variant: "table" },
  { path: "/checklists", hold: "configs", variant: "table" },
  { path: "/relatorios", hold: "vehicles", variant: "reports" },
  { path: "/notificacoes", hold: "notifications", variant: "notifications" },
  ...["users", "profiles", "terms", "stations", "alerts", "maintenance_types"].map(tab => ({ path: `/configuracoes?tab=${tab}`, hold: "configs", variant: "settings" })),
]

for (const width of [1440, 390, 320]) for (const entry of pages) test(`${entry.path} contextual loading ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 })
  const pending = gate()
  const { errors } = await fixture(page, { [entry.hold]: pending })
  try {
    await page.goto(`/frotas${entry.path}`)
    const variant = entry.path === "/veiculos" && width >= 768 ? "table" : entry.variant
    const loading = variant === "notifications" ? page.getByRole("status", { name: "Carregando Notificações", exact: true }) : page.locator(`[data-testid="fleet-skeleton"][data-skeleton-variant="${variant}"]`).first()
    await expect(loading).toBeVisible()
    await expect(page.getByRole("heading").first()).toBeVisible()
    if (width >= 1024) await expect(page.locator("aside").getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
    const shimmer = loading.locator('[data-slot="skeleton"]:visible').first()
    await expect(shimmer).toBeVisible()
    expect(await shimmer.evaluate(node => getComputedStyle(node, "::before").animationName)).toBe("skeleton-shimmer")
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    if (["vehicles", "profile", "tracking", "reports", "settings"].includes(entry.variant)) await page.screenshot({ path: `test-results/fleet-skeleton-${entry.path.split("?")[0].replaceAll("/", "-")}-${entry.path.split("tab=")[1] ?? "page"}-${width}.png`, animations: "disabled" })
    pending.release()
    await expect(loading).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { pending.release() }
})

for (const width of [1440, 390]) for (const driver of [false, true]) test(`${driver ? "driver" : "admin"} dashboard loads each widget independently ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 1000 })
  const vehicles = gate(), requests = gate(), maintenance = gate()
  const { errors } = await fixture(page, { vehicles, requests, maintenance }, driver)
  try {
    await page.goto("/frotas")
    if (driver) {
      await expect(page.getByRole("status", { name: "Carregando Seus veículos recentes", exact: true })).toHaveAttribute("data-skeleton-variant", "vehicles")
      await expect(page.getByRole("status", { name: "Carregando Seu uso atual", exact: true })).toHaveAttribute("data-skeleton-variant", "active-trip")
    } else {
      const operation = page.getByRole("status", { name: "Carregando Agora na operação", exact: true })
      const forecast = page.getByRole("status", { name: "Carregando Próximas manutenções", exact: true })
      await expect(operation).toHaveAttribute("data-skeleton-variant", "operation")
      await expect(forecast).toHaveAttribute("data-skeleton-variant", "forecast")
      expect((await operation.boundingBox())!.height).toBe(480)
      vehicles.release()
      await expect(page.getByTestId("fleet-operation-widget")).toBeVisible()
      await expect(forecast).toBeVisible()
      expect((await forecast.boundingBox())!.height).toBe(480)
    }
    vehicles.release(); maintenance.release(); requests.release()
    await expect(page.getByTestId("fleet-skeleton")).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { vehicles.release(); requests.release(); maintenance.release() }
})

for (const entry of [
  { tab: "Histórico", hold: "trips", status: "Histórico de uso" },
  { tab: "Manutenções", hold: "maintenance", status: "Manutenções" },
  { tab: "Solicitações", hold: "requests", status: "Solicitações" },
  { tab: "Alertas", hold: "configs", status: "Alertas do veículo" },
  { tab: "Agendamentos", hold: "appointments", status: "agendamentos" },
]) test(`vehicle ${entry.tab} waits for its own records instead of showing an empty table`, async ({ page }) => {
  const pending = gate()
  const { errors } = await fixture(page, { [entry.hold]: pending })
  try {
    await page.goto("/frotas/veiculos/v1")
    await page.getByRole("tab", { name: entry.tab, exact: true }).click()
    await expect(page.getByRole("status", { name: `Carregando ${entry.status}`, exact: true })).toBeVisible()
    await expect(page.getByText("Nenhum registro encontrado.", { exact: true })).toHaveCount(0)
    pending.release()
    await expect(page.getByRole("status", { name: `Carregando ${entry.status}`, exact: true })).toHaveCount(0)
    expect(errors).toEqual([])
  } finally { pending.release() }
})

test("map, user list and reports keep the correct shape while their secondary queries load", async ({ page }) => {
  const telemetry = gate(), users = gate(), reports = gate()
  await fixture(page, { telemetry, users, reports })
  try {
    await page.goto("/frotas/rastreamento")
    const map = page.getByRole("status", { name: "Carregando Localização da frota", exact: true })
    await expect(map).toHaveAttribute("data-skeleton-variant", "map")
    await expect(map.locator('[data-skeleton-layout="table"]')).toHaveCount(0)
    await expect(page.getByRole("status", { name: "Carregando posição de ABC1D23", exact: true })).toBeVisible()
    telemetry.release()
    await expect(map).toHaveCount(0)
    await page.goto("/frotas/configuracoes?tab=users")
    await expect(page.getByRole("status", { name: "Carregando usuários", exact: true })).toHaveAttribute("data-skeleton-variant", "table")
    users.release()
    await expect(page.getByRole("status", { name: "Carregando usuários", exact: true })).toHaveCount(0)
    await page.goto("/frotas/relatorios")
    await expect(page.getByRole("status", { name: "Carregando relatórios", exact: true })).toHaveAttribute("data-skeleton-variant", "reports")
    reports.release()
    await expect(page.getByRole("status", { name: "Carregando relatórios", exact: true })).toHaveCount(0)
  } finally { telemetry.release(); users.release(); reports.release() }
})

test("shimmer respects reduced motion on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.emulateMedia({ reducedMotion: "reduce" })
  const pending = gate()
  await fixture(page, { vehicles: pending })
  try {
    await page.goto("/frotas/veiculos")
    const loading = page.getByTestId("fleet-skeleton").first()
    await expect(loading).toBeVisible()
    const shimmer = loading.locator('[data-slot="skeleton"]').first()
    const style = await shimmer.evaluate(node => ({ animation: getComputedStyle(node, "::before").animationName, opacity: getComputedStyle(node, "::before").opacity }))
    expect(style).toEqual({ animation: "none", opacity: "0" })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  } finally { pending.release() }
})

test("shimmer crosses the complete placeholder without a second fixed translation", async ({ page }) => {
  const pending = gate()
  await fixture(page, { vehicles: pending })
  try {
    await page.goto("/frotas/veiculos")
    const shimmer = page.getByTestId("fleet-skeleton").locator('[data-slot="skeleton"]:visible').first()
    await expect(shimmer).toBeVisible()
    const animation = await shimmer.evaluate(node => {
      const animation = node.getAnimations({ subtree: true }).find(animation => "animationName" in animation && animation.animationName === "skeleton-shimmer")
      const effect = animation?.effect
      return { translation: getComputedStyle(node, "::before").translate, frames: effect instanceof KeyframeEffect ? effect.getKeyframes().map(frame => frame.transform) : undefined }
    })
    expect(animation).toEqual({ translation: "none", frames: ["translateX(-100%)", "translateX(100%)"] })
  } finally { pending.release() }
})

test("compact reports use a dashboard skeleton without report filters", async ({ page }) => {
  const pending = gate()
  await fixture(page, { reports: pending })
  try {
    await page.goto("/frotas")
    const report = page.getByRole("status", { name: "Carregando relatórios", exact: true })
    await expect(report).toHaveAttribute("data-skeleton-variant", "report-summary")
    await expect(page.getByTestId("fleet-operation-widget")).toBeVisible()
    await expect(page.locator('[data-skeleton-layout="reports"]')).toHaveCount(0)
    await expect(page.getByTestId("fleet-report-filters")).toHaveCount(0)
    pending.release()
    await expect(report).toHaveCount(0)
  } finally { pending.release() }
})

test("pending telemetry shows field placeholders instead of claiming the vehicle has no tracker", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 })
  const pending = gate()
  const { errors } = await fixture(page, { telemetry: pending })
  try {
    await page.goto("/frotas/veiculos")
    await expect(page.getByLabel("Carregando quilometragem", { exact: true })).toBeVisible()
    await expect(page.getByLabel("Carregando ignição", { exact: true })).toBeVisible()
    await expect(page.getByText("Sem rastreador vinculado", { exact: true })).toHaveCount(0)
    pending.release()
    await expect(page.getByText("Sem rastreador vinculado", { exact: true })).toBeVisible()
    expect(errors).toEqual([])
  } finally { pending.release() }
})

test("short desktop settings use the same compact navigation while loading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 650 })
  const pending = gate()
  await fixture(page, { configs: pending })
  try {
    await page.goto("/frotas/configuracoes?tab=alerts")
    const settings = page.locator('[data-skeleton-layout="settings"]')
    await expect(settings).toBeVisible()
    expect((await settings.locator(":scope > div").first().boundingBox())!.height).toBe(36)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    pending.release()
    await expect(settings).toHaveCount(0)
    await expect(page.getByRole("tab", { name: "Alertas", exact: true })).toBeVisible()
  } finally { pending.release() }
})

test("cached records remain visible during refresh and after an update error", async ({ page }) => {
  const holds: Record<string, ReturnType<typeof gate>> = {}, failures = new Set<string>()
  const state = await fixture(page, holds, false, failures)
  await page.goto("/frotas/historico")
  await expect(page.getByRole("cell", { name: E2E_USER.name, exact: true })).toBeVisible()
  const initialCalls = state.vehicleCalls(), pending = gate()
  holds.trips = pending
  try {
    await page.getByRole("button", { name: "Abrir notificações", exact: true }).click()
    await page.keyboard.press("Escape")
    await expect.poll(state.vehicleCalls).toBeGreaterThan(initialCalls)
    await expect(page.getByRole("cell", { name: E2E_USER.name, exact: true })).toBeVisible()
    await expect(page.getByTestId("fleet-skeleton")).toHaveCount(0)
    failures.add("trips")
    pending.release()
    await expect(page.getByText("Não foi possível atualizar os dados. Exibindo a última consulta.", { exact: false })).toBeVisible()
    await expect(page.getByRole("cell", { name: E2E_USER.name, exact: true })).toBeVisible()
    failures.clear()
    await page.getByRole("button", { name: "Tentar novamente", exact: true }).click()
    await expect(page.getByText("Não foi possível atualizar os dados. Exibindo a última consulta.", { exact: false })).toHaveCount(0)
    await expect(page.getByTestId("fleet-skeleton")).toHaveCount(0)
  } finally { pending.release() }
})

test("first-load failure replaces shimmer with a retry while preserving navigation", async ({ page }) => {
  const failures = new Set(["vehicles"])
  await fixture(page, {}, false, failures)
  await page.goto("/frotas/veiculos")
  await expect(page.getByText("Não foi possível abrir o Frotas.", { exact: true })).toBeVisible()
  await expect(page.getByTestId("fleet-skeleton")).toHaveCount(0)
  await expect(page.locator("aside").getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
  failures.clear()
  await page.getByRole("button", { name: "Tentar novamente", exact: true }).click()
  await expect(page.getByRole("cell", { name: "Caminhão de teste", exact: true })).toBeVisible()
})

test("shared CRM notification shimmer still respects reduced motion", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  await page.emulateMedia({ reducedMotion: "reduce" })
  const pending = gate()
  await page.route(/\/api\/v1\/notifications(?:\?|$)/, async route => {
    await pending.promise
    await route.fulfill({ json: { success: true, data: [] } })
  })
  try {
    await page.goto("/notificacoes")
    const shimmer = page.locator('[data-slot="skeleton"]:visible').first()
    await expect(shimmer).toBeVisible()
    expect(await shimmer.evaluate(node => getComputedStyle(node, "::before").animationName)).toBe("none")
    pending.release()
    await expect(shimmer).toHaveCount(0)
  } finally { pending.release() }
})

test("driver profile never shows a live-map placeholder", async ({ page }) => {
  const pending = gate()
  await fixture(page, { vehicles: pending }, true)
  try {
    await page.goto("/frotas/veiculos/v1")
    const profile = page.locator('[data-skeleton-layout="profile"]')
    await expect(profile).toBeVisible()
    await expect(profile.locator('[data-skeleton-layout="map"]')).toHaveCount(0)
    pending.release()
    await expect(profile).toHaveCount(0)
    await expect(page.getByRole("status", { name: "Carregando Localização atual", exact: true })).toHaveCount(0)
  } finally { pending.release() }
})

test("QR check-in waits for terms and checklists before opening its form", async ({ page }) => {
  const pending = gate()
  const { errors } = await fixture(page, { configs: pending }, true)
  try {
    await page.goto("/frotas/checkin?vehicle=v1")
    await expect(page.getByTestId("fleet-skeleton")).toBeVisible()
    await expect(page.getByRole("dialog")).toHaveCount(0)
    pending.release()
    await expect(page.getByRole("dialog", { name: "Check-in · ABC1D23", exact: true })).toBeVisible()
    expect(errors).toEqual([])
  } finally { pending.release() }
})
