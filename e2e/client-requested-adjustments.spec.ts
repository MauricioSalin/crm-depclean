import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { expect, test, type Page, type TestInfo } from "@playwright/test"
import JSZip from "jszip"

import { clientFixture, clientTypeFixture, contractFixture, installApiMock, scheduleFixture } from "./support/api-mock"
import { installAuthenticatedSession } from "./support/session"

const evidence = process.env.DEPCLEAN_ADJUSTMENT_EVIDENCE
const mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const screenshot = (page: Page, name: string, info: TestInfo) =>
  page.screenshot({ path: evidence ? join(evidence, name) : info.outputPath(name) })
const send = (data: unknown) => ({ json: { success: true, data } })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1050 })
  await installAuthenticatedSession(page)
  await installApiMock(page)
})

test("empresa avulsa permite CPF do responsável em branco", async ({ page }, info) => {
  await page.route("**/api/v1/clients/catalog/types", (route) => route.fulfill(send([
    { ...clientTypeFixture, id: "company", name: "Empresa", contractSignerRole: "owner" },
    clientTypeFixture,
  ])))
  await page.route("**/api/v1/clients/cnpj/**", (route) => route.fulfill(send({
    companyName: "Empresa Demonstração", responsibleName: "Maria Responsável", phone: "51999999999",
    email: "empresa@example.com", address: clientFixture.units[0].address,
  })))
  await page.goto("/clientes/novo")
  await page.locator("#cnpj").fill("44277398000183")
  await expect(page.locator("#companyName")).toHaveValue("EMPRESA DEMONSTRAÇÃO")
  await page.locator("#primaryUnitCount").fill("1")
  await page.getByText("Cliente sem contrato", { exact: true }).click()
  await page.getByText("Receber notificações do sistema", { exact: true }).first().click()
  await page.locator("#clientType").click()
  await page.getByRole("option", { name: "Condomínio", exact: true }).click()
  await expect(page.getByLabel("CPF do Responsável *", { exact: true })).toBeVisible()
  await page.locator("#clientType").click()
  await page.getByRole("option", { name: "Empresa", exact: true }).click()
  await expect(page.getByLabel("CPF do Responsável (opcional)")).toHaveValue("")
  await screenshot(page, "01-empresa-cpf-opcional.png", info)
  const request = page.waitForRequest((item) => item.method() === "POST" && new URL(item.url()).pathname === "/api/v1/clients")
  await page.getByRole("button", { name: "Cadastrar Cliente" }).click()
  expect((await request).postDataJSON()).toMatchObject({ clientTypeId: "company", responsibleCpf: "", withoutContract: true })
  await expect(page).toHaveURL(/\/clientes$/)
})

test("atendimento anexa, reproduz e baixa um MP4", async ({ page }, info) => {
  test.skip(!evidence, "Este teste usa o vídeo de demonstração gerado no diretório de evidências.")
  const media = await readFile(join(evidence!, "video-teste.mp4"))
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format(new Date())
  const attachments: Array<{ fileName: string; documentUrl: string; mimeType: string; fileSize: number }> = []
  const schedule = () => ({ ...scheduleFixture, date, status: "in_progress", completionStartDate: date, completionStartTime: "08:00", naAttachments: attachments })
  await page.route("**/api/v1/schedules**", async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === "GET" && path.endsWith("/schedules")) return route.fulfill(send([schedule()]))
    if (request.method() === "POST" && path.endsWith(`/schedules/${scheduleFixture.id}/na`)) {
      expect(request.postDataBuffer()?.includes(media)).toBe(true)
      attachments.push({ fileName: "video-teste.mp4", documentUrl: "/api/v1/files/video-teste.mp4", mimeType: "video/mp4", fileSize: media.length })
      return route.fulfill(send(schedule()))
    }
    return route.fallback()
  })
  await page.route("**/api/v1/files/video-teste.mp4", (route) => route.fulfill({ contentType: "video/mp4", body: media }))
  await page.goto(`/agenda?date=${date}`)
  await page.getByRole("button", { name: /Condomínio E2E/ }).click()
  await page.getByTestId("schedule-attachment-file-input").setInputFiles({ name: "video-teste.mp4", mimeType: "video/mp4", buffer: media })
  await page.getByRole("button", { name: "Reproduzir video-teste.mp4" }).click()
  const video = page.locator("video")
  await expect(video).toBeVisible()
  await video.evaluate((element: HTMLVideoElement) => element.play())
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0)
  await video.evaluate((element: HTMLVideoElement) => element.pause())
  await screenshot(page, "03-video-no-atendimento.png", info)
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Baixar vídeo" }).click()
  expect((await download).suggestedFilename()).toBe("video-teste.mp4")
})

test("DepIA exibe o resultado da consulta FEPAM verificada no Mongo de teste", async ({ page }, info) => {
  test.skip(!evidence, "A consulta verificada é gerada pelo cenário local da API.")
  const rows: Array<{ condominio: string; cpf_cadastrado: boolean; senha_cadastrada: boolean }> =
    JSON.parse(await readFile(join(evidence!, "consulta-fepam.json"), "utf8"))
  const content = "### Condomínios com contrato ativo e pendências na FEPAM\n\n" +
    rows.map((row) => `- **${row.condominio}**: falta ${[
      !row.cpf_cadastrado && "CPF", !row.senha_cadastrada && "senha",
    ].filter(Boolean).join(" e ")}.`).join("\n")
  const now = new Date().toISOString()
  await page.route("**/api/v1/depai/chat", async (route) => {
    const question = route.request().postDataJSON().message
    expect(question).toContain("FEPAM")
    const message = { id: "fepam", role: "assistant", content, createdAt: now, artifacts: [] }
    return route.fulfill(send({
      message,
      conversation: {
        id: "fepam-demo", title: "Pendências da FEPAM", updatedAt: now,
        messages: [{ id: "question", role: "user", content: question, createdAt: now, artifacts: [] }, message],
      },
      contextUpdatedAt: now,
    }))
  })
  await page.goto("/depai")
  const composer = page.getByPlaceholder("Pergunte alguma coisa")
  await composer.fill("Quais condomínios com contrato ativo estão sem CPF ou senha da FEPAM?")
  await composer.press("Enter")
  await expect(page.getByText("Condomínio Alfa", { exact: true })).toBeVisible()
  await expect(page.getByText("Condomínio Centro", { exact: true })).toBeVisible()
  await screenshot(page, "02-pendencias-fepam.png", info)
})

async function contractDocx(marker: string) {
  const zip = new JSZip()
  zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>CONTRATO DE PRESTAÇÃO DE SERVIÇOS</w:t></w:r></w:p><w:p><w:r><w:t>${marker}</w:t></w:r></w:p><w:p><w:r><w:t xml:space="preserve">Limite de emergências: </w:t></w:r><w:r><w:t>{{limite</w:t></w:r><w:r><w:t>Emergencias}}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

for (const status of ["draft", "canceled"] as const) {
  test(`abre, salva e reabre o documento de contrato ${status}`, async ({ page }, info) => {
    test.setTimeout(90_000)
    const template = { id: "template-edits", name: "Modelo de contrato", kind: "contract", format: "docx", isActive: true, baseFileName: "modelo.docx", placeholders: [] }
    const note = "Cláusula revisada e salva no rascunho"
    const edit = "Alteração conferida após reabrir"
    const emergencyLimit = 7
    const emergencyUnlimited = status === "canceled"
    const expectedLimit = `Limite de emergências: ${emergencyUnlimited ? "ilimitado" : emergencyLimit}`
    let document = await contractDocx(note)
    let ready = status === "canceled"
    const record = () => ({
      ...contractFixture, status, templateId: template.id, templateName: template.name,
      firstDueDate: "2026-08-10",
      emergencyLimit,
      emergencyUnlimited,
      installments: [{ number: 1, dueDate: "2026-08-10", value: 350, status: "pending" }],
      firstVisitDate: "2026-07-01",
      documentUrl: "/api/v1/files/contrato-salvo.docx",
      documentFileName: "contrato-salvo.docx",
      internalStatus: ready ? "ready" : "filling",
      formDraft: ready ? {} : {
        emergencyLimit, emergencyUnlimited, selectedTemplateId: template.id, startDate: contractFixture.creationDate, firstDueDate: "2026-08-10",
        installmentsCountInput: "12", dueDayInput: "10", selectedUnitIds: contractFixture.unitIds,
        contractValue: 420000, services: contractFixture.services,
      },
    })
    let clicksignRequests = 0
    page.on("request", (request) => {
      if (request.method() !== "GET" && /\/clicksign\b/.test(request.url())) clicksignRequests++
    })
    await page.route("**/api/v1/**", async (route) => {
      const request = route.request()
      const path = new URL(request.url()).pathname
      if (path === "/api/v1/templates") return route.fulfill(send([template]))
      if (path === `/api/v1/contracts/${contractFixture.id}`) return route.fulfill(send(record()))
      if (path.endsWith("/contrato-salvo.docx")) return route.fulfill({ contentType: mime, body: document })
      if (path.endsWith("/base-file")) return route.fulfill({ contentType: mime, body: await contractDocx("Texto original do template") })
      if (path.endsWith("/preview")) return route.fulfill(send({
        contractNumber: contractFixture.contractNumber, renderedHtml: "<p>Modelo</p>",
        firstDueDate: "2026-08-10", endDate: "2027-07-28", downPayments: [],
      }))
      if (path.endsWith("/filling-draft") && request.method() === "PATCH") return route.fulfill(send(record()))
      const finalized = path.endsWith("/editor") && request.method() === "PATCH"
      const savedDraft = path.endsWith("/document") && request.method() === "POST"
      if (finalized || savedDraft) {
        const body = request.postDataBuffer()!
        const start = body.indexOf(Buffer.from([80, 75, 3, 4]))
        const end = body.lastIndexOf(Buffer.from([80, 75, 5, 6])) + 22
        expect(start).toBeGreaterThan(0)
        document = Buffer.from(body.subarray(start, end))
        const xml = await (await JSZip.loadAsync(document)).file("word/document.xml")!.async("string")
        expect(xml).toContain(edit)
        expect(xml.replace(/<[^>]+>/g, "")).toContain(expectedLimit)
        if (finalized) ready = true
        return route.fulfill(send(record()))
      }
      return route.fallback()
    })
    const url = `/contratos/${contractFixture.id}/editar`
    await page.goto(url)
    await page.getByRole("button", { name: ready ? "Editar documento" : "Avançar", exact: true }).first().click()
    const host = page.locator(".docx-template-editor-host:visible")
    await expect(host).toContainText(note, { timeout: 30_000 })
    await expect(host).toContainText(expectedLimit)
    await expect(host).not.toContainText("{{limiteEmergencias}}")
    const editor = host.locator("[contenteditable=true]").first()
    await editor.press("Control+End")
    await page.keyboard.press("Enter")
    await page.keyboard.insertText(edit)
    await expect(host).toContainText(edit)
    if (status === "draft") {
      const saved = page.waitForResponse((item) => item.url().includes("/document") && item.request().method() === "POST" && item.ok())
      await page.getByRole("button", { name: "Salvar Rascunho", exact: true }).click()
      await saved
      await expect(page).not.toHaveURL(/\/editar$/)
      await page.goto(url)
      await page.getByRole("button", { name: "Avançar", exact: true }).first().click()
      await expect(host).toContainText(edit, { timeout: 30_000 })
    }
    await page.getByRole("button", { name: "Voltar ao formulário" }).click()
    await page.getByRole("button", { name: ready ? "Editar documento" : "Avançar", exact: true }).first().click()
    await expect(host).toContainText(edit)
    await page.getByRole("button", { name: "Concluir e salvar" }).click()
    if (status === "canceled") {
      await expect(page.getByRole("alertdialog")).toContainText("Salvar alterações no contrato cancelado?")
      await screenshot(page, "08-contrato-cancelado.png", info)
    }
    const response = page.waitForResponse((item) => item.url().endsWith("/editor") && item.ok())
    await page.getByRole("alertdialog").getByRole("button", { name: /Salvar|Concluir/ }).click()
    await response
    expect(clicksignRequests).toBe(0)
    await page.goto(url)
    await page.getByRole("button", { name: "Editar documento", exact: true }).first().click()
    await expect(host).toContainText(edit, { timeout: 30_000 })
    if (status === "draft") await screenshot(page, "07-edicao-preservada.png", info)
  })
}
