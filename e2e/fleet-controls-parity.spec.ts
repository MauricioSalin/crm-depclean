import { test, expect, type Page, type Locator } from "@playwright/test"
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
async function geometry(locator: Locator) {
  return locator.evaluate((node) => { const css = getComputedStyle(node); return { height: css.height, fontSize: css.fontSize, borderRadius: css.borderRadius, padding: css.padding } })
}

test("fleet forms share CRM input and checkbox sizing with a fixed header and footer across screen sizes", async ({ page, browser }) => {
  test.setTimeout(120000)
  const name = `Checklist visual ${Date.now()}`
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page)
  await page.goto("/frotas/checklists")
  await page.getByRole("button", { name: "Novo cadastro", exact: true }).click()
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } }), crm = await context.newPage()
  try {
    await installAuthenticatedSession(crm)
    await installApiMock(crm)
    await crm.goto("/configuracoes?section=permissoes")
    await crm.getByRole("button", { name: "Novo Perfil", exact: true }).click()
    const dialog = page.getByRole("dialog"), reference = crm.getByRole("dialog")
    const active = dialog.getByRole("checkbox", { name: "Ativo", exact: true })
    await expect(active).toBeChecked()
    await expect(dialog.getByRole("button", { name: "Carro", exact: true })).toBeVisible()
    await dialog.getByRole("button", { name: "Carro", exact: true }).click()
    await expect(dialog.getByRole("button", { name: "Carro", exact: true })).toHaveAttribute("aria-pressed", "true")
    const referenceCheck = reference.getByRole("checkbox").first()
    await referenceCheck.check()
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 719 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
      await page.setViewportSize(viewport)
      await crm.setViewportSize(viewport)
      expect(await geometry(dialog.getByLabel("Nome", { exact: true }))).toEqual(await geometry(reference.getByLabel("Nome", { exact: true })))
      const checkbox = await active.boundingBox(), checkboxReference = await referenceCheck.boundingBox()
      expect(checkbox!.height).toBe(16)
      expect(checkbox!.width).toBe(16)
      expect(checkbox!.height).toBe(checkboxReference!.height)
      await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
      await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeInViewport()
      expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate((body) => body.contains(document.querySelector('[role="dialog"] [data-slot="dialog-footer"]')))).toBe(false)
      await page.screenshot({ path: `test-results/fleet-form-controls-${viewport.width}.png`, animations: "disabled" })
    }
    await dialog.getByLabel("Nome", { exact: true }).fill(name)
    for (let index = 0; index < 8; index++) await dialog.getByRole("button", { name: "Adicionar item", exact: true }).click()
    for (let index = 1; index <= 9; index++) await dialog.getByRole("textbox", { name: `Item ${index}`, exact: true }).fill(`Conferência ${index}`)
    await dialog.locator('[data-slot="form-dialog-body"]').evaluate((body) => { body.scrollTop = body.scrollHeight })
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(page.getByText(name, { exact: true })).toBeVisible()
  } finally {
    const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
    const headers = { Authorization: `Bearer ${token}` }
    const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?part=configs&telemetry=false", { headers })
    const record = (await response.json()).data.configs.find((item: any) => item.kind === "checklists" && item.name === name)
    if (record) expect((await page.request.delete(`http://127.0.0.1:3433/api/v1/fleet/config/checklists/${record.id}`, { headers })).ok()).toBe(true)
    await context.close()
  }
})

test("shared numeric fields support negative coordinates and retain positive field validation", async ({ page }) => {
  await login(page)
  await page.goto("/frotas/configuracoes?tab=stations")
  await page.getByRole("button", { name: "Novo posto", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome", { exact: true }).fill("Prévia de coordenadas")
  await dialog.getByLabel("Rua", { exact: true }).fill("Rua de teste")
  await dialog.getByLabel("Cidade", { exact: true }).fill("Porto Alegre")
  await dialog.getByLabel("UF", { exact: true }).fill("RS")
  await dialog.getByText("Coordenadas", { exact: true }).click()
  const latitude = dialog.getByLabel("Latitude", { exact: true }), longitude = dialog.getByLabel("Longitude", { exact: true })
  await latitude.fill("-30,25")
  await longitude.fill("-51.15")
  await longitude.blur()
  await expect(latitude).toHaveValue("-30.25")
  await expect(longitude).toHaveValue("-51.15")
  await latitude.fill("-100")
  await latitude.blur()
  await expect(latitude).toHaveValue("-90")
  const radius = dialog.getByLabel("Raio de chegada (metros)", { exact: true })
  await radius.fill("abc90")
  await radius.blur()
  await expect(radius).toHaveValue("90")
  await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeEnabled()
  await expect(dialog.locator('input[type="number"]')).toHaveCount(0)
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
})
