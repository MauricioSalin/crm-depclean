"use client"
import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { api } from "@/lib/api/client"
import { getStoredUser } from "@/lib/auth/session"
import { getApiErrorMessage } from "@/lib/api/errors"
import { Button } from "@/components/ui/button"
import { FleetSkeleton } from "./fleet-loading"
import type { FleetVehicle } from "@/lib/api/fleet"
import { vehicleVisualUrl } from "@/lib/fleet-vehicle-visuals"
import type { TrackPoint } from "./fleet-map"
const FleetMap = dynamic(() => import("./fleet-map").then((module) => module.FleetMap), { ssr: false, loading: () => <FleetSkeleton name="mapa do percurso" variant="map" /> })
const emptyPoints: TrackPoint[] = []
export function FleetTripRoute({ tripId, vehicle, typeName, active = false, compact = false }: { tripId: string; vehicle?: FleetVehicle; typeName?: string; active?: boolean; compact?: boolean }) {
  const userId = getStoredUser()?.id
  const query = useQuery({ queryKey: ["fleet", "trip-route", userId, tripId, active ? "active" : "completed"], enabled: Boolean(userId), queryFn: async () => (await api.get<{ data: { points: TrackPoint[]; source: string; partial?: boolean; sampled?: boolean } }>(`/fleet/trips/${encodeURIComponent(tripId)}/route`)).data.data, staleTime: active ? 30000 : Infinity, refetchInterval: active ? 60000 : false, retry: false })
  const points = query.data?.points ?? emptyPoints
  const routePoints = useMemo(() => {
  const last = points.at(-1)
  const previous = last && points.slice(0, -1).findLast((point) => point.latitude !== last.latitude || point.longitude !== last.longitude)
  const radians = Math.PI / 180
  const heading = previous && last ? (Math.atan2(
    Math.sin((last.longitude - previous.longitude) * radians) * Math.cos(last.latitude * radians),
    Math.cos(previous.latitude * radians) * Math.sin(last.latitude * radians) - Math.sin(previous.latitude * radians) * Math.cos(last.latitude * radians) * Math.cos((last.longitude - previous.longitude) * radians),
  ) / radians + 360) % 360 : null
  return points.map((point, index) => index === 0 || index === points.length - 1 ? {
    ...point, id: `${tripId}-${index === 0 ? "departure" : "return"}`, markerLabel: active && index === points.length - 1 ? "Atual" : index === 0 ? "Saída" : "Retorno", iconUrl: vehicleVisualUrl(vehicle, typeName, "top") ?? vehicleVisualUrl(undefined, "Carro", "top"), heading: point.heading ?? (index === points.length - 1 ? heading : null),
  } : point)
  }, [points, tripId, active, vehicle, typeName])
  return <section className="min-w-0 space-y-3"><h3 className={compact ? "text-sm font-medium" : "font-semibold"}>{active ? "Percurso do uso atual" : "Percurso deste uso"}</h3>
    {query.isPending ? <FleetSkeleton name="percurso" variant="map" className={compact ? "h-52" : undefined} /> : query.isError && !query.data ? <div role="alert" className="space-y-2 text-sm text-muted-foreground"><p>{getApiErrorMessage(query.error, "Não foi possível consultar o percurso.")}</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div> : points.length < (active ? 1 : 2) ? <div className={`grid place-content-center rounded-xl border bg-muted/20 p-4 text-center text-sm text-muted-foreground ${compact ? "h-52" : ""}`}>{active ? "Aguardando pontos do rastreador para mostrar o percurso." : "Não há pontos de GPS suficientes para desenhar este percurso."}</div> : <>
      <FleetMap points={routePoints} route compact={compact} follow={active} title={active ? "Mapa do percurso do uso atual" : "Mapa do percurso entre check-in e checkout"} />
      {query.isError && <p role="status" className="text-xs text-muted-foreground">Não foi possível atualizar o percurso. Exibindo a última consulta.</p>}
      {(query.data?.partial || query.data?.sampled) && <p className="text-xs text-muted-foreground">Percurso exibido com pontos resumidos{query.data.partial ? " e cobertura parcial" : ""}.</p>}
    </>}
  </section>
}
