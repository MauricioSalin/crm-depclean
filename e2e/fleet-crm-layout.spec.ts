import { test, expect, type Locator, type Page } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { installAuthenticatedSession } from "./support/session"
import { installApiMock } from "./support/api-mock"

const file = path.resolve(process.cwd(), "../api-depclean/tmp/fleet-preview-access.json")
test.skip(!existsSync(file), "Start the isolated fleet preview.")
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

async function appearance(locator: Locator) {
  return locator.evaluate((element) => {
    const css = getComputedStyle(element)
    return Object.fromEntries(["color", "backgroundColor", "borderColor", "borderRadius", "fontSize", "fontWeight", "height", "paddingTop", "paddingBottom"].map((key) => [key, css[key as keyof CSSStyleDeclaration]]))
  })
}

test("Frotas e CRM compartilham cores do menu, cabeçalho e regras das listas", async ({ page, browser }) => {
  test.setTimeout(120000)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const unexpectedRequests: string[] = []
  page.on("request", (request) => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith("/api/v1/notifications/push/")) return
    if (/\/api\/v1\/(notifications|clients|contracts|services)($|\/)/.test(pathname)) unexpectedRequests.push(request.url())
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await login(page)
  await page.goto("/frotas/veiculos")
  await expect(page.getByRole("columnheader", { name: "Ordenar por Placa", exact: true })).toBeVisible({ timeout: 60000 })
  const crmContext = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const crm = await crmContext.newPage()
  await installAuthenticatedSession(crm)
  await installApiMock(crm)
  try {
    await crm.goto("/clientes")
    await expect(crm.getByRole("heading", { name: "Clientes", exact: true })).toBeVisible()
    await expect(crm.getByPlaceholder(/Pesquise por/)).toBeVisible()
    expect(await appearance(page.getByRole("link", { name: "Veículos", exact: true }))).toEqual(await appearance(crm.getByRole("link", { name: "Clientes", exact: true })))
    expect(await appearance(page.getByRole("link", { name: "Relatórios", exact: true }))).toEqual(await appearance(crm.getByRole("link", { name: "Relatórios", exact: true })))
    expect(await appearance(page.locator('[data-slot="dashboard-toolbar"]'))).toEqual(await appearance(crm.locator('[data-slot="dashboard-toolbar"]')))
    expect(await appearance(page.getByRole("heading", { name: "Veículos", exact: true }))).toEqual(await appearance(crm.getByRole("heading", { name: "Clientes", exact: true })))
    await expect(page.getByRole("tab", { name: "Visualizar em tabela", exact: true })).toHaveAttribute("data-state", "active")
    await expect(page.getByRole("button", { name: "Ir para a próxima página", exact: true })).toBeInViewport()
    await page.screenshot({ path: "test-results/fleet-crm-layout-desktop.png", animations: "disabled" })
    await crm.screenshot({ path: "test-results/crm-reference-desktop.png", animations: "disabled" })
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 })
      await crm.setViewportSize({ width, height: 844 })
      await expect(page.getByRole("tab", { name: "Visualizar em cards", exact: true })).toHaveAttribute("data-state", "active")
      expect(await appearance(page.locator('[data-slot="dashboard-toolbar"]'))).toEqual(await appearance(crm.locator('[data-slot="dashboard-toolbar"]')))
      await expect(page.getByRole("textbox", { name: "Buscar veículos", exact: true })).toBeHidden()
      await page.getByRole("button", { name: "Filtros", exact: true }).click()
      await expect(page.getByRole("textbox", { name: "Buscar veículos", exact: true })).toBeVisible()
      await page.getByRole("combobox", { name: "Status", exact: true }).click()
      await page.getByRole("option", { name: "Disponível", exact: true }).click()
      await page.getByRole("combobox", { name: "Status", exact: true }).click()
      await page.getByRole("option", { name: "Todos os status", exact: true }).click()
      await page.getByRole("button", { name: "Filtros", exact: true }).click()
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
      for (const name of ["Novo veículo", "Tipos de veículo"]) {
        const action = page.getByRole("button", { name, exact: true })
        expect(await action.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true)
      }
      await page.screenshot({ path: `test-results/fleet-crm-layout-mobile-${width}.png`, animations: "disabled" })
      await page.getByRole("button", { name: "Abrir menu", exact: true }).click()
      await crm.getByRole("button", { name: "Abrir menu", exact: true }).click()
      expect(await appearance(page.getByRole("link", { name: "Veículos", exact: true }).last())).toEqual(await appearance(crm.getByRole("link", { name: "Clientes", exact: true }).first()))
      await page.keyboard.press("Escape")
      await crm.keyboard.press("Escape")
    }
    expect(unexpectedRequests).toEqual([])
    expect(errors).toEqual([])
  } finally { await crmContext.close() }
})

test("busca global do Frotas usa o componente do CRM e abre o perfil do veículo", async ({ page }) => {
  test.setTimeout(90000)
  await login(page)
  await page.goto("/frotas/configuracoes")
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?telemetry=false", { headers: { Authorization: `Bearer ${token}` } })
  const vehicle = (await response.json()).data.vehicles[0]
  await page.getByPlaceholder("Pesquise por veículos", { exact: true }).fill(vehicle.plate)
  await page.locator("#global-search-results").getByRole("button").filter({ hasText: vehicle.plate }).click()
  await expect(page).toHaveURL(new RegExp(`/frotas/veiculos/${vehicle.id}$`))
  await expect(page.getByRole("heading", { name: vehicle.plate, exact: true })).toBeVisible()
})
