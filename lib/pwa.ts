export type PwaPortal = "crm" | "frotas"

export function pwaConfig(portal: PwaPortal) {
  return portal === "frotas"
    ? { portal, name: "Depclean Frotas", manifest: "/frotas/manifest.webmanifest", worker: "/frotas/sw.js", scope: "/frotas", notifications: "/frotas/notificacoes" }
    : { portal, name: "Depclean CRM", manifest: "/manifest.webmanifest", worker: "/sw.js", scope: "/", notifications: "/notificacoes" }
}

export function portalFromUrl(url: URL): PwaPortal {
  return url.hostname.startsWith("frotas.") || url.pathname === "/frotas" || url.pathname.startsWith("/frotas/") || url.pathname === "/login" && (url.searchParams.get("portal") === "frotas" || url.searchParams.get("redirectTo")?.startsWith("/frotas")) ? "frotas" : "crm"
}

export function currentPwaConfig() {
  const selected = document.documentElement.dataset.depcleanPortal
  return pwaConfig(selected === "frotas" || selected === "crm" ? selected : portalFromUrl(new URL(window.location.href)))
}

export async function pwaRegistration() {
  const config = currentPwaConfig()
  const existing = await navigator.serviceWorker.getRegistration(config.scope)
  const registration = existing?.scope === new URL(config.scope, window.location.origin).href && existing.active?.scriptURL === new URL(config.worker, window.location.origin).href
    ? existing : await navigator.serviceWorker.register(config.worker, { scope: config.scope, updateViaCache: "none" })
  // Reusing an active registration must still check for a new application worker.
  if (registration === existing) void registration.update().catch(() => undefined)
  if (registration.active) return registration
  const worker = registration.installing ?? registration.waiting
  if (!worker) throw new Error("Aplicativo ainda não está pronto para notificações.")
  await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => { worker.removeEventListener("statechange", check); reject(new Error("O aplicativo está atualizando. Tente novamente.")) }, 15000)
    function check() {
      if (worker!.state === "activated") { window.clearTimeout(timeout); worker!.removeEventListener("statechange", check); resolve() }
      else if (worker!.state === "redundant") { window.clearTimeout(timeout); worker!.removeEventListener("statechange", check); reject(new Error("Não foi possível preparar o aplicativo.")) }
    }
    worker.addEventListener("statechange", check)
    check()
  })
  return registration
}
