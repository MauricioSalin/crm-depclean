"use client"

import { useMemo, useState } from "react"
import dynamic from "next/dynamic"
import { LocateFixed, Truck } from "lucide-react"
import { fleetDate, fleetKm, type FleetData } from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { FilterSearchInput } from "@/components/ui/filter-search-input"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { FleetStatus } from "./fleet-ui"
import { FleetLoadBoundary, FleetSkeleton } from "./fleet-loading"
import { vehicleVisualUrl } from "@/lib/fleet-vehicle-visuals"
import { FleetVehicleImage } from "./fleet-vehicle-image"
import { useMobileFiltersOpen } from "@/lib/hooks/use-mobile-filters"
import type { TrackPoint } from "./fleet-map"

const FleetMap = dynamic(() => import("./fleet-map").then((module) => module.FleetMap), { ssr: false, loading: () => <FleetSkeleton name="mapa da frota" variant="map" className="h-full" /> })

type TelemetryState = { isPending: boolean; isFetching: boolean; isError: boolean; data?: unknown; refetch: () => unknown }

export function FleetTracking({ data, telemetryState }: { data: FleetData; telemetryState: TelemetryState }) {
  const [search, setSearch] = useState("")
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>()
  const mobileFiltersOpen = useMobileFiltersOpen()
  const points = useMemo<TrackPoint[]>(() => data.vehicles.flatMap((vehicle) => {
    const telemetry = vehicle.telemetry
    if (telemetry?.latitude == null || telemetry.longitude == null) return []
    return [{
      id: vehicle.id, latitude: telemetry.latitude, longitude: telemetry.longitude, title: vehicle.plate,
      heading: telemetry.heading,
      iconUrl: vehicleVisualUrl(vehicle, data.types.find((type) => type.id === vehicle.typeId)?.name, "top"),
      subtitle: vehicle.model, href: `/frotas/veiculos/${encodeURIComponent(vehicle.id)}`,
      details: [
        { label: "Sinal", value: telemetry.fresh ? "Sinal recente" : "Última posição" },
        { label: "Motorista", value: vehicle.activeTrip?.driverName || "Sem uso ativo" },
        { label: "Ignição", value: telemetry.ignition == null ? "Sem informação" : telemetry.ignition ? "Ligada" : "Desligada" },
        { label: "Velocidade", value: telemetry.speed == null ? "Sem leitura" : `${telemetry.speed.toLocaleString("pt-BR")} km/h` },
        { label: "Quilometragem", value: fleetKm(telemetry.odometer) },
        { label: "Última atualização", value: fleetDate(telemetry.observedAt) },
      ],
    }]
  }), [data.vehicles, data.types])
  const activePoint = points.find((point) => point.id === selectedVehicleId)
  const mapPoints = selectedVehicleId ? activePoint ? [activePoint] : [] : points
  const visibleVehicles = data.vehicles.filter((vehicle) => `${vehicle.plate} ${vehicle.model} ${vehicle.activeTrip?.driverName ?? ""}`.toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")))

  return <div className="flex min-h-0 flex-1 flex-col gap-4">
    <div data-testid="tracking-filters" className={`${mobileFiltersOpen ? "grid" : "hidden"} -m-1 shrink-0 gap-2 p-1 sm:flex sm:items-center`}>
      <FilterSearchInput wrapperClassName="sm:w-80 sm:flex-none" placeholder="Buscar veículo ou motorista" aria-label="Buscar veículo no rastreamento" value={search} onValueChange={setSearch} />
    </div>
    <div data-testid="fleet-tracking" className="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-5">
    <section aria-label="Mapa da frota" className="h-[55dvh] min-h-80 min-w-0 md:col-span-3 md:h-full md:min-h-0">
      <FleetLoadBoundary name="Localização da frota" states={[telemetryState]} variant="map" className="flex h-full min-h-0 flex-col">
        {mapPoints.length > 0 ? <div className="min-h-0 flex-1"><FleetMap fill title="Localização da frota" points={mapPoints} focusPoint={activePoint} /></div> : <div className="grid h-full min-h-80 place-items-center rounded-xl border"><EmptyState icon={Truck} title={selectedVehicleId ? "Veículo sem localização disponível." : "Nenhuma localização disponível."} description={selectedVehicleId ? "O rastreador ainda não informou uma posição para este veículo." : "Os veículos aparecerão no mapa quando o rastreador informar uma posição."} /></div>}
      </FleetLoadBoundary>
    </section>

    <aside aria-label="Veículos da frota" className="flex min-h-0 min-w-0 flex-col md:col-span-2">
      <div className="shrink-0 pb-3">
        <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Veículos</h2><div className="flex items-center gap-3"><span className="text-xs tabular-nums text-muted-foreground">{data.vehicles.length}</span>{selectedVehicleId && <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setSelectedVehicleId(undefined)}>Ver todos</Button>}</div></div>
      </div>
      <div role="region" aria-label="Lista de veículos" tabIndex={0} data-testid="tracking-vehicle-list" className="-m-1 max-h-96 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:max-h-none">
        {visibleVehicles.map((vehicle) => {
          const point = points.find((entry) => entry.id === vehicle.id)
          const selected = vehicle.id === selectedVehicleId
          return <button key={vehicle.id} type="button" aria-label={`Localizar ${vehicle.plate} no mapa`} aria-pressed={selected} onClick={() => setSelectedVehicleId(current => current === vehicle.id ? undefined : vehicle.id)} className={`block w-full cursor-pointer space-y-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:border-primary/40 hover:bg-muted/30"}`}>
            <span className="flex items-start justify-between gap-2">
              <FleetVehicleImage vehicle={vehicle} typeName={data.types.find((type) => type.id === vehicle.typeId)?.name} /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{vehicle.plate}</span><span className="block truncate text-xs text-muted-foreground">{vehicle.model || "Veículo"}</span></span>
              <LocateFixed aria-hidden="true" className={`mt-1 size-4 shrink-0 ${selected ? "text-primary" : "text-muted-foreground"}`} />
            </span>
            {telemetryState.isPending && !telemetryState.data ? <span role="status" aria-label={`Carregando posição de ${vehicle.plate}`} className="flex items-center gap-2"><Skeleton className="h-5 w-24 rounded-full" /><Skeleton className="h-3 w-16" /></span> : <span className="flex flex-wrap items-center gap-2"><FleetStatus status={point ? vehicle.telemetry?.fresh ? "fresh" : "stale" : "no_position"} /><span className="text-xs text-muted-foreground">{fleetKm(vehicle.telemetry?.odometer)}</span></span>}
            <span className="block truncate text-xs text-muted-foreground">{vehicle.activeTrip?.driverName || "Sem uso ativo"}</span>
          </button>
        })}
        {visibleVehicles.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Nenhum veículo encontrado.</p>}
      </div>
    </aside>
    </div>
  </div>
}
