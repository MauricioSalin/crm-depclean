"use client"
import { useEffect, useRef, useState } from "react"
export default function StartPortalSession() {
  const once = useRef(false),
    [error, setError] = useState("")
  useEffect(() => {
    if (once.current) return
    once.current = true
    const params = new URLSearchParams(window.location.search),
      issuer = params.get("issuer"),
      target = params.get("target")
    if (
      !issuer ||
      ![
        "https://login.depcleanrs.com.br",
        "https://crm.depcleanrs.com.br",
        "https://frotas.depcleanrs.com.br",
      ].includes(issuer) ||
      !["frotas", "condominios"].includes(target ?? "")
    ) {
      setError("Origem de acesso inválida.")
      return
    }
    const state = Array.from(crypto.getRandomValues(new Uint8Array(32)))
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
    window.sessionStorage.setItem("depclean.portalState", state)
    const url = new URL("/portal", issuer)
    url.searchParams.set("target", target!)
    url.searchParams.set("portalState", state)
    if (params.get("returnTo")) url.searchParams.set("redirectTo", params.get("returnTo")!)
    window.location.replace(url.toString())
  }, [])
  return (
    <main className="grid min-h-screen place-items-center">
      <p>{error || "Preparando acesso ao portal…"}</p>
    </main>
  )
}
