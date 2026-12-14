import { FleetApp } from "@/components/fleet/fleet-app"
import { FleetPageFallback } from "@/components/fleet/fleet-shell"
import { Suspense } from "react"
import { redirect } from "next/navigation"
export default async function FleetPage({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params
  if (path?.length === 1 && path[0] === "alertas") redirect("/frotas/configuracoes?tab=alerts")
  if (path?.length === 1 && path[0] === "tipos-manutencao")
    redirect("/frotas/configuracoes?tab=maintenance_types")
  return (
    <Suspense fallback={<FleetPageFallback />}>
      <FleetApp />
    </Suspense>
  )
}
