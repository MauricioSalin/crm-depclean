"use client"
import { useEffect, useRef, useState } from "react"
import { api } from "@/lib/api/client"
import { persistSession } from "@/lib/auth/session"
import type { LoginResponse } from "@/lib/auth/types"
import { Button } from "@/components/ui/button"
import { Loader2 } from "lucide-react"
export default function SsoPage() {
  const once = useRef(false)
  const [error, setError] = useState("")
  useEffect(() => {
    if (once.current) return
    once.current = true
    const params = new URLSearchParams(window.location.hash.slice(1))
    history.replaceState(null, "", "/sso")
    const target = params.get("target")
    const state = params.get("state")
    if (!state || state !== window.sessionStorage.getItem("depclean.portalState")) {
      setError("Este acesso não foi iniciado neste navegador. Entre novamente.")
      return
    }
    window.sessionStorage.removeItem("depclean.portalState")
    api
      .post<LoginResponse & { data: LoginResponse["data"] & { returnTo: string } }>("/auth/portal/exchange", {
        code: params.get("code"),
        target,
        state,
      })
      .then(({ data }) => {
        persistSession({ ...data.data, persistent: true })
        const next = data.data.returnTo
        window.location.replace(
          next?.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
            ? next
            : target === "frotas"
              ? "/frotas"
              : "/",
        )
      })
      .catch(() => setError("Acesso expirado ou indisponível. Entre novamente para continuar."))
  }, [])
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="space-y-4 text-center">
        {error ? (
          <>
            <p>{error}</p>
            <Button asChild>
              <a href="https://login.depcleanrs.com.br">Voltar ao login</a>
            </Button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto animate-spin text-primary" />
            <p>Preparando seu acesso…</p>
          </>
        )}
      </div>
    </main>
  )
}
