import { expect, test } from "@playwright/test"
import { clientFixture, installApiMock, scheduleFixture, serviceFixture } from "./support/api-mock"
import { docx, docxType } from "./support/contract-docx"
import { installAuthenticatedSession } from "./support/session"

test("preserva as linhas das observações do atendimento e da prévia do certificado", async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  const serviceReport = "Reservatório inferior concluído.\n\nAguardar acesso ao bloco B."
  const certificateNotes = "Bloco A liberado.\n\nBloco B pendente."
  const template = { id: "cert-notas", kind: "certificate", format: "docx", isActive: true, baseFileName: "cert.docx", name: "Certificado" }
  const templateFile = await docx("{{certificate.observations}}")
  await page.route("**/api/v1/templates?**", route => route.fulfill({ json: { success: true, data: [template] } }))
  await page.route("**/templates/cert-notas/base-file", route => route.fulfill({ contentType: docxType, body: templateFile }))
  await page.route("**/certificates/schedule-e2e/context*", route => route.fulfill({ json: { success: true, data: {
    schedule: { ...scheduleFixture, certificateTemplateId: template.id, serviceReport },
    client: clientFixture, service: serviceFixture, unit: { name: "Bloco A", address: "Rua dos Testes" },
    variables: { certificate: { observations: certificateNotes } },
  } } }))
  await page.goto("/certificados/schedule-e2e")
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    expect(await page.getByText(serviceReport).innerText()).toBe(serviceReport)
  }
  await page.getByRole("tab", { name: "Prévia" }).click()
  const preview = page.locator("[data-preview-render-key]")
  await expect(preview).toContainText("Bloco B pendente.", { timeout: 30000 })
  expect(await preview.innerText()).toContain(certificateNotes)
})
