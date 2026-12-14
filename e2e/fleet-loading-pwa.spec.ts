import { test, expect, type Page } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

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
function gate() { let release!: () => void; const promise = new Promise<void>((resolve) => { release = resolve }); return { promise, release } }

test("menu stays visible and dashboard widgets load independently of slow tracker and requests", async ({ page }) => {
  test.setTimeout(90000)
  const requests = gate(), telemetry = gate(), vehicles = gate()
  await page.route("**/fleet/bootstrap**", async (route) => {
    const part = new URL(route.request().url()).searchParams.get("part")
    if (part === "requests") await requests.promise
    if (part === "telemetry") await telemetry.promise
    if (part === "vehicles") await vehicles.promise
    await route.continue()
  })
  try {
    await login(page)
    await expect(page.getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
    await expect(page.getByRole("link", { name: "Solicitações", exact: true })).toBeVisible()
    await expect(page.getByRole("status", { name: "Carregando Veículos em uso", exact: true })).toBeVisible()
    await expect(page.getByRole("status", { name: "Carregando Solicitações abertas", exact: true })).toBeVisible()
    vehicles.release()
    await expect(page.locator('[data-widget="Veículos em uso"]')).toBeVisible()
    await expect(page.getByRole("status", { name: "Carregando Solicitações abertas", exact: true })).toBeVisible()
    await expect(page.getByRole("status", { name: "Carregando Sinais recentes", exact: true })).toBeVisible()
    await page.screenshot({ path: "test-results/fleet-dashboard-independent-loading.png", animations: "disabled" })
    const labels = await page.locator("aside").getByRole("link").allTextContents()
    await page.getByRole("link", { name: "Configurações", exact: true }).click()
    await expect(page.getByRole("heading", { name: "Configurações", exact: true })).toBeVisible()
    expect(await page.locator("aside").getByRole("link").allTextContents()).toEqual(labels)
    // The page uses cached settings while dashboard requests remain pending.
    await expect(page.getByRole("tab", { name: "Usuários do Sistema", exact: true })).toBeVisible()
    requests.release()
    await page.getByRole("link", { name: "Dashboard", exact: true }).click()
    await expect(page.locator('[data-widget="Solicitações abertas"]')).toBeVisible()
    await expect(page.getByRole("status", { name: "Carregando Sinais recentes", exact: true })).toBeVisible()
    expect(await page.locator("aside").getByRole("link").allTextContents()).toEqual(labels)
  } finally { requests.release(); telemetry.release(); vehicles.release() }
})

test("widget errors are isolated and can be retried without hiding the dashboard or menu", async ({ page }) => {
  test.setTimeout(90000)
  let fail = true
  await page.route("**/fleet/bootstrap**", async (route) => {
    if (new URL(route.request().url()).searchParams.get("part") === "requests" && fail) return route.fulfill({ status: 503, json: { message: "Temporary test error" } })
    await route.continue()
  })
  await login(page)
  const error = page.getByRole("alert").filter({ hasText: "Não foi possível carregar solicitações abertas." })
  await expect(error).toBeVisible()
  await expect(page.locator('[data-widget="Veículos em uso"]')).toBeVisible()
  await expect(page.getByRole("link", { name: "Configurações", exact: true })).toBeVisible()
  fail = false
  await error.getByRole("button", { name: "Tentar novamente", exact: true }).click()
  await expect(page.locator('[data-widget="Solicitações abertas"]')).toBeVisible()
  await expect(error).toHaveCount(0)
})

test("pages show shimmer skeletons and retain the authorized menu while loading", async ({ page }) => {
  test.setTimeout(90000)
  await login(page)
  const requests = gate()
  await page.route("**/fleet/bootstrap**", async (route) => {
    if (new URL(route.request().url()).searchParams.get("part") === "fuels") await requests.promise
    await route.continue()
  })
  try {
    await page.getByRole("link", { name: "Abastecimentos", exact: true }).click()
    await expect(page.getByRole("status", { name: "Carregando Abastecimentos", exact: true })).toBeVisible()
    const skeleton = page.locator('[data-slot="skeleton"]').first()
    await expect(skeleton).toBeVisible()
    expect(await skeleton.evaluate((node) => getComputedStyle(node, "::before").animationName)).toBe("skeleton-shimmer")
    await expect(page.getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
    requests.release()
    await expect(page.getByRole("columnheader", { name: "Ordenar por Registro", exact: true })).toBeVisible()
    await expect(page.getByTestId("fleet-skeleton")).toHaveCount(0)
  } finally { requests.release() }
})

test("CRM and Frotas have separate manifest identities and service worker registrations", async ({ page }) => {
  await page.goto("/login?portal=frotas")
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/frotas/manifest.webmanifest")
  const fleet = await (await page.request.get("/frotas/manifest.webmanifest")).json()
  const crm = await (await page.request.get("/manifest.webmanifest")).json()
  expect(fleet.id).not.toBe(crm.id)
  expect(fleet.name).toBe("Depclean Frotas")
  expect(fleet.scope).toBe("/frotas")
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).some((registration) => registration.scope.endsWith("/frotas")))).toBe(true)
  await page.getByRole("tab", { name: "Condomínios", exact: true }).click()
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/manifest.webmanifest")
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(2)
  await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations())
    .filter((registration) => registration.active?.state === "activated")
    .map((registration) => ({ scope: new URL(registration.scope).pathname, script: new URL(registration.active!.scriptURL).pathname }))
  )).toEqual(expect.arrayContaining([{ scope: "/", script: "/sw.js" }, { scope: "/frotas", script: "/frotas/sw.js" }]))
  await page.getByRole("tab", { name: "Frotas", exact: true }).click()
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/frotas/manifest.webmanifest")
})

test("revoked fleet access overrides cached permissions while a network failure preserves the menu", async ({ page }) => {
  await login(page)
  await expect(page.getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
  await page.route("**/fleet/session", (route) => route.fulfill({ status: 403, json: { message: "Acesso revogado" } }))
  await page.getByRole("button", { name: "Abrir notificações", exact: true }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByText("Não foi possível abrir o Frotas.", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "Veículos", exact: true })).toHaveCount(0)
})
