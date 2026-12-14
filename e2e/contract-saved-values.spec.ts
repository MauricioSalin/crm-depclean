import { expect, test } from "@playwright/test"
import { contractFixture, installApiMock } from "./support/api-mock"
import { installAuthenticatedSession } from "./support/session"

test.beforeEach(async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
})

test("edição conserva o vencimento salvo antes de gerar parcelas", async ({ page }) => {
  const contract = { ...contractFixture, status: "draft", firstDueDate: "2027-02-15T03:00:00.000Z", installments: [] }
  await page.route("**/api/v1/contracts/" + contract.id, route => route.fulfill({ json: { success: true, data: contract } }))
  await page.goto("/contratos/" + contract.id + "/editar")
  await expect(page.getByRole("button", { name: "Data da primeira parcela" })).toContainText("15/02/2027")
})

test("renovação com DOCX anterior permite gravar o novo rascunho", async ({ page }) => {
  const contract = { ...contractFixture, status: "closed", templateId: "modelo", documentTemplateId: "modelo", documentUrl: "/api/v1/files/anterior.docx" }
  await page.route("**/api/v1/contracts/" + contract.id, route => route.fulfill({ json: { success: true, data: contract } }))
  await page.route("**/api/v1/templates", route => route.fulfill({ json: { success: true, data: [{ id: "modelo", name: "Modelo", isActive: true, kind: "contract", format: "docx" }] } }))
  await page.route("**/api/v1/contracts/filling-draft", route => route.fulfill({ json: { success: true, data: { ...contract, id: "novo" } } }))
  await page.goto("/contratos/novo?renewFrom=" + contract.id)
  const value = page.locator("#contract-total-value")
  await expect(value).toHaveValue(/0,00/)
  await value.pressSequentially("635205")
  await expect(value).toHaveValue(/6\.352,05/)
  const posted = page.waitForRequest(req => req.method() === "POST" && req.url().endsWith("/contracts/filling-draft"), { timeout: 6000 })
  await page.getByRole("button", { name: "Salvar Rascunho" }).first().click()
  expect((await posted).postDataJSON().formData.contractValue).toBe(635205)
})
