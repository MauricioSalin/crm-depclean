import { test, expect } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"
import type { FleetRecord } from "../lib/api/fleet"

test("checklist usa badges, linhas sem caixas e preserva seleção e itens ao salvar e editar", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["checklists.view", "checklists.create", "checklists.edit"], profileId: "fleet-admin" }
  const configs: FleetRecord[] = []
  await page.route("**/api/v1/fleet/**", async (route) => {
    const request = route.request(), url = new URL(request.url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (request.method() === "POST" || request.method() === "PATCH") {
      const body = request.postDataJSON()
      const record = { id: "checklist-ui", kind: "checklists", name: body.data.name, data: body.data, revision: (configs[0]?.revision ?? 0) + 1, vehicleId: "", driverId: "", status: "", createdAt: "2026-11-16T10:00:00Z", updatedAt: "2026-11-16T10:00:00Z" }
      configs.splice(0, configs.length, record)
      return route.fulfill({ json: { success: true, data: record } })
    }
    await route.fulfill({ json: { success: true, data: {
      me, configs, types: [{ id: "truck", name: "Caminhão" }, { id: "pickup", name: "Camioneta" }, { id: "car", name: "Carro" }],
      vehicles: [], records: [], trips: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] },
    } } })
  })
  await page.goto("/frotas/checklists")
  await page.getByRole("button", { name: "Novo cadastro", exact: true }).click()
  let dialog = page.getByRole("dialog", { name: "Novo checklist", exact: true })
  const car = dialog.getByRole("button", { name: "Carro", exact: true })
  await expect(car).toHaveAttribute("aria-pressed", "false")
  const all = dialog.getByRole("button", { name: "Todos", exact: true })
  await expect(dialog.getByText("Sem seleção, aplica-se a todos os tipos de veículo.", { exact: true })).toHaveCount(0)
  await all.click()
  await all.click()
  await expect(all).toHaveAttribute("aria-pressed", "true")
  const types = dialog.getByRole("group", { name: "Tipos de veículo", exact: true })
  await expect(types.locator("svg")).toHaveCount(0)
  for (const type of ["Caminhão", "Camioneta", "Carro"]) {
    const button = types.getByRole("button", { name: type, exact: true })
    await expect(button).toHaveAttribute("aria-pressed", "true")
    await button.click()
  }
  await expect(all).toHaveAttribute("aria-pressed", "false")
  await car.focus()
  await page.keyboard.press("Space")
  await expect(car).toHaveAttribute("aria-pressed", "true")
  await dialog.getByRole("button", { name: "Caminhão", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Caminhão", exact: true })).toHaveAttribute("aria-pressed", "true")
  await dialog.getByLabel("Nome", { exact: true }).fill("Inspeção de saída")
  await dialog.getByRole("textbox", { name: "Item 1", exact: true }).fill("Verificar equipamentos de segurança")
  await dialog.getByRole("button", { name: "Adicionar item", exact: true }).click()
  await dialog.getByRole("textbox", { name: "Item 2", exact: true }).fill("Conferir estado dos pneus")
  await dialog.getByRole("checkbox", { name: "Item 2 obrigatório", exact: true }).uncheck()
  await dialog.getByRole("button", { name: "Adicionar item", exact: true }).click()
  await dialog.getByRole("button", { name: "Remover item 3", exact: true }).click()
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 740 })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
    const rows = dialog.locator('[data-slot="checklist-item"]')
    await expect(rows).toHaveCount(2)
    for (const row of await rows.all()) {
      expect(await row.evaluate((node) => getComputedStyle(node).borderTopWidth)).toBe("0px")
      await expect(row.getByRole("textbox")).toBeInViewport()
    }
    await expect(dialog.getByRole("button", { name: "Salvar", exact: true })).toBeInViewport()
    await page.screenshot({ path: `test-results/fleet-checklist-editor-${width}.png`, animations: "disabled" })
  }
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(configs[0].data.typeIds).toEqual(["car", "truck"])
  expect(configs[0].data.items.map((item: { label: string; required: boolean }) => [item.label, item.required])).toEqual([
    ["Verificar equipamentos de segurança", true], ["Conferir estado dos pneus", false],
  ])
  const row = page.getByRole("row").filter({ hasText: "Inspeção de saída" })
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 740 })
    await expect(row).toHaveCSS("cursor", "pointer")
    await row.getByRole("cell").nth(1).click()
    const detail = page.getByRole("dialog", { name: "Inspeção de saída", exact: true })
    await expect(detail.getByText("Verificar equipamentos de segurança *", { exact: true })).toBeVisible()
    const edit = detail.getByRole("button", { name: "Editar checklist", exact: true })
    const close = detail.getByRole("button", { name: "Fechar", exact: true })
    await expect(edit).toBeInViewport()
    const editBox = (await edit.boundingBox())!
    const closeBox = (await close.boundingBox())!
    expect(editBox.x + editBox.width).toBeLessThanOrEqual(closeBox.x)
    await expect(edit).toHaveCSS("top", "16px")
    await expect(close).toHaveCSS("top", "16px")
    await page.screenshot({ path: `test-results/fleet-checklist-detail-${width}.png`, animations: "disabled" })
    await close.click()
    await expect(detail).toHaveCount(0)
  }
  await row.getByRole("button", { name: "Inspeção de saída", exact: true }).focus()
  await page.keyboard.press("Enter")
  await page.getByRole("dialog", { name: "Inspeção de saída", exact: true }).getByRole("button", { name: "Editar checklist", exact: true }).click()
  dialog = page.getByRole("dialog", { name: "Editar checklist", exact: true })
  await expect(dialog.getByRole("button", { name: "Carro", exact: true })).toHaveAttribute("aria-pressed", "true")
  await expect(dialog.getByRole("textbox", { name: "Item 2", exact: true })).toHaveValue("Conferir estado dos pneus")
  await expect(dialog.getByRole("checkbox", { name: "Item 2 obrigatório", exact: true })).not.toBeChecked()
  await dialog.getByRole("button", { name: "Carro", exact: true }).click()
  await dialog.getByRole("button", { name: "Caminhão", exact: true }).click()
  await dialog.getByRole("button", { name: "Remover item 1", exact: true }).click()
  await expect(dialog.getByRole("textbox", { name: "Item 1", exact: true })).toHaveValue("Conferir estado dos pneus")
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(configs[0].data.typeIds).toEqual([])
  expect(configs[0].data.items).toHaveLength(1)
  await row.getByRole("button", { name: "Inspeção de saída", exact: true }).click()
  await page.getByRole("button", { name: "Editar checklist", exact: true }).click()
  dialog = page.getByRole("dialog", { name: "Editar checklist", exact: true })
  await dialog.getByRole("button", { name: "Todos", exact: true }).click()
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  expect(configs[0].data.typeIds).toEqual(["truck", "pickup", "car"])
  await row.getByRole("button", { name: "Inspeção de saída", exact: true }).click()
  await page.getByRole("button", { name: "Editar checklist", exact: true }).click()
  await expect(dialog.getByRole("button", { name: "Todos", exact: true })).toHaveAttribute("aria-pressed", "true")
  for (const type of ["Caminhão", "Camioneta", "Carro"]) await expect(dialog.getByRole("button", { name: type, exact: true })).toHaveAttribute("aria-pressed", "true")
  expect(errors).toEqual([])
})

test("checklist abre pela linha sem oferecer edição para usuário sem permissão", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["checklists.view"], profileId: "fleet-viewer" }
  const record = { id: "checklist-readonly", kind: "checklists", name: "Inspeção de saída — Furgão", data: { name: "Inspeção de saída — Furgão", active: true, typeIds: [], items: [{ id: "tires", label: "Pneus em boas condições", required: true }] }, revision: 1, createdAt: "2026-11-17T10:00:00Z", updatedAt: "2026-11-17T10:00:00Z" }
  await page.route("**/api/v1/fleet/**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: { me, configs: [record], types: [], vehicles: [], records: [], trips: [], integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] } } } })
  })
  await page.goto("/frotas/checklists")
  await page.locator('[data-slot="select-trigger"]').click()
  await expect(page.getByRole("option", { name: "10", exact: true })).toHaveAttribute("data-state", "checked")
  await expect(page.getByRole("listbox").locator(".lucide-check")).toHaveCount(0)
  await page.keyboard.press("Escape")
  const row = page.getByRole("row").filter({ hasText: record.name })
  await row.getByRole("button", { name: "Ações", exact: true }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.getByRole("menuitem", { name: "Visualizar", exact: true }).click()
  const detail = page.getByRole("dialog", { name: record.name, exact: true })
  await expect(detail.getByText("Pneus em boas condições *", { exact: true })).toBeVisible()
  await expect(detail.getByRole("button", { name: "Editar checklist", exact: true })).toHaveCount(0)
  await detail.getByRole("button", { name: "Fechar", exact: true }).click()
  await row.getByRole("cell").nth(0).click({ position: { x: 4, y: 4 } })
  await expect(detail).toBeVisible()
})
