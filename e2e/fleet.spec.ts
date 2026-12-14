import { test, expect, type Page } from "@playwright/test"
import { readFileSync, existsSync } from "node:fs"
import path from "node:path"

const accountsFile = path.resolve(process.cwd(), "../api-depclean/tmp/fleet-preview-access.json")
test.skip(!existsSync(accountsFile), "Start the isolated fleet preview before running this focused suite.")
const accounts = existsSync(accountsFile) ? JSON.parse(readFileSync(accountsFile, "utf8")) : []
const previewModeFile = path.resolve(process.cwd(), "../api-depclean/tmp/fleet-preview-mode.json")
const simulatedTracker =
  existsSync(previewModeFile) && JSON.parse(readFileSync(previewModeFile, "utf8")).simulatedTracker
async function login(page: Page, role = "admin", host = "") {
  const account = accounts.find((a: any) => a.role === role)
  await page.goto(`${host}/login?portal=frotas`)
  await expect(page.getByRole("tab", { name: "Frotas", exact: true })).toHaveAttribute("data-state", "active")
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 60000 })
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible({ timeout: 60000 })
  await expect(page.getByRole("button", { name: "Abrir menu do usuário", exact: true })).toContainText(
    role === "admin" ? "AF" : "MF",
    { timeout: 60000 },
  )
}

async function slideOnTouchscreen(page: Page, label: string) {
  const handle = page.getByRole("button", { name: label, exact: true })
  await handle.scrollIntoViewIfNeeded()
  await expect(handle).toBeEnabled()
  const start = (await handle.boundingBox())!,
    track = (await handle.locator("..").boundingBox())!
  const client = await page.context().newCDPSession(page)
  const y = start.y + start.height / 2,
    from = start.x + start.width / 2,
    to = track.x + track.width - start.width / 2 - 8
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] })
  for (let step = 1; step <= 14; step++) {
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: from + ((to - from) * step) / 14, y }],
    })
    await page.waitForTimeout(20)
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await client.detach()
}

test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } })

test.describe("jornada do motorista com toque real e API isolada", () => {
  // Both sizes exercise the same driver's single active trip.
  test.describe.configure({ mode: "default" })
  test.use({ isMobile: true, hasTouch: true, permissions: ["camera"] })
  test.afterEach(async ({ page }) => {
    if (!simulatedTracker) return
    const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
    if (!token) return
    const headers = { Authorization: `Bearer ${token}` }
    const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap", { headers })
    if (!response.ok()) return
    const data = (await response.json()).data
    for (const trip of data.trips.filter((t: any) => t.status === "active" && t.driverId === data.me.id)) {
      await page.request.post(`http://127.0.0.1:3433/api/v1/fleet/trips/${trip.id}/checkout`, {
        headers,
        data: { revision: trip.revision, incidents: [] },
      })
    }
  })
  for (const width of [320, 390]) {
    test(`check-in, câmera, abastecimento com vírgula e checkout em ${width}px`, async ({ page }) => {
      test.skip(!simulatedTracker, "Synthetic tracker is allowed only in the isolated local test runtime.")
      test.setTimeout(90000)
      await page.setViewportSize({ width, height: width === 320 ? 640 : 844 })
      await login(page, "driver")
      // Recover an unfinished synthetic cycle after an interrupted local test run.
      const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
      const headers = { Authorization: `Bearer ${token}` }
      const snapshot = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap", { headers })
      const current = (await snapshot.json()).data
      for (const trip of current.trips.filter(
        (t: any) => t.status === "active" && t.driverId === current.me.id,
      )) {
        await page.request.post(`http://127.0.0.1:3433/api/v1/fleet/trips/${trip.id}/checkout`, {
          headers,
          data: { revision: trip.revision, incidents: [] },
        })
      }
      await page.reload()
      await expect(page.getByRole("heading", { name: /Olá, Motorista/ })).toBeVisible()
      await page.getByRole("button", { name: "Fazer check-in", exact: true }).first().click()
      let dialog = page.getByRole("dialog")
      await dialog.getByRole("checkbox").check()
      await dialog.getByRole("button", { name: "Continuar" }).click()
      for (const check of await dialog.getByRole("checkbox").all()) await check.check()
      await expect(dialog.getByRole("status")).toContainText(/itens conferidos/)
      await slideOnTouchscreen(page, "Arraste para concluir o check-in")
      await expect(dialog).toHaveCount(0)
      await expect(page.getByTestId("driver-active-trip")).toBeVisible()
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
      await expect(page.getByTestId("driver-active-trip")).toBeInViewport()
      await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
      await page.screenshot({
        path: `test-results/fleet-active-driver-${width}.png`,
        fullPage: false,
        animations: "disabled",
      })
      await page.goto("/frotas/abastecimentos?registrar=1")
      dialog = page.getByRole("dialog")
      await expect(dialog.getByRole("heading", { name: "Registrar abastecimento" })).toBeVisible()
      await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
      await dialog.getByLabel("Valor total (R$)").fill("250,75")
      await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
      await expect(dialog.getByRole("button", { name: "Voltar", exact: true })).toBeEnabled()
      await expect(dialog.getByRole("button", { name: "Usar câmera", exact: true })).toBeVisible()
      await expect(dialog.locator("input[capture]")).toHaveCount(0)
      const receipt = dialog.getByRole("region", { name: "Nota fiscal do abastecimento" })
      if (width === 390) {
        await receipt.getByRole("button", { name: "Usar câmera" }).click()
        await page.getByRole("dialog", { name: "Câmera do Frotas" }).getByRole("button", { name: "Tirar foto" }).click()
        await expect(dialog.getByText(/foto-atendimento-\d+\.jpg/).first()).toBeVisible()
      } else {
        await receipt.getByLabel("Nota fiscal do abastecimento", { exact: true }).setInputFiles({
          name: `nota-motorista-${width}.png`,
          mimeType: "image/png",
          buffer: Buffer.from(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=",
            "base64",
          ),
        })
        await expect(dialog.getByText(`nota-motorista-${width}.png`, { exact: true })).toBeVisible()
      }
      await page.screenshot({
        path: `test-results/fleet-fuel-driver-${width}.png`,
        fullPage: false,
        animations: "disabled",
      })
      await dialog.getByRole("button", { name: "Registrar abastecimento", exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect(
        page.getByText("R$ 250,75", { exact: true }).filter({ visible: true }).first(),
      ).toBeVisible()
      await page.goto("/frotas")
      await page.getByRole("button", { name: "Fazer checkout", exact: true }).click()
      await page.getByRole("button", { name: "Adicionar ocorrência", exact: true }).click()
      await page.getByLabel("Descrição da ocorrência 1").fill(`Inspeção de UX ${width}px em base isolada.`)
      await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
      await slideOnTouchscreen(page, "Arraste para concluir o checkout")
      await expect(dialog.getByRole("heading", { name: /Checkout concluído/ })).toBeVisible()
      await expect(dialog.getByRole("heading", { name: "Percurso deste uso" })).toBeVisible()
      await dialog.getByRole("button", { name: "Fechar", exact: true }).last().click()
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(page.getByTestId("driver-active-trip")).toHaveCount(0)
      await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
      await page.goto("/frotas/abastecimentos?registrar=1")
      await expect(page.getByRole("dialog")).toHaveCount(0)
      await expect(
        page.getByText("Esqueceu de registrar um abastecimento? Solicite ao seu supervisor."),
      ).toBeVisible()
    })
  }
})
test("administrador entra pelo novo login, vê veículos e perfil com mapa", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (e) => errors.push(e.message))
  await login(page)
  await expect(page.getByText("Veículos em uso", { exact: true })).toBeVisible({ timeout: 60000 })
  const manifest = await page.request.get("/frotas/manifest.webmanifest")
  expect(manifest.headers()["content-type"]).toContain("application/manifest+json")
  expect((await manifest.json()).start_url).toBe("/frotas")
  await expect.poll(async () => Math.round((await page.locator("main").boundingBox())!.x)).toBe(240)
  await page.screenshot({ path: "test-results/fleet-dashboard-desktop.png", fullPage: false })
  await page.getByRole("link", { name: "Veículos", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Veículos", exact: true })).toBeVisible()
  await expect(page.getByText("Nenhum veículo encontrado.")).toHaveCount(0)
  await page.screenshot({ path: "test-results/fleet-vehicles-desktop.png", fullPage: false })
  await page.getByRole("tab", { name: "Visualizar em tabela" }).click()
  await expect(page.getByRole("columnheader", { name: "Ordenar por Placa", exact: true })).toBeVisible()
  await page.locator("tbody a").first().click()
  await expect(page.getByRole("button", { name: "QR code", exact: true })).toBeVisible()
  await page.getByRole("button", { name: "QR code", exact: true }).click()
  await expect(page.getByAltText(/QR code de acesso ao veículo/)).toBeVisible()
  await page.screenshot({ path: "test-results/fleet-vehicle-qr.png", fullPage: true })
  expect(errors).toEqual([])
})
test("checklist permite criar e editar itens com persistência", async ({ page }) => {
  await login(page)
  await page.getByRole("link", { name: "Checklists", exact: true }).click()
  await page.getByRole("button", { name: "Novo cadastro", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Nome", { exact: true }).fill(`Inspeção E2E ${Date.now()}`)
  await dialog.getByLabel("Item 1", { exact: true }).fill("Verificar equipamentos de segurança")
  await dialog.getByRole("button", { name: "Adicionar item", exact: true }).click()
  await dialog.getByLabel("Item 2", { exact: true }).fill("Conferir estado dos pneus")
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(/Inspeção E2E/).first()).toBeVisible()
})

async function fillStationAddress(dialog: ReturnType<Page["getByRole"]>, name: string) {
  for (const [field, value] of Object.entries({ Nome: name, Rua: "Avenida de teste", Número: "100", Cidade: "Porto Alegre", UF: "RS" }))
    await dialog.getByLabel(field, { exact: true }).fill(value)
}

test("administrador cadastra posto por nome e endereço nas configurações e ajusta o lembrete", async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page)
  await page.route("**/fleet/station-address?**", async (route) =>
    route.fulfill({
      json: {
        success: true,
        data: [{ label: "Avenida de teste, 100, Porto Alegre, RS", latitude: -30, longitude: -51 }],
      },
    }),
  )
  await page.goto("/frotas/configuracoes?tab=stations")
  await expect(page.getByRole("tab", { name: "Postos", exact: true })).toHaveAttribute("aria-selected", "true")
  await page.getByRole("button", { name: "Novo posto", exact: true }).click()
  const dialog = page.getByRole("dialog")
  const name = `Posto de revisão ${Date.now()}`
  await fillStationAddress(dialog, name)
  await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeDisabled()
  await dialog.getByRole("button", { name: "Localizar endereço", exact: true }).click()
  await dialog.getByRole("button", { name: "Usar este local", exact: true }).click()
  await expect(dialog.getByTitle("Localização do posto")).toBeVisible()
  await page.screenshot({
    path: "test-results/fleet-station-settings-mobile.png",
    fullPage: false,
    animations: "disabled",
  })
  await dialog.getByRole("button", { name: "Salvar posto", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  await page.getByRole("row").filter({ hasText: name }).getByRole("button", { name: "Ações", exact: true }).click()
  await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
  await dialog.getByLabel("Número", { exact: true }).fill("120")
  await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeDisabled()
  await dialog.getByRole("button", { name: "Localizar endereço", exact: true }).click()
  await dialog.getByRole("button", { name: "Usar este local", exact: true }).click()
  await dialog.getByRole("button", { name: "Salvar posto", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.goto("/frotas/configuracoes?tab=alerts")
  const card = page.locator('[data-slot="card"]').filter({
    has: page.getByRole("heading", { name: "Lembrete de registrar abastecimento", exact: true }),
  })
  await card
    .getByRole("button", { name: "Editar notificação Lembrete de registrar abastecimento", exact: true })
    .click()
  const whatsapp = dialog.getByRole("button", { name: "WhatsApp", exact: true })
  if (await whatsapp.getAttribute("aria-pressed") === "false") await whatsapp.click()
  await dialog.getByLabel("Intervalo entre lembretes (minutos)", { exact: true }).fill("75")
  await expect(dialog.getByRole("button", { name: "Adicionar posto", exact: true })).toHaveCount(0)
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?telemetry=false", {
    headers: { Authorization: `Bearer ${token}` },
  })
  const data = (await response.json()).data
  const station = data.configs.find((r: any) => r.kind === "stations" && r.name === name)
  expect(station.data.address).toBe("Avenida de teste, 120, Porto Alegre, RS")
  expect(station.data.latitude).toBe(-30)
  const rule = data.configs.find((r: any) => r.id === "fuel_reminder")
  expect(rule.data.cooldownMinutes).toBe(75)
  expect(rule.data.stations).toBeUndefined()
  expect(rule.data.channels).toContain("whatsapp")
  const removed = await page.request.delete(
    `http://127.0.0.1:3433/api/v1/fleet/config/stations/${station.id}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  expect(removed.ok()).toBe(true)
})

test("cadastro de posto aceita coordenadas manuais quando a busca de endereço está indisponível", async ({
  page,
}) => {
  test.setTimeout(60000)
  await page.setViewportSize({ width: 320, height: 640 })
  await login(page)
  await page.route("**/fleet/station-address?**", async (route) =>
    route.fulfill({ status: 503, json: { message: "Busca temporariamente indisponível." } }),
  )
  await page.goto("/frotas/configuracoes?tab=stations")
  await page.getByRole("button", { name: "Novo posto", exact: true }).click()
  const dialog = page.getByRole("dialog")
  const name = `Posto com localização ${Date.now()}`
  await fillStationAddress(dialog, name)
  await dialog.getByRole("button", { name: "Localizar endereço", exact: true }).click()
  await expect(page.getByText("Busca temporariamente indisponível.", { exact: true })).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Salvar posto", exact: true })).toBeDisabled()
  await expect(dialog.getByRole("button", { name: "Usar minha localização" })).toHaveCount(0)
  await dialog.getByText("Coordenadas", { exact: true }).click()
  await dialog.getByLabel("Latitude", { exact: true }).fill("-30,01")
  await dialog.getByLabel("Longitude", { exact: true }).fill("-51,02")
  await expect(dialog.getByTitle("Localização do posto")).toBeVisible()
  await dialog.getByRole("button", { name: "Salvar posto", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText(name, { exact: true })).toBeVisible()
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const headers = { Authorization: `Bearer ${token}` }
  const response = await page.request.get("http://127.0.0.1:3433/api/v1/fleet/bootstrap?telemetry=false", {
    headers,
  })
  const station = (await response.json()).data.configs.find((r: any) => r.name === name)
  expect(station.data.latitude).toBe(-30.01)
  expect(station.data.longitude).toBe(-51.02)
  expect(
    (
      await page.request.delete(`http://127.0.0.1:3433/api/v1/fleet/config/stations/${station.id}`, {
        headers,
      })
    ).ok(),
  ).toBe(true)
})

test("motorista não acessa postos nem a busca de endereços", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, "driver")
  await page.goto("/frotas/configuracoes?tab=stations")
  await expect(page.getByRole("tablist", { name: "Configurações" })).toBeVisible()
  await expect(page.getByRole("tab", { name: "Postos", exact: true })).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Novo posto", exact: true })).toHaveCount(0)
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const response = await page.request.get(
    "http://127.0.0.1:3433/api/v1/fleet/station-address?q=Rua%20de%20teste",
    { headers: { Authorization: `Bearer ${token}` } },
  )
  expect(response.status()).toBe(403)
})

test("motorista no celular vê atalhos e inspeção sem áreas administrativas", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await login(page, "driver")
  await expect(page.getByRole("heading", { name: /Olá, Motorista/ })).toBeVisible({ timeout: 60000 })
  await expect(page.getByRole("button", { name: "Solicitar manutenção", exact: true })).toBeVisible()
  await expect(page.getByRole("button", { name: "Registrar abastecimento", exact: true })).toHaveCount(0)
  await page.screenshot({ path: "test-results/fleet-driver-mobile.png", fullPage: true })
  await page.getByRole("button", { name: "Fazer check-in", exact: true }).first().click()
  const dialog = page.getByRole("dialog")
  await expect(dialog.getByTitle("Termo de responsabilidade", { exact: true })).toBeVisible()
  await expect(dialog.locator('[aria-current="step"]')).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: "Continuar" })).toBeDisabled()
  await dialog.getByRole("checkbox").check()
  await dialog.getByRole("button", { name: "Continuar" }).click()
  await expect(dialog.getByRole("button", { name: "Arraste para concluir o check-in" })).toBeDisabled()
  await page.screenshot({ path: "test-results/fleet-checklist-mobile.png", fullPage: true })
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 390)
})
test("solicitação de motorista aparece na timeline do administrador", async ({ page, browser }) => {
  await login(page, "driver")
  await page.getByRole("button", { name: "Solicitar manutenção", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Veículo", exact: true }).click()
  await page.getByRole("option").nth(1).click()
  const requestName = `Inspeção de teste local ${Date.now()}`
  await dialog.getByLabel("Qual manutenção?", { exact: true }).fill(requestName)
  await dialog
    .getByLabel("Observações", { exact: true })
    .fill("Registro criado somente no banco isolado para validar a timeline.")
  await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await dialog.getByRole("button", { name: "Enviar solicitação" }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole("button", { name: requestName, exact: true }).click()
  await expect(
    page.getByRole("dialog").getByText("Registro criado somente no banco isolado para validar a timeline."),
  ).toBeVisible()
  await page.screenshot({ path: "test-results/fleet-request-timeline.png", fullPage: true })
  const context = await browser.newContext()
  const admin = await context.newPage()
  await login(admin)
  await admin.getByRole("link", { name: "Solicitações", exact: true }).click()
  await admin.getByRole("button", { name: requestName, exact: true }).click()
  await expect(
    admin.getByRole("dialog").getByText("Registro criado somente no banco isolado para validar a timeline."),
  ).toBeVisible()
  await admin.getByRole("dialog").getByRole("combobox", { name: "Próxima ação", exact: true }).click()
  await admin.getByRole("option", { name: "Aprovada", exact: true }).click()
  await admin.getByRole("button", { name: "Continuar", exact: true }).click()
  await admin.getByRole("button", { name: "Registrar atualização", exact: true }).click()
  await expect(admin.getByRole("dialog")).toHaveCount(0)
  await context.close()
})
test("login central transfere sessão entre subdomínios com código de uso único", async ({ page }) => {
  test.setTimeout(90000)
  // Only transport is redirected locally. Browser origins/storage and the API SSO checks remain real.
  await page.route(/^https:\/\/(login|crm|frotas)\.depcleanrs\.com\.br(:3433)?\//, async (route) => {
    const original = new URL(route.request().url()),
      isApi = original.pathname.startsWith("/api/")
    const headers = { ...route.request().headers() }
    if (!isApi) headers.origin = "http://127.0.0.1:3200"
    const response = await route.fetch({
      url: `http://127.0.0.1:${isApi ? 3433 : 3200}${original.pathname}${original.search}`,
      headers,
      maxRedirects: 0,
    })
    await route.fulfill({ response })
  })
  await login(page, "admin", "https://login.depcleanrs.com.br")
  await expect(page).toHaveURL("https://frotas.depcleanrs.com.br/frotas", { timeout: 60000 })
  await expect(page.getByText("Veículos em uso", { exact: true })).toBeVisible({ timeout: 60000 })
  await expect(page).not.toHaveURL(/code=|accessToken=/)
  const returnTo = "/frotas/checkin?vehicle=vehicle-BCX3B87"
  await page.goto(
    `https://login.depcleanrs.com.br/login?portal=frotas&redirectTo=${encodeURIComponent(returnTo)}`,
  )
  await expect(page).toHaveURL(`https://frotas.depcleanrs.com.br${returnTo}`, { timeout: 60000 })
  await expect(page.getByRole("dialog")).toBeVisible({ timeout: 30000 })
})
test("Condomínios mantém o login e o menu abre Frotas com a mesma sessão", async ({ page }) => {
  test.setTimeout(90000)
  const account = accounts.find((a: any) => a.role === "admin")
  await page.goto("/login")
  await page.getByRole("tab", { name: "Condomínios", exact: true }).click()
  await page.getByLabel("E-mail ou CPF", { exact: true }).fill(account.email)
  await page.getByRole("button", { name: "Avançar", exact: true }).click()
  await page.getByLabel("Senha", { exact: true }).fill(account.password)
  await page.getByRole("button", { name: "Entrar", exact: true }).click()
  await expect(page).toHaveURL("http://127.0.0.1:3200/", { timeout: 60000 })
  await page.getByRole("link", { name: "Frotas", exact: true }).click()
  await expect(page).toHaveURL(/\/frotas$/, { timeout: 30000 })
  await expect(page.getByText("Veículos em uso", { exact: true })).toBeVisible()
})
test("manutenção grava campos de óleo e nota fiscal no armazenamento local da prévia", async ({ page }) => {
  await login(page)
  await page.getByRole("link", { name: "Manutenções", exact: true }).click()
  await page.getByRole("button", { name: "Registrar manutenção", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await dialog.getByRole("combobox", { name: "Veículo", exact: true }).click()
  await page.getByRole("option").nth(1).click()
  await dialog.getByRole("combobox", { name: "Manutenção", exact: true }).click()
  await page.getByRole("option", { name: "Troca de óleo", exact: true }).click()
  await expect(dialog.getByLabel("Valor (R$)", { exact: true })).toHaveCount(0)
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(dialog.locator('input[type="date"]')).toHaveCount(0)
  await expect(dialog.getByRole("button", { name: "Data da manutenção", exact: true })).toHaveCount(0)
  await dialog.getByText("Data de execução", { exact: true }).click()
  const executionCalendar = page.locator('[data-slot="calendar"]')
  await expect(executionCalendar).toBeVisible()
  await executionCalendar.locator("button[data-day]").first().click()
  await dialog.getByLabel("Valor (R$)", { exact: true }).fill("450")
  await dialog.getByLabel("Quilometragem", { exact: true }).fill("100000")
  await expect(dialog.getByLabel("Próxima manutenção (km)", { exact: true })).toHaveCount(0)
  await dialog.getByLabel("Especificação do óleo *", { exact: true }).fill("15W40")
  await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(dialog.getByLabel("Valor (R$)", { exact: true })).toHaveCount(0)
  await expect(dialog.getByText("Se não houver nota fiscal, informe o motivo", { exact: true })).toHaveCount(0)
  const invoice = dialog.getByRole("region", { name: "Nota fiscal (foto ou PDF)", exact: true })
  await expect(invoice).toHaveAttribute("data-slot", "attachment-picker")
  await expect(invoice.getByText("0 anexos", { exact: true })).toBeVisible()
  await expect(invoice.getByRole("button", { name: "Anexar arquivos", exact: true })).toBeVisible()
  await expect(invoice.getByRole("button", { name: "Usar câmera", exact: true })).toBeVisible()
  await expect(invoice.getByRole("button", { name: "Digitalizar", exact: true })).toBeVisible()
  await expect(dialog.locator("input[capture]")).toHaveCount(0)
  const file = {
    name: "nota-fleet-preview.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2uoAAAAASUVORK5CYII=",
      "base64",
    ),
  }
  await invoice.getByLabel("Nota fiscal (foto ou PDF)", { exact: true }).setInputFiles(file)
  await expect(dialog.getByText("nota-fleet-preview.png", { exact: true })).toBeVisible()
  await expect(invoice.getByText("1 anexo", { exact: true })).toBeVisible()
  await invoice.getByRole("button", { name: "Remover nota-fleet-preview.png", exact: true }).click()
  await expect(invoice.getByText("0 anexos", { exact: true })).toBeVisible()
  await invoice.getByLabel("Nota fiscal (foto ou PDF)", { exact: true }).setInputFiles(file)
  await expect(invoice.getByText("1 anexo", { exact: true })).toBeVisible()
  const attachments = dialog.getByRole("region", { name: "Fotos e anexos", exact: true })
  await attachments.getByLabel("Fotos e anexos", { exact: true }).setInputFiles([
    { ...file, name: "evidencia-1.png" }, { ...file, name: "evidencia-2.png" },
  ])
  await expect(attachments.getByText("2 anexos", { exact: true })).toBeVisible()
  await dialog.getByRole("button", { name: "Voltar", exact: true }).click()
  await expect(dialog.getByLabel("Especificação do óleo *", { exact: true })).toHaveValue("15W40")
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(invoice.getByText("1 anexo", { exact: true })).toBeVisible()
  await expect(attachments.getByText("2 anexos", { exact: true })).toBeVisible()
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await invoice.scrollIntoViewIfNeeded()
    const field = await invoice.boundingBox()
    expect(field!.x).toBeGreaterThanOrEqual(0)
    expect(field!.x + field!.width).toBeLessThanOrEqual(width)
    await page.screenshot({ path: `test-results/fleet-attachment-picker-${width}.png` })
    await expect(page.locator("body")).toHaveJSProperty("scrollWidth", width)
  }
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole("button", { name: "Troca de óleo", exact: true }).first().click()
  await expect(
    page.getByRole("dialog").getByRole("link", { name: "nota-fleet-preview.png" }),
  ).toHaveAttribute("href", /^blob:/)
  await page.screenshot({ path: "test-results/fleet-maintenance-invoice.png", fullPage: true })
})

test("manutenção salva sem nota fiscal, sem fotos e sem justificativa", async ({ page }) => {
  await login(page)
  await page.getByRole("link", { name: "Manutenções", exact: true }).click()
  await page.getByRole("button", { name: "Registrar manutenção", exact: true }).click()
  const dialog = page.getByRole("dialog")
  await page.setViewportSize({ width: 390, height: 844 })
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(dialog.locator('[data-slot="attachment-picker"]')).toHaveCount(0)
  await dialog.getByRole("combobox", { name: "Veículo", exact: true }).click()
  await page.getByRole("option").nth(1).click()
  await dialog.getByRole("combobox", { name: "Manutenção", exact: true }).click()
  await page.getByRole("option", { name: "Troca de óleo", exact: true }).click()
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await dialog.getByLabel("Quilometragem", { exact: true }).fill("100000")
  await dialog.getByLabel("Especificação do óleo *", { exact: true }).fill("15W40")
  await dialog.getByRole("button", { name: "Continuar", exact: true }).click()
  await expect(dialog.getByText("0 anexos", { exact: true })).toHaveCount(2)
  await expect(dialog.getByText(/informe o motivo/)).toHaveCount(0)
  const saved = page.waitForResponse((response) => response.url().endsWith("/fleet/maintenance") && response.request().method() === "POST")
  await dialog.getByRole("button", { name: "Salvar", exact: true }).click()
  const response = await saved
  expect(response.ok()).toBe(true)
  const body = response.request().postDataJSON()
  expect(body.data.invoice).toBeNull()
  expect(body.data.attachments).toEqual([])
  expect(body.data).not.toHaveProperty("invoiceUnavailableReason")
  await expect(dialog).toHaveCount(0)
})
test("perfil granular é aplicado ao motorista e a API recusa a edição de veículos", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000)
  await login(page)
  await page.getByRole("link", { name: "Configurações", exact: true }).click()
  await page.getByRole("tab", { name: "Perfis de Permissões", exact: true }).click()
  await page.getByRole("button", { name: "Novo perfil", exact: true }).click()
  const dialog = page.getByRole("dialog"),
    profileName = `Leitura de frota ${Date.now()}`
  await dialog.getByLabel("Nome", { exact: true }).fill(profileName)
  await dialog.getByRole("button", { name: /^Veículos / }).click()
  await dialog.getByRole("checkbox", { name: "Visualizar Veículos", exact: true }).check()
  await dialog.getByRole("button", { name: "Criar", exact: true }).click()
  await expect(dialog).toHaveCount(0)
  await page.getByRole("tab", { name: "Usuários do Sistema", exact: true }).click()
  const row = page.getByRole("row").filter({ hasText: "Motorista Frotas" })
  const assignProfile = async (name: string) => {
    await row.getByRole("button", { name: "Ações do usuário", exact: true }).click()
    await page.getByRole("menuitem", { name: "Editar", exact: true }).click()
    const userDialog = page.getByRole("dialog")
    await userDialog.getByRole("combobox", { name: "Perfil de permissão", exact: true }).click()
    await page.getByRole("option", { name, exact: true }).click()
    await userDialog.getByRole("button", { name: "Salvar", exact: true }).click()
    await expect(userDialog).toHaveCount(0)
  }
  await assignProfile(profileName)
  const driverContext = await browser.newContext(),
    driverPage = await driverContext.newPage()
  try {
    await login(driverPage, "driver")
    await expect(driverPage.getByRole("button", { name: "Fazer check-in", exact: true })).toHaveCount(0)
    const denied = await driverPage.evaluate(async () => {
      const token = localStorage.getItem("depclean.accessToken")
      return (
        await fetch("http://127.0.0.1:3433/api/v1/fleet/vehicles", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: "{}",
        })
      ).status
    })
    expect(denied).toBe(403)
  } finally {
    await assignProfile("Motorista")
    await driverContext.close()
  }
})
