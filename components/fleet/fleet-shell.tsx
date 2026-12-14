"use client"

import type { ReactNode } from "react"
import { usePathname } from "next/navigation"
import { Sidebar } from "@/components/dashboard/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { SelectionIndicatorContext } from "@/components/ui/selection-indicator-context"
import { FleetPageSkeleton } from "./fleet-loading"

export function FleetShell({ children }: { children: ReactNode }) {
  return <SelectionIndicatorContext.Provider value={false}><div className="flex min-h-screen bg-background"><div className="hidden lg:block"><Sidebar /></div>{children}</div></SelectionIndicatorContext.Provider>
}

export function FleetPageFallback() {
  const parts = usePathname().split("/")
  const section = ({ veiculos: "vehicles", rastreamento: "tracking", historico: "trips", solicitacoes: "requests", manutencoes: "maintenance", abastecimentos: "fuels", checklists: "checklists", relatorios: "reports", configuracoes: "settings", notificacoes: "notifications" } as Record<string, string>)[parts[2]] ?? "dashboard"
  return <main className="min-w-0 flex-1 px-3 pb-4 md:px-4 lg:ml-60 lg:px-5"><div aria-hidden="true" className="flex h-[68px] items-center justify-between gap-4"><Skeleton className="h-9 w-80 max-w-[70%] rounded-full" /><Skeleton className="size-9 rounded-full" /></div><div aria-hidden="true" className="my-4 space-y-2"><Skeleton className="h-8 w-48" /><Skeleton className="h-4 w-80 max-w-full" /></div><FleetPageSkeleton section={section} vehicleId={parts[3]} /></main>
}
