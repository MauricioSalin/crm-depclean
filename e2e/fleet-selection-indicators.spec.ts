import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test("Frotas destaca destinatários sem check e CRM preserva seus indicadores", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["alerts.view", "alerts.edit"], profileId: "fleet-admin" }
  const record = { id: "request_new", kind: "alerts", name: "Nova solicitação", revision: 1, data: { name: "Nova solicitação", description: "Avisar responsáveis", enabled: true, channels: ["system"], recipientIds: ["ana"] } }
  await page.route("**/api/v1/fleet/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.endsWith("/recipients")) return route.fulfill({ json: { data: [{ id: "ana", name: "Ana" }, { id: "bruno", name: "Bruno" }] } })
    await route.fulfill({ json: { success: true, data: { me, configs: [record], types: [], vehicles: [], records: [], trips: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas/configuracoes?tab=alerts")
  await page.getByRole("button", { name: "Editar notificação Nova solicitação", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Editar Notificação Padrão", exact: true })
  await dialog.getByRole("combobox", { name: "Destinatários da notificação", exact: true }).click()
  const ana = page.getByRole("option", { name: "Ana", exact: true })
  const bruno = page.getByRole("option", { name: "Bruno", exact: true })
  await expect(ana).toHaveAttribute("data-current", "true")
  await expect(bruno).toHaveAttribute("data-current", "false")
  await expect(page.getByRole("listbox").locator(".lucide-check")).toHaveCount(0)
  await bruno.click()
  await expect(bruno).toHaveAttribute("data-current", "true")
  await ana.click()
  await expect(ana).toHaveAttribute("data-current", "false")
  await page.keyboard.press("Escape")
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()

  await page.goto("/clientes")
  await page.getByRole("combobox", { name: "Itens por página", exact: true }).click()
  await expect(page.getByRole("option", { name: "10", exact: true }).locator(".lucide-check")).toBeVisible()
})
