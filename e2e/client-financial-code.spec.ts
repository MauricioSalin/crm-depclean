import { expect, test, type Page } from "@playwright/test"

import { clientFixture, clientTypeFixture, installApiMock } from "./support/api-mock"
import { installAuthenticatedSession } from "./support/session"

test.beforeEach(async ({ page }) => {
  await installAuthenticatedSession(page)
  await installApiMock(page)
  await page.route("**/api/v1/clients/catalog/types", async (route) => {
    await route.fulfill({
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({ success: true, data: [{ ...clientTypeFixture, contractSignerRole: "owner" }] }),
    })
  })
  await page.route("**/api/v1/clients/cnpj/**", async (route) => {
    await route.fulfill({
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({ success: true, data: {
        companyName: "Empresa Nova",
        responsibleName: "Maria Responsável",
        phone: "51999999999",
        email: "empresa@example.com",
        address: clientFixture.units[0].address,
      } }),
    })
  })
})

async function fillRequiredFields(page: Page) {
  await page.goto("/clientes/novo")
  await page.locator("#cnpj").fill("44277398000183")
  await expect(page.locator("#companyName")).toHaveValue("EMPRESA NOVA")
  await page.locator("#clientType").click()
  await page.getByRole("option", { name: "Condomínio", exact: true }).click()
  await page.locator("#responsibleCpf").fill("52998224725")
  await page.locator("#primaryUnitCount").fill("1")
  await page.getByText("Receber notificações do sistema", { exact: true }).first().click()
}

test("cadastro deixa o código para a assinatura e não o envia à API", async ({ page }) => {
  await fillRequiredFields(page)
  await expect(page.getByLabel("Código", { exact: true })).toBeDisabled()
  await expect(page.getByText("O código é atribuído após a última assinatura do contrato.")).toBeVisible()
  const requestPromise = page.waitForRequest((request) =>
    request.method() === "POST" && new URL(request.url()).pathname === "/api/v1/clients",
  )
  await page.getByRole("button", { name: "Cadastrar Cliente", exact: true }).click()
  expect((await requestPromise).postDataJSON()).not.toHaveProperty("financialCode")
  await expect(page).toHaveURL(/\/clientes$/)
})

test("cadastro avulso também não reserva código", async ({ page }) => {
  await page.goto("/clientes/novo")
  await page.getByText("Cliente sem contrato", { exact: true }).click()
  await expect(page.getByLabel("Código", { exact: true })).toBeDisabled()
  await expect(page.getByText("Clientes sem contrato não recebem código.")).toBeVisible()
})
