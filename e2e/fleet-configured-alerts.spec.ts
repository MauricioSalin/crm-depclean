import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.use({ actionTimeout: 15000 })
async function fixture(page: Page, readOnly = false) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const permissions = ["vehicles.view", "trips.view", "maintenance.view", "maintenance_types.view", "alerts.view", "reports.view", ...(readOnly ? [] : ["alerts.edit"])]
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions }
  const fields = [
    { id: "km", name: "Hodômetro", type: "mileage", required: true },
    { id: "expiry", name: "Validade", type: "date", required: true },
    { id: "pressure", name: "Pressão", type: "number", required: true },
    { id: "state", name: "Situação", type: "text", required: true },
  ]
  let monthly = { id: "monthly_report", kind: "alerts", name: "Relatório mensal por e-mail", revision: 1, data: { name: "Relatório mensal por e-mail", enabled: false, monthlySendTime: "08:00", channels: ["email"], recipientIds: [] as string[], maintenanceRules: [], minutes: 1440, radius: 200, latitude: null, longitude: null } }
  const type = { id: "inspection", kind: "maintenance_types", name: "Inspeção configurável", data: { active: true, fields } }
  const referenceState = { available: true }
  const vehicle = { id: "v1", plate: "ABC1D23", model: "Caminhão de teste", typeId: "heavy", year: 2020, color: "Branco", details: {}, detailsRevision: 0, telemetry: null, activeTrip: null }
  const writes: Array<{ path: string; method: string; body: any }> = [], alerts: any[] = [], unexpected: string[] = []
  await page.route("**/api/v1/fleet/**", async (route) => {
    const request = route.request(), url = new URL(request.url()), pathname = url.pathname, method = request.method()
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } })
    if (pathname.endsWith("/session")) return ok(me)
    if (pathname.endsWith("/bootstrap")) {
      const part = url.searchParams.get("part")
      return ok({ me, types: [{ id: "heavy", name: "Caminhão" }], vehicles: part === "vehicles" ? [vehicle] : [], configs: part === "configs" ? [monthly, type] : [], trips: [], records: [], maintenanceForecasts: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", updatedAt: "", units: [], monthlyEmail: { configured: true, dryRun: true, scheduled: true } } })
    }
    if (pathname.endsWith("/report-recipients")) return ok([{ id: "admin-1", name: "Administradora Ana", email: "ana@example.test" }, { id: "no-email", name: "Sem e-mail", email: "" }])
    if (pathname.endsWith("/recipients")) return ok([{ id: "admin-1", name: "Administradora Ana" }])
    if (pathname.endsWith("/maintenance-reference")) return ok(referenceState.available ? { executedAt: "2026-10-20", values: { km: 100000, expiry: "2026-11-30", pressure: 30, state: "Normal" } } : null)
    if (pathname.endsWith("/config/alerts/monthly_report") && method === "PATCH") {
      const body = request.postDataJSON()
      writes.push({ path: pathname, method, body })
      monthly = { ...monthly, data: body.data, revision: monthly.revision + 1 }
      return ok(null)
    }
    if (/\/vehicles\/v1\/alerts(?:\/[^/]+)?$/.test(pathname)) {
      if (method === "GET") return ok(alerts)
      const body = method === "DELETE" ? null : request.postDataJSON()
      writes.push({ path: pathname, method, body })
      if (method === "POST") alerts.push({ id: "vehicle-alert-ui", kind: "vehicle_alerts", vehicleId: "v1", name: body.data.name, data: body.data, revision: 1 })
      if (method === "PATCH") { alerts[0] = { ...alerts[0], name: body.data.name, data: body.data, revision: alerts[0].revision + 1 } }
      if (method === "DELETE") alerts.splice(0)
      return ok(null)
    }
    unexpected.push(`${method} ${pathname}`)
    return route.fulfill({ status: 500, json: { message: "Requisição não prevista no teste isolado." } })
  })
  return { writes, alerts, unexpected, referenceState, type }
}

test("relatório mensal configura horário e administradores sem enviar e-mail", async ({ page }) => {
  const state = await fixture(page)
  await page.goto("/frotas/configuracoes?tab=alerts")
  await expect(page.getByText("Manutenção prevista ou vencida", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Editar notificação Relatório mensal por e-mail", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Relatório mensal por e-mail", exact: true })
  await expect(dialog.getByLabel("Dia do envio", { exact: true })).toHaveValue("Todo dia 1")
  await expect(dialog.getByText(/mês anterior/)).toBeVisible()
  await expect(dialog.getByText(/modo de simulação/)).toBeVisible()
  await dialog.getByLabel("Horário do envio (Brasília)", { exact: true }).fill("09:30")
  await dialog.getByRole("combobox", { name: "Administradores do relatório mensal", exact: true }).click()
  await expect(page.getByRole("option", { name: /Sem e-mail/ })).toHaveCount(0)
  await page.getByRole("option", { name: /Administradora Ana/ }).click()
  await page.keyboard.press("Escape")
  await dialog.getByRole("switch", { name: "Regra ativa", exact: true }).check()
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
    await page.screenshot({ path: `test-results/fleet-monthly-report-${width}.png` })
  }
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes).toHaveLength(1)
  expect(state.writes[0].body.data).toMatchObject({ monthlySendTime: "09:30", recipientIds: ["admin-1"], channels: ["email"], enabled: true, maintenanceRules: [] })
  expect(state.unexpected).toEqual([])
})

test("perfil do veículo cria, edita e remove alerta com todos os tipos de dado", async ({ page }) => {
  test.setTimeout(90000)
  const state = await fixture(page)
  await page.goto("/frotas/veiculos/v1")
  await page.getByRole("tab", { name: "Alertas", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Alertas de manutenção", exact: true })).toHaveCount(0)
  await expect(page.getByText(/Defina os limites que devem gerar avisos/)).toHaveCount(0)
  await page.getByRole("button", { name: "Criar alerta", exact: true }).click()
  let dialog = page.getByRole("dialog", { name: "Criar alerta · ABC1D23", exact: true })
  await expect(dialog.getByRole("combobox", { name: "Veículo", exact: true })).toHaveCount(0)
  await dialog.getByLabel("Nome do alerta", { exact: true }).fill("Revisão preventiva")
  await dialog.getByRole("combobox", { name: "Manutenção", exact: true }).click()
  await page.getByRole("option", { name: "Inspeção configurável", exact: true }).click()
  await expect(dialog.getByLabel("Hodômetro *", { exact: true })).toHaveValue("100000")
  await expect(dialog.getByLabel("Data de execução *", { exact: true })).toHaveCount(0)
  await expect(dialog.getByText(/A última manutenção registrada preenche/)).toHaveCount(0)
  await expect(dialog.getByLabel("Pressão *", { exact: true })).toHaveValue("30")
  await expect(dialog.getByLabel("Situação *", { exact: true })).toHaveValue("Normal")
  await expect(dialog.getByLabel("Hodômetro *", { exact: true })).toHaveAttribute("readonly", "")
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  for (const name of ["Hodômetro", "Pressão", "Situação", "Validade"]) await dialog.getByRole("checkbox", { name: `Acompanhar ${name}`, exact: true }).check()
  await dialog.getByRole("combobox", { name: "Condição de Hodômetro", exact: true }).click()
  await page.getByRole("option", { name: "Ao atingir a quilometragem", exact: true }).click()
  await dialog.getByLabel("Valor limite de Hodômetro", { exact: true }).fill("150000")
  await dialog.getByRole("combobox", { name: "Condição de Pressão", exact: true }).click()
  await page.getByRole("option", { name: "Igual ou menor que", exact: true }).click()
  await dialog.getByLabel("Valor limite de Pressão", { exact: true }).fill("20,5")
  await dialog.getByLabel("Valor limite de Situação", { exact: true }).fill("Substituir")
  await dialog.getByLabel("Prazo após Validade", { exact: true }).fill("2")
  await dialog.getByRole("combobox", { name: "Destinatários do alerta do veículo", exact: true }).click()
  await page.getByRole("option", { name: "Administradora Ana", exact: true }).click()
  await page.keyboard.press("Escape")
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    await expect(dialog.getByRole("button", { name: "Salvar alerta", exact: true })).toBeInViewport()
    await page.screenshot({ path: `test-results/fleet-vehicle-alert-form-${width}.png` })
  }
  await dialog.getByRole("button", { name: "Salvar alerta", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes[0].path).toMatch(/\/vehicles\/v1\/alerts$/)
  expect(state.writes[0].body.data.conditions).toEqual(expect.arrayContaining([
    expect.objectContaining({ fieldId: "km", operator: "gte", target: 150000 }),
    expect.objectContaining({ fieldId: "pressure", operator: "lte", target: 20.5 }),
    expect.objectContaining({ fieldId: "state", operator: "eq", target: "Substituir" }),
    expect.objectContaining({ fieldId: "expiry", interval: 2, unit: "months" }),
  ]))
  await page.getByRole("button", { name: "Editar alerta Revisão preventiva", exact: true }).click()
  dialog = page.getByRole("dialog", { name: "Editar alerta · ABC1D23", exact: true })
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await dialog.getByRole("switch", { name: "Regra ativa", exact: true }).uncheck()
  await dialog.getByRole("button", { name: "Salvar alerta", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole("switch", { name: "Ativar alerta Revisão preventiva", exact: true })).not.toBeChecked()
  const card = page.getByTestId("fleet-vehicle-alert-card")
  await expect(card.locator('[data-slot="card-header"] .lucide-bell')).toBeVisible()
  await expect(card.getByText("Administradora Ana", { exact: true })).toBeVisible()
  await expect(card.getByText(/Data de execução|destinatário\(s\)/)).toHaveCount(0)
  await expect(card).toHaveCSS("opacity", "0.6")
  await page.getByRole("switch", { name: "Ativar alerta Revisão preventiva", exact: true }).click()
  await expect(page.getByRole("switch", { name: "Ativar alerta Revisão preventiva", exact: true })).toBeChecked()
  await page.getByRole("button", { name: "Remover alerta Revisão preventiva", exact: true }).click()
  await page.getByRole("dialog", { name: "Remover alerta do veículo", exact: true }).getByRole("button", { name: "Remover alerta", exact: true }).click()
  await expect(page.getByText("Nenhum alerta configurado para este veículo.", { exact: true })).toBeVisible()
  expect(state.writes.map((write) => write.method)).toEqual(["POST", "PATCH", "PATCH", "DELETE"])
  expect(state.unexpected).toEqual([])
})

test("alerta por quilometragem pode ser criado sem uma data de execução", async ({ page }) => {
  const state = await fixture(page)
  state.referenceState.available = false
  state.type.data.fields.splice(1)
  await page.goto("/frotas/veiculos/v1")
  await page.getByRole("tab", { name: "Alertas", exact: true }).click()
  await page.getByRole("button", { name: "Criar alerta", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome do alerta", { exact: true }).fill("Próxima revisão")
  await dialog.getByRole("combobox", { name: "Manutenção", exact: true }).click()
  await page.getByRole("option", { name: "Inspeção configurável", exact: true }).click()
  await dialog.getByLabel("Hodômetro *", { exact: true }).fill("100000")
  await expect(dialog.getByText(/Data de execução|A última manutenção registrada preenche/)).toHaveCount(0)
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await dialog.getByRole("checkbox", { name: "Acompanhar Hodômetro", exact: true }).check()
  await dialog.getByLabel("Distância após Hodômetro (km)", { exact: true }).fill("10000")
  await dialog.getByRole("combobox", { name: "Destinatários do alerta do veículo", exact: true }).click()
  await page.getByRole("option", { name: "Administradora Ana", exact: true }).click()
  await page.keyboard.press("Escape")
  await dialog.getByRole("button", { name: "Salvar alerta", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(state.writes[0].body.data.values).toEqual({ km: 100000 })
  await expect(page.getByTestId("fleet-vehicle-alert-card")).toContainText("Após percorrer 10.000 km desde a última manutenção.")
})

test("perfil com leitura de alertas não oferece ações de criação ou edição", async ({ page }) => {
  const state = await fixture(page, true)
  await page.goto("/frotas/veiculos/v1")
  await page.getByRole("tab", { name: "Alertas", exact: true }).click()
  await expect(page.getByText("Nenhum alerta configurado para este veículo.", { exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Criar alerta", exact: true })).toHaveCount(0)
  expect(state.writes).toEqual([])
  expect(state.unexpected).toEqual([])
})
