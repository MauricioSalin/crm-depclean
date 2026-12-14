import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: "ignoreErrors" }) })

test("tipo de manutenção usa campos organizados, estado no final e salva edição sem alterar os vínculos", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions: ["maintenance_types.view", "maintenance_types.create", "maintenance_types.edit"] }
  let record = { id: "oil", name: "Troca de óleo", kind: "maintenance_types", revision: 7, data: { name: "Troca de óleo", active: true, recurrence: { km: 10000, count: 6, unit: "months" }, fields: [
    { id: "oil-spec", name: "Especificação do óleo", type: "text", required: true },
    { id: "odometer", name: "Quilometragem", type: "mileage", required: false },
  ] } }
  const writes: Array<{ method: string; body: typeof record & { data: typeof record.data } }> = []
  await page.route("**/api/v1/fleet/**", async (route) => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { data: me } })
    if (url.pathname.endsWith("/config/maintenance_types/oil")) {
      const body = request.postDataJSON()
      writes.push({ method: request.method(), body })
      record = { ...record, data: body.data, revision: record.revision + 1 }
      return route.fulfill({ json: { success: true, data: null } })
    }
    return route.fulfill({ json: { data: { me, vehicles: [], types: [], trips: [], records: [], configs: [record], integration: { configured: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas/configuracoes?tab=maintenance_types")
  await page.getByRole("row").filter({ hasText: "Troca de óleo" }).getByRole("button", { name: "Ações", exact: true }).click()
  await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
  const dialog = page.getByRole("dialog", { name: "Editar tipo de manutenção", exact: true })
  await expect(dialog.locator('[data-slot="maintenance-type-field"]')).toHaveCount(2)
  await expect(dialog.getByText(/Defina os dados solicitados|Dado 1|Dado 2/)).toHaveCount(0)
  await expect(dialog.locator('[data-slot="form-dialog-body"] > div > :last-child')).toContainText("Ativo")
  await expect(dialog.getByRole("switch", { name: "Ativo", exact: true })).toBeChecked()
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    await page.setViewportSize(viewport)
    expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
    await expect(dialog.getByRole("button", { name: "Cancelar", exact: true })).toBeInViewport()
    await dialog.getByLabel("Nome", { exact: true }).scrollIntoViewIfNeeded()
    await page.screenshot({ path: `test-results/fleet-maintenance-type-dialog-${viewport.width}.png`, animations: "disabled" })
  }
  await dialog.getByRole("button", { name: "Adicionar campo", exact: true }).click()
  await expect(dialog.locator('[data-slot="maintenance-type-field"]')).toHaveCount(3)
  await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled()
  await dialog.getByRole("group", { name: "Campo 3", exact: true }).getByLabel("Nome do campo", { exact: true }).fill("Campo temporário")
  await dialog.getByRole("button", { name: "Remover campo 3", exact: true }).click()
  await dialog.getByRole("group", { name: "Campo 1", exact: true }).getByLabel("Nome do campo", { exact: true }).fill("Óleo utilizado")
  await dialog.getByRole("checkbox", { name: "Campo 2 obrigatório", exact: true }).check()
  await dialog.getByRole("switch", { name: "Ativo", exact: true }).click()
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(writes).toHaveLength(1)
  expect(writes[0].method).toBe("PATCH")
  expect(writes[0].body.revision).toBe(7)
  expect(writes[0].body.data).toEqual({ name: "Troca de óleo", active: false, recurrence: { km: 10000, count: 6, unit: "months" }, fields: [
    { id: "oil-spec", name: "Óleo utilizado", type: "text", required: true },
    { id: "odometer", name: "Quilometragem", type: "mileage", required: true },
  ] })
  await page.getByRole("button", { name: "Novo tipo de manutenção", exact: true }).click()
  const create = page.getByRole("dialog", { name: "Novo tipo de manutenção", exact: true })
  await expect(create.getByText("Nenhum campo adicionado.", { exact: true })).toBeVisible()
  await expect(create.getByRole("button", { name: "Salvar", exact: true })).toBeDisabled()
  await create.getByRole("button", { name: "Cancelar", exact: true }).click()
  expect(writes).toHaveLength(1)
})
