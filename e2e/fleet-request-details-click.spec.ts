import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

for (const width of [1440, 390]) test(`solicitação abre pela linha, nome e placa ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["requests.view", "vehicles.view"], profileId: "fleet-admin" }
  const records = ["approved", "waiting"].map((status, index) => ({
    id: `request-${index}`, kind: "requests", name: `Inspeção ${index + 1}`, vehicleId: "vehicle-request", status,
    revision: 1, createdAt: "2026-11-13T10:00:00Z", updatedAt: "2026-11-13T11:00:00Z",
    data: { timeline: [{ id: `event-${index}`, author: "Motorista", at: "2026-11-13T10:00:00Z", status, text: `Observação da solicitação ${index + 1}`, attachments: [] }] },
  }))
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: {
      me, vehicles: [{ id: "vehicle-request", plate: "ABC1D23", model: "Fiorino", typeId: "van", details: {}, telemetry: null, activeTrip: null }],
      types: [], configs: [], trips: [], records: url.searchParams.get("part") === "requests" ? records : [],
      integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] },
    } } })
  })
  await page.goto("/frotas/solicitacoes")
  for (const record of records) {
    const row = page.locator("tbody tr").filter({ hasText: record.name })
    const dialog = page.getByRole("dialog", { name: record.name, exact: true })
    const checkAndClose = async () => {
      await expect(dialog.getByText(record.data.timeline[0].text, { exact: true })).toBeVisible()
      await expect(page).toHaveURL(/\/frotas\/solicitacoes$/)
      await dialog.getByRole("button", { name: "Fechar", exact: true }).last().click()
      await expect(dialog).toHaveCount(0)
    }
    await expect(row).toHaveCSS("cursor", "pointer")
    for (const name of [record.name, "ABC1D23"]) {
      const button = row.getByRole("button", { name, exact: true })
      await expect(button).toHaveCSS("cursor", "pointer")
      await button.click()
      await checkAndClose()
    }
    for (const index of [0, 1, 2, 3, 4]) {
      await row.getByRole("cell").nth(index).click({ position: { x: 4, y: 4 } })
      await checkAndClose()
    }
    await row.getByRole("button", { name: record.name, exact: true }).focus()
    await page.keyboard.press("Enter")
    await checkAndClose()
    await row.getByRole("button", { name: "Ações", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole("menuitem", { name: "Ver detalhes", exact: true }).click()
    await checkAndClose()
  }
  expect(errors).toEqual([])
})
