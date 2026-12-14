"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetDate, fleetKm, fleetMoney, type FleetRecord } from "@/lib/api/fleet"
import { getStoredUser } from "@/lib/auth/session"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { FleetFile } from "./fleet-ui"

export function FleetTripFuels({ tripId }: { tripId: string }) {
  const userId = getStoredUser()?.id
  const query = useQuery({
    queryKey: ["fleet", "trip-fuels", userId, tripId],
    enabled: Boolean(userId),
    queryFn: async () => (await api.get<{ data: FleetRecord[] }>(`/fleet/trips/${encodeURIComponent(tripId)}/fuels`)).data.data,
    retry: false,
  })
  return <section className="min-w-0 space-y-3" aria-label="Abastecimentos deste uso">
    <h3 className="font-semibold">Abastecimentos</h3>
    {query.isPending ? <div role="status" aria-label="Carregando abastecimentos" className="space-y-2">
      <Skeleton className="h-24 w-full" /><span className="sr-only">Carregando abastecimentos.</span>
    </div> : query.isError ? <div role="alert" className="space-y-2 text-sm text-muted-foreground">
      <p>{getApiErrorMessage(query.error, "Não foi possível carregar os abastecimentos deste uso.")}</p>
      <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button>
    </div> : !query.data.length ? <p className="text-sm text-muted-foreground">Nenhum abastecimento registrado durante este uso.</p> : <>
      {query.data.map((fuel) => <article key={fuel.id} className="min-w-0 space-y-3 rounded-xl border p-4" aria-label={`Abastecimento de ${fleetDate(fuel.data.registeredAt ?? fuel.createdAt)}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">{fleetDate(fuel.data.registeredAt ?? fuel.createdAt)}</p>
          <p className="font-semibold">{fleetMoney(fuel.data.amount)}</p>
        </div>
        {fuel.data.locationName && <p className="break-words text-sm">{fuel.data.locationName}</p>}
        {fuel.data.odometer != null && <p className="text-sm text-muted-foreground">Quilometragem: {fleetKm(fuel.data.odometer)}</p>}
        {fuel.data.invoice && <div className="flex min-w-0 flex-wrap gap-2 [&>a]:h-auto [&>a]:max-w-full [&>a]:whitespace-normal [&>a]:break-all [&>a]:text-left [&>a>svg]:shrink-0"><FleetFile file={fuel.data.invoice} /></div>}
      </article>)}
      {query.data.length > 1 && <p className="text-right text-sm font-medium">Total: {fleetMoney(query.data.reduce((sum, fuel) => sum + fuel.data.amount, 0))}</p>}
    </>}
  </section>
}
