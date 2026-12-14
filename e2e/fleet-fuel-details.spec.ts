import { expect, test } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"

for (const width of [1440, 390, 320]) {
  test(`detalhes do abastecimento ocultam metadados e usam anexos do CRM em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await installAuthenticatedSession(page)
    await installApiMock(page)
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", permissions: ["fuels.view", "vehicles.view"], profileId: "fleet-admin" }
    const invoice = { id: "invoice", name: "nota-fiscal-abastecimento-veiculo-ABC1D23-2026-11-10.pdf", url: "/api/v1/fleet/attachments/invoice", mimeType: "application/pdf" }
    const photo = { id: "photo", name: "comprovante-abastecimento-veiculo-ABC1D23-2026-11-10.png", url: "/api/v1/fleet/attachments/photo", mimeType: "image/png" }
    const record = { id: "fuel", kind: "fuels", name: "Abastecimento", vehicleId: "vehicle", createdAt: "2026-11-10T14:35:00Z", updatedAt: "2026-11-10T14:35:00Z", revision: 1, data: {
      amount: 351.92, locationName: "Posto de teste BR-116", odometer: 209782.8, odometerObservedAt: "2026-11-10T14:35:00Z", registeredAt: "2026-11-10T14:35:00Z", simulated: true, previewSeedKey: "fleet-history-preview", invoice, attachments: [photo], position: { latitude: -29.7, longitude: -51.132 },
    } }
    let releaseFiles!: () => void
    const ready = new Promise<void>((resolve) => { releaseFiles = resolve })
    await page.route("**/api/v1/fleet/**", async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path.endsWith("/session")) return route.fulfill({ json: { data: me } })
      if (path.includes("/attachments/")) {
        await ready
        return path.endsWith("/photo")
          ? route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=", "base64") })
          : route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4\n%%EOF" })
      }
      const records = new URL(route.request().url()).searchParams.get("part") === "fuels" ? [record] : []
      return route.fulfill({ json: { data: { me, vehicles: [{ id: "vehicle", plate: "ABC1D23", model: "Fiorino", typeId: "van", details: {}, activeTrip: null, telemetry: null }], types: [], configs: [], trips: [], records, integration: { configured: false, units: [], error: "" } } } })
    })
    try {
      await page.goto("/frotas/abastecimentos")
      await page.getByRole("button", { name: "Abastecimento", exact: true }).click()
      const dialog = page.getByRole("dialog", { name: "Abastecimento", exact: true })
      await expect(dialog.getByText("R$ 351,92", { exact: true })).toBeVisible()
      await expect(dialog.getByText("simulated", { exact: true })).toHaveCount(0)
      await expect(dialog.getByText("previewSeedKey", { exact: true })).toHaveCount(0)
      await expect(dialog.getByText("fleet-history-preview", { exact: true })).toHaveCount(0)
      await expect(dialog.getByText(/Coordenadas registradas|Atualizado em|Versão/)).toHaveCount(0)
      await expect(dialog.getByText("Leitura da quilometragem", { exact: true })).toBeVisible()
      const rows = dialog.locator('[data-slot="saved-attachment-row"]')
      await expect(rows).toHaveCount(2)
      for (const row of await rows.all()) {
        await expect(row).toHaveAttribute("aria-busy", "true")
        await expect(row.getByRole("button", { name: /Visualizar/ })).toBeDisabled()
      }
      releaseFiles()
      for (const file of [photo, invoice]) {
        const row = rows.filter({ hasText: file.name })
        await expect(row).toHaveAttribute("aria-busy", "false")
        await expect(row.getByText("Salvo no abastecimento", { exact: true })).toBeVisible()
        await expect(row.getByRole("link", { name: `Visualizar ${file.name}`, exact: true })).toHaveAttribute("href", /^blob:/)
        await expect(row.getByRole("link")).toHaveAttribute("target", "_blank")
      }
      expect(await dialog.locator('[data-slot="form-dialog-body"]').evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
      await page.screenshot({ path: `test-results/fleet-fuel-details-crm-attachments-${width}.png`, animations: "disabled" })
      expect(errors).toEqual([])
    } finally {
      releaseFiles()
      await page.unrouteAll({ behavior: "ignoreErrors" })
    }
  })
}
