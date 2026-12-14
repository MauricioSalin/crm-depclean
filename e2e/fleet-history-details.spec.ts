import { test, expect } from "@playwright/test"
import { E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

for (const width of [1440, 390, 320]) test(`histórico abre o uso pela linha e placa sem interferir nas ações ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  await page.addInitScript(user => {
    // Initialize authentication only in the application frame.
    if (window.top !== window.self) return
    const encode = (value: unknown) => window.btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
    const token = `${encode({ alg: "none", typ: "JWT" })}.${encode({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 86400 })}.e2e`
    localStorage.setItem("depclean.accessToken", token)
    localStorage.setItem("depclean.refreshToken", "e2e-refresh-token")
    localStorage.setItem("depclean.user", JSON.stringify(user))
    localStorage.setItem("depclean.expiresAt", String(Date.now() + 86400000))
  }, E2E_USER)
  await installApiMock(page)
  const errors: string[] = []
  page.on("pageerror", error => errors.push(error.message))
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["trips.view", "vehicles.view"], profileId: "fleet-admin" }
  const trips = ["completed", "active"].map((status, index) => ({
    id: `trip-${status}`, vehicleId: "vehicle-history", driverId: `driver-${index}`, driverName: `Motorista ${index + 1}`,
    status, startedAt: "2026-11-16T10:00:00Z", endedAt: status === "completed" ? "2026-11-16T11:00:00Z" : null,
    startOdometer: 1000, endOdometer: status === "completed" ? 1012 : null, revision: 1, incidents: [],
    simulated: true,
    checklist: { items: [
      { id: "tires", label: "Conferir pneus", required: true },
      { id: "equipment", label: "Conferir equipamentos", required: true },
      { id: "lights", label: "Conferir faróis", required: false },
      { id: "fuel", label: "Conferir combustível", required: false },
    ], answers: { tires: true, equipment: true, lights: false } }, acceptance: { html: "", acceptedAt: "2026-11-16T10:00:00Z" },
  }))
  await page.route("**/api/v1/fleet/**", async route => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.endsWith("/route")) return route.fulfill({ json: { success: true, data: { source: "simulated", points: [
      { latitude: -29.687, longitude: -51.132, at: "2026-11-16T10:00:00Z" },
      { latitude: -29.687, longitude: -51.144, at: "2026-11-16T10:10:00Z" },
      { latitude: -29.704, longitude: -51.144, at: "2026-11-16T10:20:00Z" },
      { latitude: -29.717, longitude: -51.148, at: "2026-11-16T10:30:00Z" },
      { latitude: -29.720, longitude: -51.148, at: "2026-11-16T10:40:00Z" },
      { latitude: -29.720, longitude: -51.132, at: "2026-11-16T10:50:00Z" },
      { latitude: -29.687, longitude: -51.132, at: "2026-11-16T11:00:00Z" },
    ] } } })
    await route.fulfill({ json: { success: true, data: {
      me, vehicles: [{ id: "vehicle-history", plate: "ABC1D23", model: "Fiorino Endurance", typeId: "van", details: {}, telemetry: null, activeTrip: null }],
      types: [], configs: [], records: [], trips,
      integration: { configured: false, mode: "read_only", commandsEnabled: false, error: "", units: [] },
    } } })
  })
  await page.goto("/frotas/historico")
  const dialog = page.getByRole("dialog", { name: "Registro de uso · ABC1D23", exact: true })
  const close = async () => {
    await dialog.getByRole("button", { name: "Fechar", exact: true }).last().click()
    await expect(dialog).toHaveCount(0)
  }
  for (const trip of trips) {
    const row = page.locator("tbody tr").filter({ hasText: trip.driverName })
    await expect(row).toHaveCSS("cursor", "pointer")
    const plate = row.getByRole("button", { name: "ABC1D23", exact: true })
    await expect(plate).toHaveCSS("cursor", "pointer")
    await plate.click()
    await expect(dialog.getByText(trip.driverName, { exact: true })).toBeVisible()
    await expect(page).toHaveURL(/\/frotas\/historico$/)
    const header = dialog.locator('[data-slot="dialog-header"]')
    await expect(header.getByText("Simulação", { exact: true })).toBeVisible()
    await expect(header.getByText(trip.status === "active" ? "Em uso" : "Concluída", { exact: true })).toBeVisible()
    await dialog.evaluate(async node => {
      await Promise.all(node.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => {})))
    })
    const titleBounds = (await header.getByRole("heading").boundingBox())!
    const statusBounds = (await header.getByText(trip.status === "active" ? "Em uso" : "Concluída", { exact: true }).boundingBox())!
    const badgeBounds = (await header.getByText("Simulação", { exact: true }).boundingBox())!
    if (width >= 640) {
      expect(statusBounds.x - (titleBounds.x + titleBounds.width)).toBeGreaterThanOrEqual(0)
      expect(statusBounds.x - (titleBounds.x + titleBounds.width)).toBeLessThanOrEqual(10)
      expect(Math.abs(statusBounds.y + statusBounds.height / 2 - (titleBounds.y + titleBounds.height / 2))).toBeLessThanOrEqual(2)
    } else {
      expect(statusBounds.x).toBeCloseTo(titleBounds.x, 0)
      expect(statusBounds.y).toBeGreaterThanOrEqual(titleBounds.y + titleBounds.height)
    }
    expect(badgeBounds.x - (statusBounds.x + statusBounds.width)).toBeGreaterThanOrEqual(0)
    expect(badgeBounds.x - (statusBounds.x + statusBounds.width)).toBeLessThanOrEqual(8)
    await expect(dialog.locator("dd").first()).toHaveCSS("font-size", "14px")
    await expect(dialog.locator("dd").first()).toHaveCSS("font-weight", "400")
    await expect(dialog.getByText(/Termo aceito|Saída e retorno correspondem/)).toHaveCount(0)
    await expect(dialog.locator("iframe")).toHaveCount(0)
    const checklist = dialog.getByRole("button", { name: /Checklist realizado/ })
    await expect(checklist).toHaveAttribute("aria-expanded", "false")
    await expect(checklist).toContainText("2 aprovados")
    await expect(checklist).toContainText("1 recusado")
    const checklistLabel = (await checklist.getByText("Checklist realizado", { exact: true }).boundingBox())!
    const approvedBadge = (await checklist.getByText("2 aprovados", { exact: true }).boundingBox())!
    expect(approvedBadge.x).toBeGreaterThan(checklistLabel.x + checklistLabel.width)
    await expect(dialog.getByText("Conferir pneus", { exact: true })).toBeHidden()
    await checklist.click()
    await expect(checklist).toHaveAttribute("aria-expanded", "true")
    await expect(dialog.getByText("Conferir pneus", { exact: true })).toBeVisible()
    await expect(dialog.getByText("Recusado", { exact: true })).toHaveCount(1)
    await expect(dialog.getByText("Sem resposta", { exact: true })).toHaveCount(1)
    await checklist.click()
    if (trip.status === "completed") {
      const map = dialog.getByRole("region", { name: "Mapa do percurso entre check-in e checkout", exact: true })
      await map.scrollIntoViewIfNeeded()
      const icon = map.locator('[data-fleet-marker="trip-completed-return"] img')
      await expect(icon).toBeVisible({ timeout: 30000 })
      await expect(icon).toHaveAttribute("src", "/frotas/official-v2/map/fiat-fiorino-endurance.png")
      await expect(map.getByText("Retorno", { exact: true })).toBeVisible()
      await page.screenshot({ path: `test-results/fleet-use-detail-${width}.png`, animations: "disabled" })
    }
    expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true)
    await close()
    for (const index of [0, 1, 2, 3, 4, 5]) {
      await row.getByRole("cell").nth(index).click({ position: { x: 4, y: 4 } })
      await expect(dialog.getByText(trip.driverName, { exact: true })).toBeVisible()
      await close()
    }
    await plate.focus()
    await page.keyboard.press("Enter")
    await expect(dialog.getByText(trip.driverName, { exact: true })).toBeVisible()
    await close()
    await row.getByRole("button", { name: "Ações", exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await page.getByRole("menuitem", { name: "Ver detalhes", exact: true }).click()
    await expect(dialog.getByText(trip.driverName, { exact: true })).toBeVisible()
    await close()
  }
  expect(errors).toEqual([])
})
