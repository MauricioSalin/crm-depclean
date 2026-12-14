import { expect, test } from "@playwright/test"

const local = process.env.E2E_LOCAL_CRUD === "1"
test.skip(!local, "Requer a API local com dados descartáveis e conta de QA.")

test("serviço cadastrado e editado pela interface persiste na API e pode ser excluído", async ({ page, baseURL }) => {
  test.setTimeout(90_000)
  expect(new URL(baseURL!).hostname).toBe("127.0.0.1")
  const api = "http://127.0.0.1:3333/api/v1"
  const name = "QA ciclo de serviço " + crypto.randomUUID()
  await page.goto("/login")
  await page.getByLabel("E-mail ou CPF").first().fill(process.env.E2E_LIVE_EMAIL!)
  await page.getByRole("button", { name: "Avançar" }).click()
  await page.getByRole("textbox", { name: "Senha" }).fill(process.env.E2E_LIVE_PASSWORD!)
  await page.getByRole("button", { name: "Entrar" }).click()
  await expect(page).not.toHaveURL(/\/login/)
  const token = await page.evaluate(() => localStorage.getItem("depclean.accessToken"))
  const headers = { Authorization: "Bearer " + token }
  let id: string | undefined
  try {
    await page.goto("/servicos/novo")
    await page.getByLabel("Nome do Serviço").fill(name)
    const created = page.waitForResponse(r => r.url() === api + "/services" && r.request().method() === "POST")
    await page.getByRole("button", { name: "Cadastrar Serviço" }).click()
    const response = await created
    expect(response.ok()).toBeTruthy()
    id = (await response.json()).data.id
    expect(id).toBeTruthy()
    await page.goto("/servicos/" + id + "/editar")
    await expect(page.getByLabel("Nome do Serviço")).toHaveValue(name)
    await page.getByLabel("Descrição").fill("Descrição verificada após reabrir")
    await page.getByRole("button", { name: "Salvar Alterações" }).click()
    await expect(page).toHaveURL(/\/servicos$/)
    await page.goto("/servicos/" + id + "/editar")
    await expect(page.getByLabel("Descrição")).toHaveValue("Descrição verificada após reabrir")
    await page.goto("/servicos?q=" + encodeURIComponent(name))
    const row = page.locator("tr").filter({ hasText: name })
    await row.getByRole("button", { name: "Ações do serviço" }).click()
    await page.getByRole("menuitem", { name: "Excluir" }).click()
    const deleted = page.waitForResponse(r => r.url() === api + "/services/" + id && r.request().method() === "DELETE")
    await page.getByRole("button", { name: "Excluir", exact: true }).click()
    expect((await deleted).ok()).toBeTruthy()
    await expect(row).toHaveCount(0)
    expect((await page.request.get(api + "/services/" + id, { headers })).status()).toBe(404)
  } finally {
    if (id) {
      const read = await page.request.get(api + "/services/" + id, { headers })
      if (read.ok() && (await read.json()).data.name === name) {
        expect((await page.request.delete(api + "/services/" + id, { headers })).ok()).toBeTruthy()
      }
    }
  }
})
