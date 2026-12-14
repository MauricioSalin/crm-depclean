import { test, expect, type Page } from "@playwright/test"
import { installAuthenticatedSession, E2E_USER } from "./support/session"
import { installApiMock } from "./support/api-mock"
import { vehicleVisualUrl } from "../lib/fleet-vehicle-visuals"

const kinds = ["van", "pickup", "truck", "car"]
const modelAssets: Record<string, string> = { van: "fiat-fiorino-endurance.webp", pickup: "kia-uk2500-hd-sc.webp", truck: "ford-cargo-2431-l.webp", car: "volkswagen-polo-track-ma.webp" }
const categoryAssets: Record<string, string> = { ...modelAssets, truck: "volkswagen-24280-crm-6x2.webp" }
test("pacote oficial associa cada modelo às duas vistas e mantém alternativas por tipo", () => {
  const models = [
    ["Ford Cargo 2431 L", "ford-cargo-2431-l"],
    ["Fiorino HD WK E", "fiat-fiorino-hd-wk-e"],
    ["Fiat Fiorino Endurance", "fiat-fiorino-endurance"],
    ["Fiat Mobi Like", "fiat-mobi-like"],
    ["Chevrolet Onix 1.0 MT HB", "chevrolet-onix-10mt-hb"],
    ["Volvo VM 290", "volvo-vm-290"],
    ["Volvo VM 290 6x2 R", "volvo-vm-290-6x2-r"],
    ["Volkswagen 24.280 CRM 6x2", "volkswagen-24280-crm-6x2"],
    ["Kia UK2500 HD SC", "kia-uk2500-hd-sc"],
    ["Volkswagen Polo Track MA", "volkswagen-polo-track-ma"],
  ]
  for (const [model, asset] of models) {
    expect(vehicleVisualUrl({ model }, "", "3d")).toBe(`/frotas/official-v2/vehicles/${asset}.webp`)
    expect(vehicleVisualUrl({ model }, "", "top")).toBe(`/frotas/official-v2/map/${asset}.png`)
    expect(vehicleVisualUrl({ model }, "", "profile")).toBe(`/frotas/official-v2/profiles/perfil-depclean-${asset}.webp`)
  }
  for (const [type, asset] of [["Furgão", "fiat-fiorino-endurance"], ["Camioneta", "kia-uk2500-hd-sc"], ["Caminhão", "volkswagen-24280-crm-6x2"], ["Carro", "volkswagen-polo-track-ma"]]) {
    expect(vehicleVisualUrl(undefined, type, "top")).toBe(`/frotas/official-v2/map/${asset}.png`)
  }
  expect(vehicleVisualUrl({ model: "Desconhecido" }, "")).toBeUndefined()
})
const types = ["Furgão", "Camioneta", "Caminhão", "Carro"].map((name, index) => ({ id: kinds[index], name }))
const vehicles = ["Fiorino Endurance", "UK2500 HD SC", "Cargo 2431 L", "Polo Track MA"].map((model, index) => ({
  id: kinds[index], plate: `ABC${index}D23`, typeId: kinds[index], model, color: "Branco", year: 2024, details: {}, detailsRevision: 0, activeTrip: null,
  telemetry: { latitude: -29.9 - index * 0.02, longitude: -51.1, heading: index * 90 as number | null, speed: 0, fresh: true, odometer: 1000, observedAt: "2026-11-16T12:00:00Z" },
}))
async function setup(page: Page, extraPermissions: string[] = []) {
  const inventory = structuredClone(vehicles)
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const me = { id: E2E_USER.id, name: E2E_USER.name, dashboard: "admin", profileId: "fleet-admin", permissions: ["vehicles.view", "vehicles.edit", "tracking.view", "requests.view", "checklists.view", ...extraPermissions] }
  await page.route("**/api/v1/fleet/**", async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith("/session")) return route.fulfill({ json: { success: true, data: me } })
    if (url.pathname.endsWith("/appointments")) return route.fulfill({ json: { success: true, data: [] } })
    if (url.pathname.endsWith("/drivers")) return route.fulfill({ json: { success: true, data: [] } })
    await route.fulfill({ json: { success: true, data: { me, types, vehicles: inventory, configs: [{ id: "checklist", kind: "checklists", name: "Inspeção de saída", data: { items: [], typeIds: [] }, updatedAt: "2026-11-16" }], trips: [], records: [{ id: "request", kind: "requests", vehicleId: "van", name: "Revisar freios", status: "waiting", data: {}, createdAt: "2026-11-16", updatedAt: "2026-11-16" }], integration: { configured: true, error: "", units: [] } } } })
  })
  return inventory
}

test("edição fica junto ao QR code no banner e apenas check-in tem destaque no topo", async ({ page }) => {
  await setup(page, ["requests.create", "maintenance.create", "trips.create"])
  await page.goto("/frotas/veiculos/van")
  const banner = page.getByTestId("vehicle-profile-banner")
  const edit = banner.getByRole("button", { name: "Editar veículo", exact: true })
  const qr = banner.getByRole("button", { name: "QR code", exact: true })
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(edit).toBeVisible()
    await expect(qr).toBeVisible()
    await expect(edit.locator("svg")).toBeVisible()
    await expect(page.getByRole("button", { name: "Editar veículo", exact: true })).toHaveCount(1)
    for (const label of ["Voltar", "Solicitar manutenção", "Registrar manutenção"]) {
      const action = label === "Voltar" ? page.getByRole("link", { name: label, exact: true }) : page.getByRole("button", { name: label, exact: true })
      await expect(action).toHaveClass(/border-input/)
    }
    await expect(page.getByRole("button", { name: "Fazer check-in", exact: true })).toHaveClass(/bg-primary/)
    const editBounds = (await edit.boundingBox())!, qrBounds = (await qr.boundingBox())!
    expect(Math.abs(editBounds.y - qrBounds.y)).toBeLessThan(1)
    expect(editBounds.x + editBounds.width).toBeLessThan(qrBounds.x)
    await edit.click()
    const dialog = page.getByRole("dialog", { name: "Editar veículo · ABC0D23", exact: true })
    await expect(dialog).toBeVisible()
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click()
    await qr.click()
    const qrDialog = page.getByRole("dialog", { name: "QR code · ABC0D23", exact: true })
    await expect(qrDialog).toBeVisible()
    await qrDialog.getByRole("button", { name: "Fechar", exact: true }).click()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    await page.screenshot({ path: `test-results/fleet-profile-banner-actions-${width}.png`, animations: "disabled" })
  }
})

test("perfil exibe banner completo do modelo com sombra original em desktop e celular", async ({ page }) => {
  await setup(page)
  for (const kind of kinds) {
    await page.goto(`/frotas/veiculos/${kind}`)
    const banner = page.getByTestId("vehicle-profile-banner")
    const background = page.getByTestId("vehicle-profile-background")
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(background).toBeVisible()
      await expect(background).toHaveAttribute("src", `/frotas/official-v2/profiles/perfil-depclean-${modelAssets[kind]}`)
      await expect(background).toHaveCSS("object-fit", "contain")
      await expect.poll(() => background.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
      await expect.poll(() => banner.evaluate((element) => {
        const bannerBox = element.getBoundingClientRect()
        const imageBox = element.querySelector('[data-testid="vehicle-profile-background"]')!.getBoundingClientRect()
        const image = element.querySelector<HTMLImageElement>('[data-testid="vehicle-profile-background"]')!
        return Math.max(Math.abs(bannerBox.width - bannerBox.height * image.naturalWidth / image.naturalHeight), Math.abs(imageBox.width - bannerBox.width), Math.abs(imageBox.height - bannerBox.height))
      })).toBeLessThan(1)
      await expect(page.getByTestId("vehicle-profile-image")).toHaveCount(0)
      await expect.poll(() => background.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth === 2400)).toBe(true)
      await expect(background).toHaveCSS("filter", "none")
      await expect(banner.getByRole("button", { name: "QR code", exact: true })).toBeVisible()
      if (kind === "truck") await banner.screenshot({ path: `test-results/fleet-profile-background-${width}.png`, animations: "disabled" })
    }
  }
})

test("foto cadastrada no veículo tem prioridade sobre o banner do modelo", async ({ page }) => {
  const inventory = await setup(page)
  inventory[0].details = { photo: { id: "photo-custom", name: "Foto cadastrada", url: "/api/v1/fleet/files/photo-custom", mimeType: "image/svg+xml" } }
  await page.route("**/fleet/files/photo-custom", (route) => route.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#95c11e"/></svg>' }))
  await page.goto("/frotas/veiculos/van")
  const banner = page.getByTestId("vehicle-profile-banner")
  await expect(banner.getByTestId("vehicle-profile-background")).toHaveAttribute("src", "/frotas/official-v2/vehicle-profile-background.webp")
  await expect(banner.getByRole("img", { name: "Foto cadastrada", exact: true })).toBeVisible()
})

test("listas, cards, perfis e tipos usam a vista 3D correspondente", async ({ page }) => {
  await setup(page)
  await page.goto("/frotas/veiculos")
  await page.getByRole("tab", { name: "Visualizar em tabela" }).click()
  for (const kind of kinds) {
    const row = page.getByRole("row").filter({ has: page.locator(`a[href='/frotas/veiculos/${kind}']`) })
    await expect(row.locator('[data-slot="fleet-row-icon"] img')).toHaveAttribute("src", `/frotas/official-v2/vehicles/${modelAssets[kind]}`)
    await expect.poll(() => row.locator("img").evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
  }
  await page.screenshot({ path: "test-results/fleet-vehicle-icons-list.png" })
  await page.getByRole("button", { name: "Tipos de veículo", exact: true }).click()
  for (const kind of kinds) await expect(page.getByRole("dialog").locator(`img[src$='${categoryAssets[kind]}']`)).toBeVisible()
  await page.keyboard.press("Escape")
  await page.getByRole("tab", { name: "Visualizar em cards" }).click()
  for (const kind of kinds) await expect(page.locator(`img[src$='${modelAssets[kind]}']`).first()).toBeVisible()
  for (const kind of kinds) {
    await page.goto(`/frotas/veiculos/${kind}`)
    await expect(page.getByTestId("vehicle-profile-background")).toHaveAttribute("src", `/frotas/official-v2/profiles/perfil-depclean-${modelAssets[kind]}`)
  }
})

test("perfis preservam a vista superior e a direção dos marcadores do mapa", async ({ page }) => {
  await setup(page)
  for (const kind of kinds) {
    await page.goto(`/frotas/veiculos/${kind}`)
    const icon = page.locator(`[data-fleet-marker] img[src='/frotas/official-v2/map/${modelAssets[kind].replace(/\.webp$/, ".png")}']`)
    await expect(icon).toBeVisible({ timeout: 30000 })
    expect(await icon.evaluate((image: HTMLElement) => image.style.transform)).toBe(`rotate(${kinds.indexOf(kind) * 90}deg)`)
    await expect(icon).toHaveCSS("filter", "none")
  }
})

test("mapa usa vista superior; tabelas de registros e configurações têm ícone principal", async ({ page }) => {
  await setup(page)
  await page.goto("/frotas/rastreamento")
  for (const kind of kinds) {
    await expect(page.locator(`[data-fleet-marker='${kind}'] img`)).toHaveAttribute("src", `/frotas/official-v2/map/${modelAssets[kind].replace(/\.webp$/, ".png")}`)
    expect(await page.locator(`[data-fleet-marker='${kind}'] img`).evaluate((image: HTMLElement) => image.style.transform)).toBe(`rotate(${kinds.indexOf(kind) * 90}deg)`)
    const dimensions = await page.locator(`[data-fleet-marker='${kind}']`).evaluate((marker) => {
      // Reproduce the Google Maps shadow root, where app utility classes do not apply.
      const host = document.createElement("div")
      document.body.append(host)
      const shadow = host.attachShadow({ mode: "open" })
      const copy = marker.cloneNode(true) as HTMLElement
      shadow.append(copy)
      const icon = copy.querySelector("img")!
      const result = { markerWidth: copy.getBoundingClientRect().width, markerHeight: copy.getBoundingClientRect().height, width: icon.getBoundingClientRect().width, height: icon.getBoundingClientRect().height }
      host.remove()
      return result
    })
    expect(dimensions).toEqual({ markerWidth: 44, markerHeight: 44, width: 44, height: 44 })
    await expect(page.getByTestId("tracking-vehicle-list").locator(`img[src$='${modelAssets[kind]}']`)).toBeVisible()
  }
  await page.goto("/frotas/solicitacoes")
  await expect(page.getByRole("row").filter({ hasText: "Revisar freios" }).first().locator('[data-slot="fleet-row-icon"] svg')).toBeVisible()
  await page.goto("/frotas/checklists")
  await expect(page.getByRole("row").filter({ hasText: "Inspeção de saída" }).locator('[data-slot="fleet-row-icon"] svg')).toBeVisible()
})

test("direção acompanha as novas leituras, mantém tooltip legível e tolera direção ausente", async ({ page }) => {
  const inventory = await setup(page)
  await page.goto("/frotas/rastreamento")
  const icon = page.locator("[data-fleet-marker='pickup'] img")
  await expect(icon).toBeVisible({ timeout: 30000 })
  expect(await icon.evaluate((image: HTMLElement) => image.style.transform)).toBe("rotate(90deg)")
  await page.getByRole("button", { name: "Localizar ABC1D23 no mapa", exact: true }).click()
  const info = page.getByRole("region", { name: "Informações de ABC1D23", exact: true })
  await expect(info).toBeVisible()
  await expect(info).toHaveCSS("transform", "none")
  for (const heading of [225, null]) {
    inventory[1].telemetry.heading = heading
    const refreshed = page.waitForResponse((response) => response.url().includes("/fleet/bootstrap") && new URL(response.url()).searchParams.get("part") === "telemetry")
    await page.getByRole("button", { name: "Abrir notificações", exact: true }).click()
    await refreshed
    await page.keyboard.press("Escape")
    await expect.poll(() => icon.evaluate((image: HTMLElement) => image.style.transform)).toBe(heading === null ? "none" : `rotate(${heading}deg)`)
    await expect(info).toBeVisible()
    await expect(info).toHaveCSS("transform", "none")
  }
})
