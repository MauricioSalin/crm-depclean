import { expect, test } from "@playwright/test"

for (const width of [1920, 1440, 1024, 390, 320]) {
  test(`login troca cenários e mantém fundo responsivo e formulário centralizado em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width >= 1024 ? 900 : 844 })
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.goto("/login?portal=frotas")
    const background = page.getByTestId("login-background")
    const overlay = page.getByTestId("login-overlay")
    const identifier = page.getByLabel("E-mail ou CPF", { exact: true })
    await identifier.fill("motorista@depclean.test")
    for (const [portal, tab] of [["frotas", "Frotas"], ["condominios", "Condomínios"], ["frotas", "Frotas"]]) {
      await page.getByRole("tab", { name: tab, exact: true }).click()
      await expect(background).toHaveAttribute("data-portal", portal)
      await expect(identifier).toHaveValue("motorista@depclean.test")
      const loaded = await background.evaluate(async (element) => {
        const layers = Array.from(element.children).filter((child) => (child as HTMLElement).style.opacity === "1")
        const active = layers[0] as HTMLElement
        const image = new Image()
        image.src = active.style.backgroundImage.slice(5, -2)
        await image.decode()
        return { count: layers.length, source: new URL(image.src).pathname, width: image.naturalWidth }
      })
      expect(loaded).toEqual({ count: 1, source: portal === "frotas" ? "/login/depclean-mundo-frotas-8adf7058046a.webp" : "/login/depclean-mundo-condominios-4d6990a69e00.webp", width: 3840 })
      const activeScenery = background.locator(`[data-login-scenery='${portal}']`)
      await expect(activeScenery).toHaveCSS("opacity", "1")
      await expect(overlay).toHaveCSS("border-top-left-radius", "0px")
      await expect(overlay).toHaveCSS("background-color", "rgb(0, 0, 0)")
      await expect(overlay).toHaveCSS("opacity", "0.35")
      await expect(overlay).toHaveCSS("backdrop-filter", "none")
      await expect(activeScenery).toHaveCSS("filter", "none")
      await expect(page.locator('[data-slot="card"]')).toHaveCSS("backdrop-filter", "none")
      expect(await overlay.boundingBox()).toEqual(await background.boundingBox())
      if (width >= 1024) {
        const scenery = await activeScenery.boundingBox()
        expect(scenery!.x).toBeLessThanOrEqual(0)
        expect(scenery!.x + scenery!.width).toBeGreaterThanOrEqual(width)
      } else {
        const scenery = await background.evaluate((element) => {
          const active = Array.from(element.children).find((child) => (child as HTMLElement).style.opacity === "1")!
          const style = getComputedStyle(active)
          const bounds = active.getBoundingClientRect()
          return { filter: style.filter, scale: new DOMMatrixReadOnly(style.transform).a, coversScreen: bounds.top < 0 && bounds.left < 0 && bounds.bottom > innerHeight && bounds.right > innerWidth }
        })
        expect(scenery.filter).toBe("none")
        expect(scenery.scale).toBeGreaterThan(1)
        expect(scenery.coversScreen).toBe(true)
      }
      const form = page.locator("main form").first()
      const bounds = (await form.boundingBox())!
      expect(bounds.x).toBeGreaterThanOrEqual(0)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(width)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expect(page.getByRole("button", { name: "Avançar", exact: true })).toBeVisible()
      await expect(page.getByRole("heading", { name: /Bem-vindo/ })).toHaveCount(0)
      await expect(page.getByRole("img", { name: "Depclean", exact: true })).toHaveCount(2)
      await expect(page.getByText("Caso ainda não possua uma conta", { exact: false })).toHaveCount(0)
      const card = (await page.locator('[data-slot="card"]').boundingBox())!
      const logo = page.getByTestId("login-logo")
      await expect(logo).toBeVisible()
      await expect.poll(() => logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true)
      const logoBounds = (await logo.boundingBox())!
      expect(Math.abs(logoBounds.x + logoBounds.width / 2 - width / 2)).toBeLessThan(2)
      expect(logoBounds.y).toBeGreaterThan(card.y)
      const tabs = (await page.getByRole("tablist").boundingBox())!
      expect(logoBounds.y + logoBounds.height).toBeLessThan(tabs.y)
      await expect(page.locator('[data-slot="card"]').getByTestId("login-logo")).toBeVisible()
      expect(Math.abs(card.x + card.width / 2 - width / 2)).toBeLessThan(2)
      expect(Math.abs(card.y + card.height / 2 - (width >= 1024 ? 450 : 426))).toBeLessThan(2)
      await page.screenshot({ path: `test-results/login-${portal}-black-overlay-${width}.png`, animations: "disabled" })
    }
    expect(errors).toEqual([])
  })
}

for (const width of [1440, 390]) {
  test(`login faz transição suave entre mundos e respeita movimento reduzido em ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto("/login?portal=frotas")
    const scenery = page.getByTestId("login-background").locator("[data-login-scenery='condominios']")
    await expect(scenery).toHaveCSS("opacity", "0")
    await expect(scenery).toHaveCSS("transition-property", "opacity")
    await page.getByRole("tab", { name: "Condomínios", exact: true }).click()
    const transition = await scenery.evaluate((element) => {
      const animation = element.getAnimations().find((entry) => entry instanceof CSSTransition)
      return animation ? { duration: animation.effect!.getTiming().duration, property: (animation as CSSTransition).transitionProperty } : null
    })
    expect(transition).toEqual({ duration: 720, property: "opacity" })
    await expect(scenery).toHaveCSS("opacity", "1")
    await page.emulateMedia({ reducedMotion: "reduce" })
    await expect(scenery).toHaveCSS("transition-duration", "0s")
    await page.getByRole("tab", { name: "Frotas", exact: true }).click()
    await expect(scenery).toHaveCSS("opacity", "0")
    expect(await scenery.evaluate((element) => element.getAnimations().length)).toBe(0)
  })
}
