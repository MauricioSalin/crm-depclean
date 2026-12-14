import { api } from "@/lib/api/client"
import type { LoginResponse } from "@/lib/auth/types"
import { persistSession } from "@/lib/auth/session"

export type Portal = "condominios" | "frotas"
export function portalIsProduction() {
  return typeof window !== "undefined" && /(^|\.)depcleanrs\.com\.br$/.test(window.location.hostname)
}
export async function openPortal(target: Portal) {
  if (!portalIsProduction()) {
    window.location.assign(target === "frotas" ? "/frotas" : "/")
    return
  }
  let returnTo = new URLSearchParams(window.location.search).get("redirectTo") ?? undefined
  let state = new URLSearchParams(window.location.search).get("portalState")
  if (returnTo?.startsWith("/portal?")) {
    const nested = new URLSearchParams(returnTo.slice(8))
    state ??= nested.get("portalState")
    returnTo = nested.get("redirectTo") ?? undefined
  }
  if (!state) {
    const targetOrigin =
      target === "frotas" ? "https://frotas.depcleanrs.com.br" : "https://crm.depcleanrs.com.br"
    const start = new URL("/sso/start", targetOrigin)
    start.searchParams.set("target", target)
    start.searchParams.set("issuer", window.location.origin)
    if (returnTo) start.searchParams.set("returnTo", returnTo)
    window.location.assign(start.toString())
    return
  }
  const { data } = await api.post<{ success: true; data: { url: string } }>("/auth/portal/handoff", {
    target,
    returnTo,
    state,
  })
  window.location.assign(data.data.url)
}
export async function finishPortalLogin(response: LoginResponse, target: Portal, persistent: boolean) {
  if (target === "frotas" && !response.data.user.fleetAccess)
    throw new Error(
      "Seu usuário ainda não tem acesso ao Frotas. Solicite a liberação nas configurações do CRM.",
    )
  persistSession({ ...response.data, persistent })
  if (portalIsProduction()) return openPortal(target)
  const params = new URLSearchParams(window.location.search)
  const next = params.get("redirectTo")
  window.location.assign(
    target === "frotas"
      ? next?.startsWith("/frotas")
        ? next
        : "/frotas"
      : next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
        ? next
        : "/",
  )
}
