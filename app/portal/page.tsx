"use client"
import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { openPortal } from "@/lib/fleet-portal"
import { Button } from "@/components/ui/button"
export default function PortalPage() {
  const once = useRef(false),
    [error, setError] = useState("")
  useEffect(() => {
    if (once.current) return
    once.current = true
    void openPortal(
      new URLSearchParams(window.location.search).get("target") === "condominios" ? "condominios" : "frotas",
    ).catch(() => setError("Não foi possível abrir o portal. Verifique seu acesso ao Frotas."))
  }, [])
  return (
    <main className="grid min-h-screen place-items-center">
      <div className="space-y-4 text-center">
        <p>{error || "Abrindo seu portal…"}</p>
        {error && (
          <Button asChild>
            <Link href="/">Voltar</Link>
          </Button>
        )}
      </div>
    </main>
  )
}
