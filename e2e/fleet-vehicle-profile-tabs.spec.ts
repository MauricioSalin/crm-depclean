import { test, expect } from "@playwright/test"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { installAuthenticatedSession } from "./support/session"
import { installApiMock } from "./support/api-mock"

const accessFile = path.resolve("../api-depclean/tmp/fleet-preview-access.json")
test.skip(!existsSync(accessFile), "Start the isolated fleet preview.")

test("vehicle profile tabs match the CRM and open performed appointments in the CRM", async ({ page, browser }) => {
  test.setTimeout(90000)
  const account = JSON.parse(readFileSync(accessFile, "utf8")).find((entry: any) => entry.role === "admin")
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?telemetry=false", { headers: { Authorization: `Bearer ${token}` } })
  const vehicle = (await response.json()).data.vehicles[0]
  await page.route(`**/fleet/vehicles/${vehicle.id}/appointments`, route => route.fulfill({ json: {
    success: true,
    data: [
      { id: "schedule-e2e", clientName: "Cliente do CRM", date: "2026-11-16T12:00:00Z", time: "09:00", status: "completed" },
      { id: "schedule-partial", clientName: "Cliente parcial", date: "2026-11-15T12:00:00Z", time: "10:00", status: "partially_completed" },
    ],
  } }))
  await page.goto(`/frotas/veiculos/${vehicle.id}`)
  const tabs = page.getByRole("tablist")
  await expect(tabs.getByRole("tab")).toHaveCount(5)
  await expect(page.getByRole("tab", { name: "Revisões", exact: true })).toHaveCount(0)
  const context = await browser.newContext()
  const crm = await context.newPage()
  try {
    await installAuthenticatedSession(crm)
    await installApiMock(crm)
    await crm.goto("/clientes/client-e2e")
    const reference = crm.getByRole("tab", { name: "Dados", exact: true })
    await expect(reference).toBeVisible()
    for (const width of [1440, 1024, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await crm.setViewportSize({ width, height: 900 })
      const geometry = (node: HTMLElement) => {
        const css = getComputedStyle(node)
        return { height: css.height, fontSize: css.fontSize, borderRadius: css.borderRadius, padding: css.padding, background: css.backgroundColor, color: css.color }
      }
      expect(await tabs.getByRole("tab", { name: "Histórico", exact: true }).evaluate(geometry)).toEqual(await reference.evaluate(geometry))
      expect(await tabs.getByRole("tab").first().evaluate(node => node.getBoundingClientRect().height)).toBe(40)
      if (width >= 1024) {
        const bounds = await tabs.evaluate(node => ({ width: node.getBoundingClientRect().width, container: node.parentElement!.clientWidth, tabs: Array.from(node.querySelectorAll('[role="tab"]')).map(tab => tab.getBoundingClientRect().width) }))
        expect(Math.abs(bounds.width - bounds.container)).toBeLessThanOrEqual(1)
        expect(Math.max(...bounds.tabs) - Math.min(...bounds.tabs)).toBeLessThanOrEqual(1)
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.getByRole("tab", { name: "Agendamentos", exact: true }).click()
    await expect(page.getByText("Cliente do CRM", { exact: true })).toBeVisible()
    await expect(page.getByText("Realizado", { exact: true })).toBeVisible()
    await expect(page.getByText("Realizado parcialmente", { exact: true })).toBeVisible()
    const link = page.getByRole("link", { name: "Ver agendamento", exact: true }).first()
    await expect(link).toHaveAttribute("href", "/agendamentos/schedule-e2e")
    await expect(link).toHaveAttribute("target", "_blank")
    await crm.goto((await link.getAttribute("href"))!)
    await expect(crm).toHaveURL(/\/agendamentos\/schedule-e2e$/)
    await expect(crm.getByText("Condomínio E2E", { exact: true }).first()).toBeVisible()
    await page.getByRole("tab", { name: "Histórico", exact: true }).click()
    await tabs.scrollIntoViewIfNeeded()
    await page.screenshot({ path: "test-results/fleet-vehicle-profile-tabs.png", animations: "disabled" })
  } finally { await context.close() }
})
