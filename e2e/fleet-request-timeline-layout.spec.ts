import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

const stages = ["waiting", "approved", "in_progress", "completed"]
const labels = ["Aguardando", "Aprovada", "Em andamento", "Concluída"]
const openingNotes = "Inspeção solicitada pelo motorista.\n\nVerificar o freio traseiro."

async function setup(page: Page, canEdit = true) {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["requests.view", "vehicles.view", ...(canEdit ? ["requests.edit"] : [])], profileId: "fleet-admin" }
  const records = [...stages, "rejected"].map(status => ({
    id: `request-${status}`, kind: "requests", name: `Inspeção de teste local · ${status}`, vehicleId: "vehicle-request", status,
    revision: 1, createdAt: "2026-11-13T04:00:00Z", updatedAt: "2026-11-13T04:32:00Z",
    data: { timeline: [
      { id: "opened", author: "Motorista Frotas", at: "2026-11-13T04:00:00Z", status: "waiting", text: openingNotes, attachments: [] },
      ...(status === "waiting" ? [] : [{ id: "updated", author: "Administrador Frotas", at: "2026-11-13T04:32:00Z", status, text: "Atualização registrada.", attachments: [] }]),
    ] },
  }))
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    await route.fulfill({ json: { success: true, data: {
      me, vehicles: [{ id: "vehicle-request", plate: "BCX3B87", model: "K2500", typeId: "pickup", details: {}, telemetry: null, activeTrip: null }],
      types: [], configs: [], trips: [], records: url.searchParams.get("part") === "requests" ? records : [],
      integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] },
    } } })
  })
  await page.goto("/frotas/solicitacoes")
  return records
}

for (const width of [1440, 390, 320]) test(`timeline integra etapas futuras e mantém atualização no rodapé ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 })
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  const records = await setup(page)
  for (const record of records) {
    await page.getByRole("button", { name: record.name, exact: true }).click()
    const dialog = page.getByRole("dialog", { name: record.name, exact: true })
    const header = dialog.locator('[data-slot="dialog-header"]')
    const badge = header.locator('[data-slot="badge"]')
    const titleBounds = (await header.getByRole("heading").boundingBox())!
    const badgeBounds = (await badge.boundingBox())!
    expect(badgeBounds.x).toBeGreaterThan(titleBounds.x + titleBounds.width)
    await expect(dialog.locator("aside")).toHaveCount(0)
    await expect(dialog.getByText("Acompanhar solicitação", { exact: true })).toHaveCount(0)
    const body = dialog.locator('[data-slot="form-dialog-body"]')
    await expect(body.getByText(/Atualizada em/)).toHaveCount(0)
    await expect(body.locator(".border-t")).toHaveCount(0)
    const timeline = dialog.getByRole("list", { name: "Timeline da solicitação", exact: true })
    expect(await timeline.getByText(openingNotes).innerText()).toBe(openingNotes)
    const current = stages.indexOf(record.status)
    const future = current < 0 ? [] : labels.slice(current + 1)
    await expect(timeline.locator('[aria-label$=" · Etapa futura"]')).toHaveCount(future.length)
    for (const label of future) {
      const stage = timeline.getByRole("listitem", { name: `${label} · Etapa futura`, exact: true })
      await expect(stage).toBeVisible()
      await expect(stage.locator('[data-slot="badge"]')).toHaveClass(/bg-zinc-100/)
      await expect(stage.getByText(/Motorista|Administrador|13\/11\/2026/)).toHaveCount(0)
    }
    const footer = dialog.locator('[data-slot="dialog-footer"]')
    const updated = footer.getByText("Atualizada em 13/11/2026, 01:32", { exact: true })
    await expect(updated).toBeInViewport()
    const actions = footer.getByRole("button", { name: "Continuar", exact: true })
    await expect(actions).toBeInViewport()
    const metadataBounds = (await updated.boundingBox())!
    const buttonBounds = (await actions.boundingBox())!
    expect(metadataBounds.x).toBeLessThan(buttonBounds.x)
    expect(await body.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    if (record.status === "approved") {
      await page.screenshot({ path: `test-results/fleet-request-timeline-${width}.png`, animations: "disabled" })
      await actions.click()
      await expect(footer.getByRole("button", { name: "Registrar atualização", exact: true })).toBeVisible()
      await expect(updated).toBeVisible()
      await footer.getByRole("button", { name: "Voltar", exact: true }).click()
      await expect(timeline).toBeVisible()
    }
    await footer.getByRole("button", { name: "Cancelar", exact: true }).click()
    await expect(dialog).toHaveCount(0)
  }
  expect(errors).toEqual([])
})

test("solicitação somente leitura mantém atualização no rodapé", async ({ page }) => {
  const records = await setup(page, false)
  await page.getByRole("button", { name: records[1].name, exact: true }).click()
  const dialog = page.getByRole("dialog", { name: records[1].name, exact: true })
  await expect(dialog.locator('[data-slot="dialog-footer"]')).toContainText("Atualizada em 13/11/2026, 01:32")
  await expect(dialog.getByRole("button", { name: "Continuar", exact: true })).toHaveCount(0)
  await expect(dialog.getByRole("listitem", { name: "Em andamento · Etapa futura", exact: true })).toBeVisible()
})
