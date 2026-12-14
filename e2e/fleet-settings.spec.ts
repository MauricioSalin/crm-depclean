import { test, expect, type Page } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

const file = path.resolve(process.cwd(), "../api-depclean/tmp/fleet-preview-access.json")
test.skip(!existsSync(file), "Start the isolated local fleet preview.")
const accounts = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []
const baseApi = "http://127.0.0.1:3433/api/v1/fleet"

async function login(page: Page, role = "admin") {
  const account = accounts.find((entry: any) => entry.role === role)
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
}
async function authHeaders(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  return { Authorization: `Bearer ${token}` }
}

test("configurações concentram alertas e tipos no padrão do CRM e o header tem os atalhos corretos", async ({
  page,
}) => {
  test.setTimeout(90000)
  await login(page)
  await page.goto("/frotas/alertas")
  await expect(page).toHaveURL(/\/frotas\/configuracoes\?tab=alerts$/)
  await expect(page.getByRole("tab", { name: "Alertas", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  )
  await expect(page.getByRole("tab", { name: "Configurações dos alertas", exact: true })).toHaveCount(0)
  await expect(page.getByRole("tab", { name: "Notificações", exact: true })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Alertas", exact: true })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Tipos de manutenção", exact: true })).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Manutenções", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Configurar alerta", exact: true })).toHaveCount(0)
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: "Lembrete de registrar abastecimento", exact: true }) })
  const toggle = card.getByRole("switch", { name: "Ativar Lembrete de registrar abastecimento", exact: true })
  await expect(toggle).toBeVisible()
  const original = await toggle.getAttribute("aria-checked")
  try {
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-checked", original === "true" ? "false" : "true")
    await page.reload()
    await expect(toggle).toHaveAttribute("aria-checked", original === "true" ? "false" : "true")
    await toggle.click()
    await expect(toggle).toHaveAttribute("aria-checked", original!)
    await card
      .getByRole("button", { name: "Editar notificação Lembrete de registrar abastecimento", exact: true })
      .click()
    await expect(
      page.getByRole("dialog").getByLabel("Permanência no posto (minutos)", { exact: true }),
    ).toHaveCount(0)
    await expect(page.getByRole("dialog").getByText(/com a ignição desligada e um uso ativo/)).toBeVisible()
    await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click()
    await page.screenshot({
      path: "test-results/fleet-alerts-crm-desktop.png",
      fullPage: false,
      animations: "disabled",
    })
  } finally {
    const headers = await authHeaders(page)
    const response = await page.request.get(`${baseApi}/bootstrap?telemetry=false`, { headers })
    const rule = (await response.json()).data.configs.find((r: any) => r.id === "fuel_reminder")
    if (rule.data.enabled !== (original === "true"))
      await page.request.patch(`${baseApi}/config/alerts/fuel_reminder`, {
        headers,
        data: { data: { ...rule.data, enabled: original === "true" }, revision: rule.revision },
      })
  }
  await page.getByRole("button", { name: "Abrir menu do usuário", exact: true }).click()
  await expect(page.getByRole("menuitem").first()).toHaveText("Ativar notificações")
  await expect(page.getByRole("menuitem", { name: "Acessar Condomínios", exact: true })).toHaveCount(0)
  await expect(page.getByRole("menuitem", { name: "Configurações", exact: true })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("link", { name: "Condomínios", exact: true })).toBeVisible()
  await page.goto("/frotas/tipos-manutencao")
  await expect(page).toHaveURL(/\/frotas\/configuracoes\?tab=maintenance_types$/)
  await page.getByRole("button", { name: "Novo tipo de manutenção", exact: true }).click()
  const typeName = `Tipo de manutenção de teste ${Date.now()}`
  await page.getByRole("dialog").getByLabel("Nome", { exact: true }).fill(typeName)
  await page.getByRole("dialog").getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await expect(page.getByText(typeName, { exact: true })).toBeVisible()
  const headers = await authHeaders(page)
  const response = await page.request.get(`${baseApi}/bootstrap?telemetry=false`, { headers })
  const type = (await response.json()).data.configs.find((r: any) => r.name === typeName)
  expect(
    (await page.request.delete(`${baseApi}/config/maintenance_types/${type.id}`, { headers })).ok(),
  ).toBe(true)
})

test("cards de alertas e navegação das configurações cabem no celular", async ({ page }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 320, height: 740 })
  await login(page)
  await page.goto("/frotas/configuracoes?tab=alerts")
  const card = page
    .locator('[data-slot="card"]')
    .filter({ has: page.getByRole("heading", { name: "Lembrete de checkout ao retornar", exact: true }) })
  await expect(card.getByRole("switch")).toBeVisible()
  await expect(card.getByRole("button", { name: /^Editar notificação/ })).toBeVisible()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 320)
  await page.screenshot({
    path: "test-results/fleet-alerts-crm-mobile.png",
    fullPage: false,
    animations: "disabled",
  })
  await page.getByRole("tab", { name: "Tipos de manutenção", exact: true }).click()
  await expect(page.getByRole("button", { name: "Novo tipo de manutenção", exact: true })).toBeVisible()
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 320)
  await page.getByRole("button", { name: "Abrir menu do usuário", exact: true }).click()
  await expect(page.getByRole("menuitem").first()).toHaveText("Ativar notificações")
  await page.screenshot({
    path: "test-results/fleet-header-menu-mobile.png",
    fullPage: false,
    animations: "disabled",
  })
})

test("configurações seguem os breakpoints de largura e altura do CRM", async ({ page }) => {
  test.setTimeout(90000)
  await login(page)
  await page.goto("/frotas/configuracoes?tab=profiles")
  for (const viewport of [
    { width: 1440, height: 900, cards: true },
    { width: 1280, height: 900, cards: true },
    { width: 1024, height: 900, cards: true },
    { width: 1024, height: 719, cards: false },
    { width: 768, height: 900, cards: true },
    { width: 390, height: 844, cards: false },
    { width: 320, height: 740, cards: false },
  ]) {
    await page.setViewportSize(viewport)
    const nav = page.getByRole("tablist", { name: "Configurações", exact: true })
    await expect(nav).toHaveCount(1)
    await expect(nav.getByRole("tab")).toHaveCount(6)
    await expect(nav.getByRole("tab", { name: /^Perfis de Permissões/ })).toHaveAttribute("aria-selected", "true")
    const display = await nav.evaluate((element) => getComputedStyle(element).display)
    expect(display).toBe(viewport.cards ? "grid" : "flex")
    if (viewport.cards) {
      const positions = await nav.getByRole("tab").evaluateAll((tabs) => tabs.map((tab) => Math.round(tab.getBoundingClientRect().top)))
      expect(new Set(positions).size).toBe(1)
      if (viewport.width >= 1024) expect(await nav.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true)
    }
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", viewport.width)
    await page.screenshot({ path: `test-results/fleet-settings-${viewport.width}x${viewport.height}.png`, animations: "disabled" })
  }
  await page.getByRole("tab", { name: "Termos", exact: true }).click()
  await expect(page).toHaveURL(/tab=terms/)
  await expect(page.getByRole("button", { name: "Novo termo", exact: true })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole("button", { name: "Novo perfil", exact: true })).toBeVisible()
})

for (const role of ["admin", "driver"]) {
  test(`notificações exibem somente os avisos do próprio ${role}`, async ({ page }) => {
    test.setTimeout(90000)
    await login(page, role)
    await page.route("**/fleet/bootstrap**", async (route) => {
      const part = new URL(route.request().url()).searchParams.get("part")
      if (part && part !== "notifications") return route.continue()
      const response = await route.fetch()
      const payload = await response.json()
      const data = payload.data
      data.records = data.records.filter((r: any) => r.kind !== "alert_events")
      for (const [id, recipientId] of [
        ["Aviso pessoal de teste", data.me.id],
        ["Aviso privado de outro usuário", "other-user"],
      ]) {
        data.records.push({
          id,
          kind: "alert_events",
          name: id,
          vehicleId: "",
          driverId: "",
          data: { recipientId, message: id, readAt: "2026-11-12T12:00:00Z" },
          createdAt: "2026-11-12T12:00:00Z",
          updatedAt: "2026-11-12T12:00:00Z",
          revision: 1,
        })
      }
      await route.fulfill({ response, json: payload })
    })
    await page.goto("/frotas/notificacoes")
    await expect(page.getByText("Aviso pessoal de teste", { exact: true }).first()).toBeVisible({
      timeout: 60000,
    })
    await expect(page.getByText("Aviso privado de outro usuário", { exact: true })).toHaveCount(0)
    await expect(page.locator("main table")).toHaveCount(0)
    await expect(page.getByRole("heading", { name: "Aviso pessoal de teste", exact: true })).toBeVisible()
    if (role === "admin") await page.screenshot({ path: "test-results/fleet-notifications-crm-cards.png", fullPage: false, animations: "disabled" })
  })
}
