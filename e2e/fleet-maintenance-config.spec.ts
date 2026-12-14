import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

test.use({ actionTimeout: 15000 })

test("dados configurados aparecem na manutenção e na previsão, com seleção antes dos dados", async ({ page }) => {
  test.setTimeout(90000)
  const account = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8")).find((entry: any) => entry.role === "admin")
  const login = await page.request.post("http://127.0.0.1:3433/api/v1/auth/login", { data: { identifier: account.email, password: account.password } })
  expect(login.ok()).toBe(true)
  const { data: session } = await login.json()
  await page.addInitScript((session) => {
    localStorage.setItem("depclean.accessToken", session.accessToken)
    localStorage.setItem("depclean.refreshToken", session.refreshToken)
    localStorage.setItem("depclean.user", JSON.stringify(session.user))
    localStorage.setItem("depclean.expiresAt", String(JSON.parse(atob(session.accessToken.split(".")[1])).exp * 1000))
  }, session)
  const token = session.accessToken
  const headers = { Authorization: `Bearer ${token}` }
  const api = "http://127.0.0.1:3433/api/v1/fleet"
  const configs = async () => (await (await page.request.get(`${api}/bootstrap?part=configs`, { headers })).json()).data.configs
  const name = `Inspeção configurável ${Date.now()}`
  let typeId = "", maintenanceId = "", vehicleId = "", alertId = ""
  try {
    await page.goto("/frotas/configuracoes?tab=maintenance_types")
    await page.getByRole("button", { name: "Novo tipo de manutenção", exact: true }).click()
    let dialog = page.getByRole("dialog", { name: "Novo tipo de manutenção", exact: true })
    await dialog.getByLabel("Nome", { exact: true }).fill(name)
    await expect(dialog.getByText("Previsão de manutenção", { exact: true })).toHaveCount(0)
    await expect(dialog.getByText("Campos personalizados", { exact: true })).toHaveCount(0)
    for (const [index, field] of [
      ["Hodômetro da inspeção", "Quilometragem"], ["Validade da inspeção", "Data / prazo"],
      ["Quantidade aplicada", "Número"], ["Produto aplicado", "Texto"],
    ].entries()) {
      await dialog.getByRole("button", { name: "Adicionar campo", exact: true }).click()
      await dialog.getByLabel("Nome do campo", { exact: true }).nth(index).fill(field[0])
      await dialog.getByRole("combobox", { name: "Tipo de dado", exact: true }).nth(index).click()
      await page.getByRole("option", { name: field[1], exact: true }).click()
      await dialog.getByRole("checkbox", { name: `Campo ${index + 1} obrigatório`, exact: true }).check()
    }
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await page.screenshot({ path: `test-results/fleet-maintenance-type-${width}.png` })
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
      await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
    }
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    typeId = (await configs()).find((record: any) => record.name === name).id
    await page.goto("/frotas/manutencoes")
    await page.getByRole("button", { name: "Registrar manutenção", exact: true }).click()
    dialog = page.getByRole("dialog", { name: "Registrar manutenção", exact: true })
    await expect(dialog.getByRole("list", { name: "Etapas do formulário", exact: true })).toHaveCount(0)
    await dialog.getByRole("combobox", { name: "Manutenção", exact: true }).click()
    await page.getByRole("option", { name, exact: true }).click()
    await dialog.getByRole("combobox", { name: "Veículo", exact: true }).click()
    await page.getByRole("option").nth(1).click()
    await expect(dialog.getByLabel("Hodômetro da inspeção *", { exact: true })).toHaveCount(0)
    await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(dialog.getByRole("combobox", { name: "Manutenção", exact: true })).toHaveCount(0)
    await expect(dialog.getByLabel("Quilometragem na execução", { exact: true })).toHaveCount(0)
    await expect(dialog.getByLabel("Próxima manutenção (km)", { exact: true })).toHaveCount(0)
    await dialog.getByLabel("Hodômetro da inspeção *", { exact: true }).fill("100000")
    await dialog.getByLabel("Quantidade aplicada *", { exact: true }).fill("2,5")
    await dialog.getByLabel("Produto aplicado *", { exact: true }).fill("Produto de teste")
    await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
    await expect(dialog.getByRole("button", { name: "Data da manutenção", exact: true })).toHaveCount(0)
    await dialog.getByRole("button", { name: "Validade da inspeção *", exact: true }).click()
    await page.locator('[data-slot="calendar"] button[data-day]').first().click()
    await page.screenshot({ path: "test-results/fleet-maintenance-dynamic-data-320.png" })
    await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
    const saved = page.waitForResponse((response) => response.url().endsWith("/fleet/maintenance") && response.request().method() === "POST")
    await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
    const response = await saved
    expect(response.ok()).toBe(true)
    const body = response.request().postDataJSON().data
    expect(body).not.toHaveProperty("odometer")
    expect(body).not.toHaveProperty("nextOdometer")
    await expect(dialog).toHaveCount(0)
    const maintenance = (await (await page.request.get(`${api}/bootstrap?part=maintenance`, { headers })).json()).data.records.find((record: any) => record.data.typeId === typeId)
    maintenanceId = maintenance.id
    vehicleId = maintenance.vehicleId
    await page.goto(`/frotas/veiculos/${vehicleId}`)
    await page.getByRole("tab", { name: "Alertas", exact: true }).click()
    await page.getByRole("button", { name: "Criar alerta", exact: true }).click()
    const forecast = page.getByRole("dialog", { name: /^Criar alerta/ })
    await expect(forecast.getByRole("list", { name: "Etapas do formulário", exact: true })).toHaveCount(0)
    await forecast.getByRole("combobox", { name: "Manutenção", exact: true }).click()
    await page.getByRole("option", { name, exact: true }).click()
    await forecast.getByLabel("Nome do alerta", { exact: true }).fill(`Alerta ${name}`)
    await expect(forecast.getByLabel("Hodômetro da inspeção *", { exact: true })).toHaveValue("100000")
    await expect(forecast.getByLabel("Hodômetro da inspeção *", { exact: true })).toHaveAttribute("readonly", "")
    await expect(forecast.getByRole("button", { name: "Data de execução *", exact: true })).toHaveCount(0)
    await forecast.getByRole("button", { name: "Continuar", exact: true }).click()
    await expect(forecast.getByRole("checkbox", { name: "Acompanhar Quantidade aplicada", exact: true })).toBeVisible()
    await expect(forecast.getByRole("checkbox", { name: "Acompanhar Produto aplicado", exact: true })).toBeVisible()
    await forecast.getByRole("checkbox", { name: "Acompanhar Hodômetro da inspeção", exact: true }).check()
    await forecast.getByLabel("Distância após Hodômetro da inspeção (km)", { exact: true }).fill("10000")
    await forecast.getByRole("checkbox", { name: "Acompanhar prazo", exact: true }).check()
    await forecast.getByLabel("Prazo", { exact: true }).fill("6")
    await forecast.getByRole("combobox", { name: "Destinatários do alerta do veículo", exact: true }).click()
    await page.getByRole("option").first().click()
    await page.keyboard.press("Escape")
    await page.screenshot({ path: "test-results/fleet-maintenance-alert-fields-320.png" })
    await forecast.getByRole("button", { name: "Salvar alerta", exact: true }).click()
    await expect(forecast).toHaveCount(0)
    const rules = (await (await page.request.get(`${api}/vehicles/${vehicleId}/alerts`, { headers })).json()).data
    const created = rules.find((rule: any) => rule.data.typeId === typeId && rule.data.conditions.length === 2)
    expect(created).toBeTruthy()
    alertId = created.id
  } finally {
    test.setTimeout(test.info().timeout + 15000)
    if (alertId) await page.request.delete(`${api}/vehicles/${vehicleId}/alerts/${alertId}?revision=1`, { headers })
    if (maintenanceId) await page.request.delete(`${api}/maintenance/${maintenanceId}`, { headers })
    if (typeId) await page.request.delete(`${api}/config/maintenance_types/${typeId}`, { headers })
  }
})
