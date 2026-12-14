import { test, expect } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"

test("modal de alertas usa controles do CRM e prazos de solicitações em dias", async ({ page }) => {
  test.setTimeout(60000)
  const account = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8")).find((entry: any) => entry.role === "admin")
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const headers = { Authorization: `Bearer ${token}` }
  const api = "http://127.0.0.1:3433/api/v1/fleet"
  const configs = async () => (await (await page.request.get(`${api}/bootstrap?part=configs`, { headers })).json()).data.configs
  const initial = (await configs()).find((record: any) => record.id === "request_approved")
  try {
    await page.goto("/frotas/configuracoes?tab=alerts")
    for (const id of ["request_waiting", "request_in_progress", "request_new", "request_approved"]) {
      const record = (await configs()).find((entry: any) => entry.id === id)
      await page.getByRole("button", { name: `Editar notificação ${record.name}`, exact: true }).click()
      const dialog = page.getByRole("dialog", { name: "Editar Notificação Padrão", exact: true })
      await expect(dialog.getByLabel("Nome", { exact: true })).toBeDisabled()
      await expect(dialog.getByLabel("Descrição", { exact: true })).toBeVisible()
      await expect(dialog.getByRole("button", { name: "Sistema", exact: true })).toHaveAttribute("aria-pressed", /true|false/)
      await expect(dialog.getByRole("switch", { name: "Regra ativa", exact: true })).toBeVisible()
      await expect(dialog.getByRole("combobox", { name: "Destinatários da notificação", exact: true })).toBeVisible()
      await expect(dialog.getByText(/\(minutos\)/)).toHaveCount(0)
      if (["request_waiting", "request_in_progress", "request_approved"].includes(id)) await expect(dialog.getByLabel("Prazo sem andamento (dias)", { exact: true })).toHaveValue(String(Math.ceil(record.data.minutes / 1440)))
      else await expect(dialog.getByLabel("Prazo sem andamento (dias)", { exact: true })).toHaveCount(0)
      if (id !== "request_approved") { await dialog.getByRole("button", { name: "Cancelar", exact: true }).click(); continue }
      await dialog.getByLabel("Prazo sem andamento (dias)", { exact: true }).fill("3")
      await dialog.getByLabel("Descrição", { exact: true }).fill("Avisar quando a solicitação aprovada ficar sem andamento.")
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 900 })
        await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
        await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
        await page.screenshot({ path: `test-results/fleet-alert-dialog-crm-${width}.png` })
      }
      const saved = page.waitForResponse((response) => response.url().endsWith("/fleet/config/alerts/request_approved") && response.request().method() === "PATCH")
      await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
      const response = await saved
      expect(response.ok()).toBe(true)
      expect(response.request().postDataJSON().data.minutes).toBe(4320)
      await expect(dialog).toHaveCount(0)
      await page.getByRole("button", { name: `Editar notificação ${record.name}`, exact: true }).click()
      await expect(dialog.getByLabel("Prazo sem andamento (dias)", { exact: true })).toHaveValue("3")
      await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
    }
  } finally {
    const record = (await configs()).find((entry: any) => entry.id === initial.id)
    await page.request.patch(`${api}/config/alerts/${record.id}`, { headers, data: { revision: record.revision, data: initial.data } })
  }
})
