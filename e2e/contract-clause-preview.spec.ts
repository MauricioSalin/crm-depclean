import { expect, test } from "@playwright/test"
import { readFile } from "node:fs/promises"
import JSZip from "jszip"
import { contractFixture, installApiMock, serviceFixture } from "./support/api-mock"
import { docx, docxType } from "./support/contract-docx"
import { installAuthenticatedSession } from "./support/session"

for (const hasSavedFile of [false, true]) {
  test(`atualiza cláusulas de caixa e rede na prévia e no arquivo final com ${hasSavedFile ? "documento salvo" : "prévia em edição"}`, async ({ page }) => {
    test.setTimeout(180_000)
    await installAuthenticatedSession(page)
    await installApiMock(page)
    const template = {
      id: "clause-preview", kind: "contract", name: "Contrato condomínio", html: "",
      format: "docx", baseFileName: "modelo.docx", placeholders: [], isActive: true,
    }
    const services = [
      { ...serviceFixture, id: "rede", name: "Limpeza de rede", clauses: ["Rede original."] },
      { ...serviceFixture, id: "caixa", name: "Limpeza de caixa d’água", clauses: ["Caixa original."] },
    ]
    const savedUrl = "/api/v1/files/contracts/contrato.docx"
    const contract = {
      ...contractFixture, status: "canceled", templateId: template.id, documentTemplateId: template.id,
      documentUrl: hasSavedFile ? savedUrl : undefined, firstDueDate: contractFixture.firstVisitDate,
      recurrenceServiceTypeId: services[0].id,
      services: services.map((s) => ({ ...contractFixture.services[0], id: "item-" + s.id, serviceTypeId: s.id, clauses: s.clauses })),
    }
    const templateFile = process.env.E2E_CONTRACT_TEMPLATE_DOCX
      ? await readFile(process.env.E2E_CONTRACT_TEMPLATE_DOCX)
      : await docx("{{services.sectionsHtml}}")
    const savedFile = await docx("Rede original. Caixa original. Observação manual.")
    const endpoint = "/api/v1/contracts/" + contract.id
    let storedFile: Buffer | undefined
    let storedServices: { serviceTypeId: string; clauses: string[] }[] = []
    await page.route("**/api/v1/**", async (route) => {
      const req = route.request()
      const path = new URL(req.url()).pathname
      const send = (data: unknown) => route.fulfill({ json: { success: true, data } })
      if (path === endpoint + "/editor" && req.method() === "PATCH") {
        const multipart = await new Response(new Uint8Array(req.postDataBuffer()!), {
          headers: { "Content-Type": req.headers()["content-type"] },
        }).formData()
        storedServices = JSON.parse(String(multipart.get("payload"))).services
        storedFile = Buffer.from(await (multipart.get("file") as File).arrayBuffer())
        return send(contract)
      }
      if (path === endpoint) {
        expect(req.method()).toBe("GET")
        return send(contract)
      }
      if (path === endpoint + "/preview") return send(contract)
      if (path === "/api/v1/services") return send(services)
      if (path === "/api/v1/templates") return send([template])
      if (path === savedUrl) return route.fulfill({ contentType: docxType, body: savedFile })
      if (path.endsWith("/templates/" + template.id + "/base-file")) {
        return route.fulfill({ contentType: docxType, body: templateFile })
      }
      return route.fallback()
    })

    await page.goto("/contratos/" + contract.id + "/editar")
    const openDocument = page.getByRole("button", { name: "Editar documento", exact: true }).first()
    await openDocument.click()
    const preview = page.locator("[data-preview-render-key]")
    await page.getByRole("tab", { name: "Prévia" }).click()
    await expect(preview).toContainText("Caixa original.", { timeout: 45_000 })
    await expect(preview).toContainText("Rede original.")
    if (hasSavedFile) await expect(preview).toContainText("Observação manual.")
    await page.getByRole("button", { name: "Voltar ao formulário" }).click()

    const dialog = page.getByRole("dialog")
    const newClauses = ["Inspeção dos ramais após a limpeza.", "Higienização dos dois reservatórios."]
    for (const [i, service] of services.entries()) {
      await page.getByRole("row").filter({ hasText: service.name }).getByTitle("Editar cláusulas do serviço").click()
      await dialog.getByPlaceholder("Cláusula 1").fill(newClauses[i])
      await dialog.getByRole("button", { name: "Concluir" }).click()
    }
    await openDocument.click()
    const confirm = page.getByRole("alertdialog")
    await expect(confirm).toContainText("Gerar documento com os dados atuais?")
    await confirm.getByRole("button", { name: "Voltar", exact: true }).click()
    expect(storedFile).toBeUndefined()
    await openDocument.click()
    await confirm.getByRole("button", { name: "Gerar nova prévia" }).click()
    await page.getByRole("tab", { name: "Prévia" }).click()
    for (const [i, service] of services.entries()) {
      await expect(preview).toContainText(newClauses[i], { timeout: 45_000 })
      await expect(preview).not.toContainText(service.clauses[0])
    }
    await page.getByRole("button", { name: "Concluir e salvar" }).click()
    await confirm.getByRole("button", { name: /^(Salvar|Salvar alterações)$/ }).click()
    await expect.poll(() => Boolean(storedFile), { timeout: 30_000 }).toBe(true)
    const zip = await JSZip.loadAsync(storedFile!)
    const xml = await zip.file("word/document.xml")!.async("string")
    const text = xml.replace(/<[^>]+>/g, "")
    for (const [i, service] of services.entries()) {
      expect(storedServices.find((s) => s.serviceTypeId === service.id)?.clauses).toEqual([newClauses[i]])
      expect(text).toContain(newClauses[i])
      expect(text).not.toContain(service.clauses[0])
    }
  })
}
