import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

const baseApi = "http://127.0.0.1:3433/api/v1/fleet"
async function login(page: Page) {
  const account = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8"))
    .find((entry: { role: string }) => entry.role === "admin")
  await page.addInitScript(() => {
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", {
      value: () => { throw new Error("Station forms must not request the user's location") },
    })
  })
  await page.route("https://www.openstreetmap.org/**", (route) => route.fulfill({ body: "<html></html>", contentType: "text/html" }))
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
  await page.goto("/frotas/configuracoes?tab=stations")
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  return { Authorization: `Bearer ${token}` }
}

test("station fields save separately, default to 50m and keep Ativo last on desktop and mobile", async ({ page }) => {
  test.setTimeout(90000)
  const headers = await login(page)
  const name = `Posto campos separados ${Date.now()}`
  let stationId: string | undefined
  try {
    await page.getByRole("button", { name: "Novo posto", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Novo posto", exact: true })
    for (const label of ["Nome", "Rua", "Número", "Complemento", "Bairro", "Cidade", "UF", "CEP"])
      await expect(dialog.getByLabel(label, { exact: true })).toBeVisible()
    await expect(dialog.getByRole("button", { name: "Usar minha localização", exact: true })).toHaveCount(0)
    await expect(dialog.getByText(/tempo de permanência|Cadastre um posto usado/)).toHaveCount(0)
    await expect(dialog.getByLabel("Raio de chegada (metros)", { exact: true })).toHaveValue("50")
    await expect(dialog.locator('[data-slot="form-dialog-body"] > div > :last-child')).toContainText("Ativo")
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeInViewport()
      await dialog.getByRole("switch", { name: "Ativo", exact: true }).scrollIntoViewIfNeeded()
      await page.screenshot({ path: `test-results/fleet-station-empty-${width}.png`, animations: "disabled" })
    }
    const fields = { Nome: name, Rua: "Rua dos Testes", Número: "100", Complemento: "Loja 2", Bairro: "Centro", Cidade: "Porto Alegre", UF: "rs", CEP: "90000-000" }
    for (const [label, value] of Object.entries(fields)) await dialog.getByLabel(label, { exact: true }).fill(value)
    await expect(dialog.getByLabel("UF", { exact: true })).toHaveValue("RS")
    await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeDisabled()
    const queries: string[] = []
    await page.route("**/fleet/station-address?**", (route) => {
      queries.push(new URL(route.request().url()).searchParams.get("q") ?? "")
      return route.fulfill({ json: { data: [{ label: "Rua dos Testes, 100, Porto Alegre, RS", latitude: -1, longitude: -1 }] } })
    })
    await dialog.getByRole("button", { name: "Localizar endereço", exact: true }).click()
    await dialog.getByRole("button", { name: "Usar este local", exact: true }).click()
    expect(queries[0]).toBe("Rua dos Testes, 100, Centro, Porto Alegre, RS, 90000-000")
    await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeEnabled()
    await dialog.getByLabel("Número", { exact: true }).fill("101")
    await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeDisabled()
    await expect(dialog.locator("iframe")).toHaveCount(0)
    await dialog.getByRole("button", { name: "Localizar endereço", exact: true }).click()
    await dialog.getByRole("button", { name: "Usar este local", exact: true }).click()
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
      expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeInViewport()
      await dialog.getByLabel("Nome", { exact: true }).scrollIntoViewIfNeeded()
      await page.screenshot({ path: `test-results/fleet-station-form-${width}.png`, animations: "disabled" })
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    const saved = page.waitForResponse((response) => response.url().endsWith("/fleet/config/stations") && response.request().method() === "POST")
    await dialog.getByRole("button", { name: "Salvar posto", exact: true }).click()
    const response = await saved
    expect(response.ok(), await response.text()).toBe(true)
    const payload = response.request().postDataJSON().data
    expect(payload).toMatchObject({ street: "Rua dos Testes", number: "101", complement: "Loja 2", neighborhood: "Centro", city: "Porto Alegre", state: "RS", zipCode: "90000-000", radius: 50 })
    await expect(dialog).toHaveCount(0)
    const configs = (await (await page.request.get(`${baseApi}/bootstrap?part=configs&telemetry=false`, { headers })).json()).data.configs
    const station = configs.find((record: { name: string }) => record.name === name)
    stationId = station.id
    expect(station.data).toMatchObject(payload)
    const row = page.getByRole("row").filter({ hasText: name })
    await row.getByRole("button", { name: "Ações", exact: true }).click()
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
    const edit = page.getByRole("dialog", { name: "Editar posto", exact: true })
    await expect(edit.getByLabel("Número", { exact: true })).toHaveValue("101")
    await expect(edit.getByLabel("Complemento", { exact: true })).toHaveValue("Loja 2")
    await edit.getByRole("switch", { name: "Ativo", exact: true }).click()
    await edit.getByRole("button", { name: "Salvar posto", exact: true }).click()
    await expect(edit).toHaveCount(0)
    const updated = (await (await page.request.get(`${baseApi}/bootstrap?part=configs&telemetry=false`, { headers })).json()).data.configs.find((record: { id: string }) => record.id === stationId)
    expect(updated.data.active).toBe(false)
    expect(updated.data.street).toBe("Rua dos Testes")
  } finally {
    const configs = (await (await page.request.get(`${baseApi}/bootstrap?part=configs&telemetry=false`, { headers })).json()).data.configs
    stationId ??= configs.find((record: { name: string }) => record.name === name)?.id
    if (stationId) expect((await page.request.delete(`${baseApi}/config/stations/${stationId}`, { headers })).ok()).toBe(true)
  }
})

test("editing a legacy station preserves its address, coordinates and radius", async ({ page }) => {
  test.setTimeout(60000)
  const headers = await login(page)
  const name = `Posto legado ${Date.now()}`
  const data = { name, address: "Avenida antiga, 20, Porto Alegre, RS", latitude: -1, longitude: -1, radius: 80, active: true }
  const created = await page.request.post(`${baseApi}/config/stations`, { headers, data: { data } })
  expect(created.ok()).toBe(true)
  const configs = async () => (await (await page.request.get(`${baseApi}/bootstrap?part=configs&telemetry=false`, { headers })).json()).data.configs
  const station = (await configs()).find((record: { name: string }) => record.name === name)
  try {
    await page.reload()
    await page.getByRole("row").filter({ hasText: name }).getByRole("button", { name: "Ações", exact: true }).click()
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
    const dialog = page.getByRole("dialog", { name: "Editar posto", exact: true })
    await expect(dialog.getByLabel("Rua", { exact: true })).toHaveValue(data.address)
    await expect(dialog.getByLabel("Raio de chegada (metros)", { exact: true })).toHaveValue("80")
    await dialog.getByRole("switch", { name: "Ativo", exact: true }).click()
    await dialog.getByRole("button", { name: "Salvar posto", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    expect((await configs()).find((record: { id: string }) => record.id === station.id).data).toEqual({ ...data, active: false })
  } finally {
    expect((await page.request.delete(`${baseApi}/config/stations/${station.id}`, { headers })).ok()).toBe(true)
  }
})

test("fuel alert explains ignition off and no longer offers a dwell setting", async ({ page }) => {
  test.setTimeout(60000)
  await login(page)
  await page.goto("/frotas/configuracoes?tab=alerts")
  await page.getByRole("button", { name: "Editar notificação Lembrete de registrar abastecimento", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByText(/com a ignição desligada e um uso ativo/)).toBeVisible()
  await expect(dialog.getByLabel("Permanência no posto (minutos)", { exact: true })).toHaveCount(0)
  await expect(dialog.getByLabel("Intervalo entre lembretes (minutos)", { exact: true })).toBeVisible()
})
