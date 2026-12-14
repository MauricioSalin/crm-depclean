const { test } = require("node:test")
const assert = require("node:assert/strict")
const { readFileSync } = require("node:fs")
const vm = require("node:vm")

function worker(portal, windows = [], options = {}) {
  const handlers = {}, opened = [], deleted = []
  const self = {
    DEPCLEAN_PWA_PORTAL: portal,
    location: { origin: "https://depclean.test" },
    addEventListener: (name, handler) => { handlers[name] = handler },
    clients: { claim: async () => {}, matchAll: async () => windows, openWindow: async (url) => opened.push(url) },
  }
  const caches = { open: async () => { throw new Error("Storage unavailable") }, keys: async () => ["depclean-crm-assets-old", "depclean-frotas-assets-old"], delete: async (name) => deleted.push(name), ...options.caches }
  vm.runInNewContext(readFileSync("public/pwa-worker.js", "utf8"), { self, caches, URL, fetch: async () => "network-response" })
  return { handlers, opened, deleted }
}

for (const portal of ["crm", "frotas"]) {
  test(`${portal} push focuses only its own application and clears only its own old cache`, async () => {
    const navigated = []
    const windows = ["/notificacoes", "/frotas/notificacoes"].map((pathname) => ({ url: `https://depclean.test${pathname}`, postMessage() {}, async navigate(url) { navigated.push({ pathname, url }) }, async focus() {} }))
    const { handlers, deleted } = worker(portal, windows)
    let finished
    handlers.notificationclick({ notification: { close() {}, data: { notificationId: "event-1" } }, waitUntil: (promise) => { finished = promise } })
    await finished
    assert.equal(navigated.length, 1)
    assert.equal(navigated[0].pathname, portal === "frotas" ? "/frotas/notificacoes" : "/notificacoes")
    handlers.activate({ waitUntil: (promise) => { finished = promise } })
    await finished
    assert.deepEqual(deleted, [`depclean-${portal}-assets-old`])
    let intercepted = false
    for (const pathname of ["/api/v1/fleet/bootstrap", "/login", "/frotas/configuracoes", "/clientes"]) {
      handlers.fetch({ request: { method: "GET", url: `https://depclean.test${pathname}` }, respondWith: () => { intercepted = true } })
    }
    assert.equal(intercepted, false, "Authenticated data and HTML must never be stored in the PWA cache")
  })
}

test("fleet push opens a separate window when only the CRM is open", async () => {
  const { handlers, opened } = worker("frotas", [{ url: "https://depclean.test/clientes", async focus() { throw new Error("Must not focus CRM") } }])
  let finished
  handlers.notificationclick({ notification: { close() {}, data: { url: "/frotas/abastecimentos?registrar=1" } }, waitUntil: (promise) => { finished = promise } })
  await finished
  assert.deepEqual(opened, ["https://depclean.test/frotas/abastecimentos?registrar=1"])
})

test("unavailable cache storage falls back to the network without breaking application assets", async () => {
  const { handlers } = worker("frotas")
  let response
  handlers.fetch({ request: { method: "GET", url: "https://depclean.test/logo.png" }, respondWith: (promise) => { response = promise } })
  assert.equal(await response, "network-response")
})

for (const portal of ["crm", "frotas"]) {
  test(`${portal} never serves Next.js code from the PWA cache, including previously cached development chunks`, () => {
    let reads = 0, intercepted = 0
    const { handlers } = worker(portal, [], { caches: { open: async () => { reads++; return { match: async () => "obsolete-javascript" } } } })
    for (const pathname of [
      "/_next/static/chunks/app.js",
      "/_next/static/chunks/b4255_next_dist_compiled_react-dom_43aa9285._.js",
      "/_next/static/css/app.css",
      "/_next/static/production/chunks/123-abcdef.js",
    ]) handlers.fetch({ request: { method: "GET", url: `https://depclean.test${pathname}` }, respondWith: () => { intercepted++ } })
    assert.equal(reads, 0)
    assert.equal(intercepted, 0)
  })

  test(`${portal} activation removes its obsolete v1 cache and preserves the other PWA`, async () => {
    const { handlers, deleted } = worker(portal, [], { caches: { keys: async () => [
      "depclean-crm-assets-v1", "depclean-frotas-assets-v1", `depclean-${portal}-assets-v2`, "unrelated-cache",
    ] } })
    let finished
    handlers.activate({ waitUntil: promise => { finished = promise } })
    await finished
    assert.deepEqual(deleted, [`depclean-${portal}-assets-v1`])
  })
}
