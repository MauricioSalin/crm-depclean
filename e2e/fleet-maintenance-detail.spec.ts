import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

const name = "Inspeção configurável 1794806826172"
const definitions = [
  { id: "mileage", name: "Hodômetro da inspeção", type: "mileage" },
  { id: "quantity", name: "Quantidade aplicada", type: "number" },
  { id: "product", name: "Produto aplicado", type: "text" },
  { id: "expiry", name: "Validade da inspeção", type: "date" },
  { id: "empty", name: "Campo sem preenchimento", type: "text" },
]

async function setup(page: Page, complete = false) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["maintenance.view", "vehicles.view"], profileId: "fleet-admin" }
  const record = {
    id: "maintenance-detail", kind: "maintenance", vehicleId: "vehicle-detail", name,
    revision: 4, createdAt: "2026-11-16T10:00:00Z", updatedAt: "2026-11-16T10:00:00Z",
    data: {
      typeId: "inspection", typeName: name, executedAt: "2026-11-16", amount: complete ? 1250.5 : 0,
      notes: complete ? "Conferência finalizada.\nVeículo liberado para uso." : " ",
      invoiceUnavailableReason: "Motivo antigo que não deve reaparecer", odometer: 99999,
      internalFlag: "Campo interno", nextDate: complete ? "2027-05-16" : null,
      fieldDefinitions: definitions,
      values: { mileage: 100000, quantity: complete ? 0 : 2.5, product: "Produto de teste", expiry: "2026-11-01", empty: "", orphan: "Valor sem definição" },
      invoice: complete ? { id: "invoice", name: "nota-fiscal.pdf", url: "/api/v1/fleet/attachments/invoice", mimeType: "application/pdf" } : null,
      attachments: complete ? [{ id: "photo", name: "inspecao.jpg", url: "/api/v1/fleet/attachments/photo", mimeType: "image/jpeg" }] : [],
    },
  }
  await page.route("**/api/v1/fleet/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.includes("/attachments/")) return route.fulfill({ contentType: "application/octet-stream", body: "test attachment" })
    const part = url.searchParams.get("part")
    await route.fulfill({ json: { success: true, data: {
      me, vehicles: [{ id: "vehicle-detail", plate: "ABC1D23", model: "Volkswagen Saveiro", typeId: "car", details: {}, telemetry: null, activeTrip: null }],
      types: [], configs: [{ id: "inspection", kind: "maintenance_types", data: { fields: [{ id: "quantity", name: "Campo renomeado", type: "text" }] } }],
      trips: [], records: part === "maintenance" ? [record] : [],
      integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] },
    } } })
  })
  await page.goto("/frotas/manutencoes")
  await page.getByRole("button", { name, exact: true }).click()
  return errors
}

test("detalhe usa dados históricos formatados, oculta campos removidos e se adapta ao celular", async ({ page }) => {
  const errors = await setup(page)
  const dialog = page.getByRole("dialog", { name: "Detalhes da manutenção", exact: true })
  await expect(dialog.getByText("100.000 km", { exact: true })).toBeVisible()
  await expect(dialog.getByText("2,5", { exact: true })).toBeVisible()
  await expect(dialog.getByText("01/11/2026", { exact: true })).toBeVisible()
  await expect(dialog.getByText("R$ 0,00", { exact: true })).toBeVisible()
  await expect(dialog.getByText("ABC1D23", { exact: true })).toBeVisible()
  await expect(dialog.getByText(name, { exact: true })).toHaveCount(1)
  await expect(dialog).not.toContainText(/Motivo da ausência|Motivo antigo|Campo interno|Campo renomeado|Campo sem preenchimento|Valor sem definição|99999|Versão/)
  await expect(dialog.getByRole("heading", { name: "Observações", exact: true })).toHaveCount(0)
  await expect(dialog.getByRole("heading", { name: "Documentos e fotos", exact: true })).toHaveCount(0)
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    await expect(dialog.getByRole("button", { name: "Fechar", exact: true }).last()).toBeInViewport()
    const body = dialog.locator('[data-slot="form-dialog-body"]')
    expect(await body.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.screenshot({ path: `test-results/fleet-maintenance-detail-${width}.png`, animations: "disabled" })
  }
  await dialog.getByRole("button", { name: "Fechar", exact: true }).last().click()
  await expect(dialog).toHaveCount(0)
  expect(errors).toEqual([])
})

test("detalhe mantém valor zero, observações, previsão e acesso aos anexos preenchidos", async ({ page }) => {
  const errors = await setup(page, true)
  const dialog = page.getByRole("dialog", { name: "Detalhes da manutenção", exact: true })
  await expect(dialog.getByText("R$ 1.250,50", { exact: true })).toBeVisible()
  await expect(dialog.getByText("0", { exact: true })).toBeVisible()
  expect(await dialog.getByText("Conferência finalizada.", { exact: false }).innerText()).toBe("Conferência finalizada.\nVeículo liberado para uso.")
  await expect(dialog.getByRole("region", { name: "Próxima previsão", exact: true })).toContainText("16/05/2027")
  for (const name of ["nota-fiscal.pdf", "inspecao.jpg"]) {
    const link = dialog.getByRole("link", { name, exact: true })
    await expect(link).toHaveAttribute("href", /^blob:/)
    await expect(link).toHaveAttribute("target", "_blank")
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await expect(dialog.getByRole("button", { name: "Fechar", exact: true }).last()).toBeInViewport()
  await dialog.locator('[data-slot="form-dialog-body"]').evaluate((node) => { node.scrollTop = node.scrollHeight })
  await expect(dialog.getByRole("link", { name: "inspecao.jpg", exact: true })).toBeInViewport()
  await page.screenshot({ path: "test-results/fleet-maintenance-detail-attachments-320.png", animations: "disabled" })
  expect(errors).toEqual([])
})
