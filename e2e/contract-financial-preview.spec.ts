import { expect, test } from "@playwright/test"
import JSZip from "jszip"
import { contractFixture, installApiMock } from "./support/api-mock"
import { installAuthenticatedSession } from "./support/session"

const docxType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

async function docx(text: string) {
  const zip = new JSZip()
  zip.file("[Content_Types].xml", '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
  zip.file("_rels/.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
  zip.file("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>' + text + '</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>')
  return zip.generateAsync({ type: "nodebuffer" })
}

test("envia alterações de valor para revisão e gera prévia com o valor e as parcelas atuais", async ({ page }) => {
  test.setTimeout(90_000)
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const template = {
    id: "financial-preview", kind: "contract", name: "Contrato padrão", html: "", format: "docx",
    baseFileName: "modelo.docx", placeholders: [], isActive: true,
  }
  const contract = {
    ...contractFixture, status: "canceled", templateId: template.id, documentTemplateId: template.id,
    documentUrl: "/api/v1/files/contracts/salvo.docx", documentFileName: "salvo.docx", totalValue: 13_681.2,
    firstDueDate: contractFixture.firstVisitDate,
    installments: [{ number: 1, value: 1_140.1, dueDate: contractFixture.firstVisitDate }],
  }
  const savedDocument = await docx("Total: R$ 13.681,20. Cláusula editada no contrato.")
  const templateDocument = await docx("Total: {{contract.totalValue}}. Parcela: {{contract.installmentValue}}.")
  let updates = 0
  let savedReads = 0
  await page.route("**/api/v1/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname
    const data = (value: unknown) => route.fulfill({ json: { success: true, data: value } })
    if (pathname === "/api/v1/contracts/" + contract.id) {
      if (route.request().method() !== "GET") updates++
      return data(contract)
    }
    if (pathname.endsWith("/contracts/" + contract.id + "/preview")) {
      const payload = route.request().postDataJSON()
      return data({ contractNumber: contract.contractNumber, renderedHtml: "", totalValue: payload.totalValue, endDate: contract.endDate, firstDueDate: payload.firstDueDate })
    }
    if (pathname === "/api/v1/templates") return data([template])
    if (pathname === contract.documentUrl) {
      savedReads++
      return route.fulfill({ contentType: docxType, body: savedDocument })
    }
    if (pathname.endsWith("/templates/" + template.id + "/base-file")) {
      return route.fulfill({ contentType: docxType, body: templateDocument })
    }
    return route.fallback()
  })
  await page.goto("/contratos/" + contract.id + "/editar")
  const value = page.locator("#contract-total-value")
  await expect(value).toHaveValue(/13\.681,20/)
  await page.getByRole("button", { name: "Editar documento", exact: true }).first().click()
  await expect(page.getByRole("button", { name: "Gerar pelo modelo" })).toBeVisible()
  await page.getByRole("tab", { name: "Prévia" }).click()
  const preview = page.locator("[data-preview-render-key]")
  await expect(preview).toContainText("Cláusula editada no contrato.", { timeout: 30_000 })
  await page.getByRole("button", { name: "Voltar ao formulário" }).click()
  await value.evaluate((input) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData("text/plain", "635205")
    input.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true }))
  })
  await expect(value).toHaveValue(/6\.352,05/)
  await page.getByRole("button", { name: "Salvar", exact: true }).first().click()
  await expect(page.getByRole("alertdialog")).toContainText("Gerar documento com os dados atuais?")
  expect(updates).toBe(0)
  await page.getByRole("button", { name: "Gerar nova prévia" }).click()
  await page.getByRole("tab", { name: "Prévia" }).click()
  await expect(preview).toContainText(/R\$\s*6\.352,05/, { timeout: 30_000 })
  await expect(preview).toContainText(/R\$\s*529,34/)
  await expect(preview).not.toContainText("13.681,20")
  expect(savedReads).toBe(1)
  expect(updates).toBe(0)
})
