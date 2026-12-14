import { test, expect } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

const manifestFile = path.resolve("../output/fleet-maintenance-alert-examples.json")
test.skip(!existsSync(manifestFile), "Prepare the isolated preview alert examples first.")

test("exemplos persistidos aparecem no dashboard e na aba de alertas dos veículos", async ({ page }) => {
  test.setTimeout(90000)
  const account = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8")).find((entry: { role: string }) => entry.role === "admin")
  const response = await page.request.post("http://127.0.0.1:3433/api/v1/auth/login", { data: { identifier: account.email, password: account.password } })
  expect(response.ok()).toBe(true)
  const { data } = await response.json()
  await page.addInitScript((session) => {
    localStorage.setItem("depclean.accessToken", session.accessToken)
    localStorage.setItem("depclean.refreshToken", session.refreshToken)
    localStorage.setItem("depclean.user", JSON.stringify(session.user))
    localStorage.setItem("depclean.expiresAt", String(JSON.parse(atob(session.accessToken.split(".")[1])).exp * 1000))
  }, data)
  await page.setViewportSize({ width: 1440, height: 1000 })
  await page.goto("/frotas")
  const widget = page.getByTestId("fleet-upcoming-maintenance-widget")
  await expect(widget.getByTestId("fleet-maintenance-forecast")).toHaveCount(12)
  const cards = widget.getByTestId("fleet-maintenance-forecast")
  const expected = new Map<string, number>()
  for (const badge of ["Vencida", "Em breve", "Programada"]) expected.set(badge, await cards.getByText(badge, { exact: true }).count())
  expect([...expected.values()].reduce((total, n) => total + n, 0)).toBe(12)
  for (const [status, badge] of [["Vencidas", "Vencida"], ["Em breve", "Em breve"], ["Programadas", "Programada"]]) {
    await widget.getByRole("combobox", { name: "Situação das próximas manutenções", exact: true }).click()
    await page.getByRole("option", { name: status, exact: true }).click()
    await expect(cards).toHaveCount(expected.get(badge)!)
    await expect(cards.getByText(badge, { exact: true })).toHaveCount(expected.get(badge)!)
  }
  await widget.getByRole("combobox", { name: "Situação das próximas manutenções", exact: true }).click()
  await page.getByRole("option", { name: "Todas as situações", exact: true }).click()
  await page.getByTestId("fleet-dashboard-widgets").scrollIntoViewIfNeeded()
  await page.screenshot({ path: "test-results/fleet-alert-examples-dashboard-1440.png", animations: "disabled" })
  await page.setViewportSize({ width: 390, height: 1000 })
  await widget.scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: "test-results/fleet-alert-examples-dashboard-390.png", animations: "disabled" })
  for (const plate of ["BCX3B87", "JAN9G86", "JAN9J86", "JBK8J46"]) {
    await page.setViewportSize({ width: 1440, height: 1000 })
    await page.goto(`/frotas/veiculos/vehicle-${plate}`)
    await page.getByRole("tab", { name: "Alertas", exact: true }).click()
    await expect(page.getByRole("button", { name: "Editar alerta Exemplo · Próxima troca de óleo", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Editar alerta Exemplo · Conferência dos pneus", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: "Editar alerta Exemplo · Revisão preventiva", exact: true })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Alertas de manutenção", exact: true })).toHaveCount(0)
    await expect(page.getByText(/Defina os limites que devem gerar avisos/)).toHaveCount(0)
    if (plate === "BCX3B87") {
      await expect(page.getByRole("button", { name: "Editar alerta Exemplo · Acompanhamento da bateria", exact: true })).toBeVisible()
      await expect(page.getByRole("switch", { name: "Ativar alerta Exemplo · Acompanhamento da bateria", exact: true })).not.toBeChecked()
      await expect(page.getByRole("tabpanel").getByText(/Data de execução|destinatário\(s\)/)).toHaveCount(0)
      await page.getByRole("tabpanel").scrollIntoViewIfNeeded()
      await page.screenshot({ path: "test-results/fleet-alert-examples-vehicle-1440.png", animations: "disabled" })
      await page.setViewportSize({ width: 390, height: 1000 })
      await page.getByRole("tabpanel").scrollIntoViewIfNeeded()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
      await page.screenshot({ path: "test-results/fleet-alert-examples-vehicle-390.png", animations: "disabled" })
    }
  }
})
