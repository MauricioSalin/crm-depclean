import { test, expect, type Locator, type Page } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { installAuthenticatedSession } from "./support/session"
import { installApiMock } from "./support/api-mock"

const file = path.resolve(process.cwd(), "../api-depclean/tmp/fleet-preview-access.json")
test.skip(!existsSync(file), "Start the isolated local fleet preview.")
const accounts = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : []
async function login(page: Page) {
  const account = accounts.find((entry: any) => entry.role === "admin")
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
}
async function modalStyle(dialog: Locator) {
  return dialog.evaluate((node) => { const css = getComputedStyle(node); return { display: css.display, maxHeight: css.maxHeight, width: css.width, padding: css.padding, overflow: css.overflow, gap: css.gap } })
}
async function headers(page: Page) { return (await page.locator("thead th").allTextContents()).map((value) => value.trim()) }

test("permission columns, action icons and accordion dialog share the CRM components", async ({ page, browser }) => {
  test.setTimeout(120000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page)
  await page.goto("/frotas/configuracoes?tab=profiles")
  await expect(page.getByRole("columnheader", { name: "Ordenar por Descrição", exact: true })).toBeVisible()
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), crm = await context.newPage()
  const name = `Perfil visual ${Date.now()}`
  try {
    await installAuthenticatedSession(crm)
    await installApiMock(crm)
    await crm.goto("/configuracoes?section=permissoes")
    await expect(crm.getByRole("columnheader", { name: "Ordenar por Descrição", exact: true })).toBeVisible()
    expect(await headers(page)).toEqual(await headers(crm))
    await page.screenshot({ path: "test-results/fleet-six-settings-desktop.png", animations: "disabled" })
    await page.getByRole("button", { name: "Novo perfil", exact: true }).click()
    await crm.getByRole("button", { name: "Novo Perfil", exact: true }).click()
    const dialog = page.getByRole("dialog"), reference = crm.getByRole("dialog")
    await expect(dialog.getByRole("heading", { name: "Nova Permissão", exact: true })).toBeVisible()
    expect(await modalStyle(dialog)).toEqual(await modalStyle(reference))
    await expect(dialog.getByRole("table")).toHaveCount(0)
    await dialog.getByLabel("Nome", { exact: true }).fill(name)
    await dialog.getByLabel("Descrição", { exact: true }).fill("Descrição persistida no padrão do CRM")
    await dialog.getByRole("checkbox", { name: "Selecionar todas as permissões de Veículos", exact: true }).check()
    await dialog.getByRole("button", { name: /^Veículos / }).click()
    for (const action of ["Visualizar", "Criar", "Editar", "Remover"]) await expect(dialog.getByRole("checkbox", { name: `${action} Veículos`, exact: true })).toBeChecked()
    await page.screenshot({ path: "test-results/fleet-permissions-crm-dialog.png", animations: "disabled" })
    await crm.screenshot({ path: "test-results/crm-permissions-reference-dialog.png", animations: "disabled" })
    await dialog.getByRole("button", { name: "Criar", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByPlaceholder("Buscar perfis...", { exact: true }).fill(name)
    const row = page.getByRole("row").filter({ hasText: name })
    await expect(row).toContainText("Descrição persistida no padrão do CRM")
    await row.getByRole("button", { name: "Ações do perfil", exact: true }).click()
    for (const action of ["Editar", "Excluir"]) await expect(page.getByRole("menuitem", { name: action, exact: true }).locator("svg")).toHaveCount(1)
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
    await expect(dialog.getByRole("heading", { name: "Editar Permissão", exact: true })).toBeVisible()
    await expect(dialog.getByLabel("Descrição", { exact: true })).toHaveValue("Descrição persistida no padrão do CRM")
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
    await page.getByPlaceholder("Buscar perfis...", { exact: true }).clear()
    const own = page.getByRole("row").filter({ hasText: "Administrador de Frotas" })
    await own.getByRole("button", { name: "Ações do perfil", exact: true }).click()
    await page.getByRole("menuitem", { name: "Visualizar", exact: true }).click()
    await expect(dialog.getByLabel("Nome", { exact: true })).toBeDisabled()
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toHaveCount(0)
  } finally {
    const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
    const authorization = { Authorization: `Bearer ${token}` }
    const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?part=configs&telemetry=false", { headers: authorization })
    const profile = (await response.json()).data.configs.find((record: any) => record.kind === "profiles" && record.name === name)
    if (profile) expect((await page.request.delete(`http://127.0.0.1:3433/api/v1/fleet/config/profiles/${profile.id}`, { headers: authorization })).ok()).toBe(true)
    await context.close()
  }
})

test("user columns, avatar, status and editing dialog match the CRM layout on desktop and mobile", async ({ page, browser }) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page)
  await page.goto("/frotas/configuracoes?tab=users")
  await expect(page.getByRole("columnheader", { name: "Ordenar por CPF", exact: true })).toBeVisible()
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), crm = await context.newPage()
  try {
    await installAuthenticatedSession(crm)
    await installApiMock(crm)
    await crm.goto("/configuracoes?section=usuarios")
    await expect(crm.getByRole("columnheader", { name: "Ordenar por CPF", exact: true })).toBeVisible()
    expect(await headers(page)).toEqual(await headers(crm))
    const driver = page.getByRole("row").filter({ hasText: "Motorista Frotas" })
    await expect(driver.locator('[data-slot="avatar"]')).toHaveCount(1)
    await expect(driver).toContainText("Ativo")
    await expect(driver.getByRole("combobox")).toHaveCount(0)
    await page.screenshot({ path: "test-results/fleet-users-crm-table.png", animations: "disabled" })
    await driver.getByRole("button", { name: "Ações do usuário", exact: true }).click()
    await expect(page.getByRole("menuitem", { name: "Editar", exact: true }).locator("svg")).toHaveCount(1)
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
    await crm.locator("tbody tr").first().getByRole("button", { name: "Ações do usuário", exact: true }).click()
    await crm.getByRole("menuitem", { name: "Editar", exact: true }).click()
    const dialog = page.getByRole("dialog"), reference = crm.getByRole("dialog")
    await expect(dialog.getByRole("heading", { name: "Editar Usuário do Sistema", exact: true })).toBeVisible()
    expect(await modalStyle(dialog)).toEqual(await modalStyle(reference))
    await expect(dialog.getByLabel("Nome *", { exact: true })).toHaveJSProperty("readOnly", true)
    await expect(dialog.getByRole("combobox", { name: "Perfil de permissão", exact: true })).toBeEnabled()
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
      const box = (await dialog.boundingBox())!
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
      await page.screenshot({ path: `test-results/fleet-user-dialog-${width}.png`, animations: "disabled" })
    }
  } finally { await context.close() }
})
