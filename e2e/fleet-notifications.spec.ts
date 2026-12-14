import { test, expect, type Page } from "@playwright/test"
import { readFileSync } from "node:fs"
import path from "node:path"
import { installApiMock } from "./support/api-mock"
import { installAuthenticatedSession } from "./support/session"

test.use({ hasTouch: true, actionTimeout: 15000 })

async function login(page: Page) {
  const accounts = JSON.parse(readFileSync(path.resolve("../api-depclean/tmp/fleet-preview-access.json"), "utf8"))
  const account = accounts.find((entry: any) => entry.role === "admin")
  await page.goto("/login?portal=frotas")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
}

test("Frotas usa cards e ações do CRM, com leitura, exclusão e gesto no celular", async ({ page }) => {
  test.setTimeout(60000)
  await login(page)
  const records = [
    { id: "ui-own-new", title: "Revisão do veículo", read: false, deleted: false },
    { id: "ui-own-read", title: "Solicitação recebida", read: true, deleted: false },
  ]
  let release!: () => void
  let hold = true
  let failedUnread = false
  const loaded = new Promise<void>((resolve) => { release = resolve })
  await page.route("**/fleet/bootstrap**", async (route) => {
    if (new URL(route.request().url()).searchParams.get("part") !== "notifications") return route.continue()
    if (hold) await loaded
    const response = await route.fetch(), payload = await response.json()
    payload.data.records = records.filter((entry) => !entry.deleted).map((entry) => ({
      id: entry.id, name: entry.title, kind: "alert_events", vehicleId: "ui-vehicle", revision: 1,
      createdAt: "2026-11-13T10:00:00Z", updatedAt: "2026-11-13T10:00:00Z",
      data: { recipientId: payload.data.me.id, ruleId: "vehicle-alert-ui", message: "Mensagem da operação com os canais de entrega disponíveis.", channels: ["system", "whatsapp", "push"], readAt: entry.read ? "2026-11-13T10:00:00Z" : null },
    }))
    payload.data.records.push({ id: "private-other", kind: "alert_events", name: "Aviso privado", data: { recipientId: "other-user" }, createdAt: "2026-11-13T10:00:00Z" })
    await route.fulfill({ response, json: payload })
  })
  await page.route("**/fleet/notifications/**", async (route) => {
    const request = route.request(), pathname = new URL(request.url()).pathname
    if (pathname.endsWith("/unread") && !failedUnread) { failedUnread = true; await route.fulfill({ status: 500, json: { message: "Falha simulada ao atualizar." } }); return }
    if (pathname.endsWith("/read-all")) records.forEach((entry) => { entry.read = true })
    else {
      const entry = records.find((item) => pathname.includes(item.id))!
      if (request.method() === "DELETE") entry.deleted = true
      else entry.read = pathname.endsWith("/read")
    }
    await route.fulfill({ json: { success: true, data: null } })
  })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto("/frotas/notificacoes")
  await expect(page.locator('main [data-slot="skeleton"]').first()).toBeVisible()
  await expect(page.getByRole("link", { name: "Veículos", exact: true })).toBeVisible()
  hold = false; release()
  const card = (title: string) => page.locator('main [data-slot="card"]').filter({ has: page.getByRole("heading", { name: title, exact: true }) })
  const openActions = async (title: string) => {
    await expect(page.getByRole("menu")).toHaveCount(0)
    await card(title).getByRole("button", { name: "Ações da notificação" }).click()
  }
  await expect(card("Revisão do veículo")).toHaveClass(/border-l-primary/)
  await expect(page.getByText("Aviso privado", { exact: true })).toHaveCount(0)
  await expect(page.locator("main table")).toHaveCount(0)
  await openActions("Revisão do veículo")
  await page.getByRole("menuitem", { name: "Marcar como lida", exact: true }).click()
  await expect(card("Revisão do veículo")).not.toHaveClass(/border-l-primary/)
  for (let attempt = 0; attempt < 2; attempt++) {
    await openActions("Revisão do veículo")
    await page.getByRole("menuitem", { name: "Marcar como não lida", exact: true }).click()
    if (attempt === 0) { await expect(page.getByText("Falha simulada ao atualizar.", { exact: true })).toBeVisible(); await expect(card("Revisão do veículo")).not.toHaveClass(/border-l-primary/) }
  }
  await expect(card("Revisão do veículo")).toHaveClass(/border-l-primary/)
  await page.getByRole("button", { name: "Marcar todas como lidas", exact: true }).click()
  await expect(card("Revisão do veículo")).not.toHaveClass(/border-l-primary/)
  await expect(page.getByRole("button", { name: "Marcar todas como lidas", exact: true })).toHaveCount(0)
  await page.screenshot({ path: "test-results/fleet-notifications-crm-desktop.png", animations: "disabled" })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    await page.screenshot({ path: `test-results/fleet-notifications-crm-${width}.png`, animations: "disabled" })
  }
  await openActions("Revisão do veículo")
  await page.getByRole("menuitem", { name: "Marcar como não lida", exact: true }).click()
  await expect(card("Revisão do veículo")).toHaveClass(/border-l-primary/)
  const box = (await card("Revisão do veículo").boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const x = box.x + box.width - 30, y = box.y + box.height / 2
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
  for (let step = 1; step <= 14; step++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - step * 12, y }] })
    await page.waitForTimeout(20)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await cdp.detach()
  await expect(card("Revisão do veículo")).not.toHaveClass(/border-l-primary/)
  await expect(page).toHaveURL(/\/frotas\/notificacoes$/)
  for (const entry of records) {
    await openActions(entry.title)
    await page.getByRole("menuitem", { name: "Excluir", exact: true }).click()
    await expect(card(entry.title)).toHaveCount(0)
  }
  await expect(page.getByText("Você não tem notificações no momento.", { exact: true })).toBeVisible()
})

test("CRM mantém o mesmo componente de notificações e o menu de ações", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const entry = { id: "crm-notice", type: "informative", title: "Informativo CRM", message: "Mensagem do CRM.", channels: ["system", "whatsapp"], isRead: false, sentAt: "2026-11-13T10:00:00Z", createdAt: "2026-11-13T10:00:00Z" }
  await page.route("**/api/v1/notifications**", async (route) => {
    const pathname = new URL(route.request().url()).pathname
    if (pathname.endsWith("/notifications")) { await route.fulfill({ json: { success: true, data: [entry] } }); return }
    if (pathname.endsWith("/read")) { entry.isRead = true; await route.fulfill({ json: { success: true, data: entry } }); return }
    await route.fallback()
  })
  await page.goto("/notificacoes")
  const card = page.locator('main [data-slot="card"]').filter({ has: page.getByRole("heading", { name: entry.title, exact: true }) })
  await expect(card).toHaveClass(/border-l-primary/)
  await card.getByRole("button", { name: "Ações da notificação" }).click()
  await expect(page.getByRole("menuitem", { name: "Excluir", exact: true })).toBeVisible()
  await page.getByRole("menuitem", { name: "Marcar como lida", exact: true }).click()
  await expect(card).not.toHaveClass(/border-l-primary/)
  await page.setViewportSize({ width: 320, height: 844 })
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 320)
})
