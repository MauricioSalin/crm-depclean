"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, CalendarDays, Gauge, MapPin, Settings2, Truck, Wrench } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { EmptyState } from "@/components/ui/empty-state"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { fleetCan, fleetDate, fleetKm, type FleetData, type FleetMaintenanceForecast, type FleetVehicle } from "@/lib/api/fleet"
import { FleetVehicleImage } from "./fleet-vehicle-image"

function forecastStatus(forecast: FleetMaintenanceForecast, vehicle?: FleetVehicle) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
  const days = forecast.nextDate ? Math.round((Date.parse(forecast.nextDate) - Date.parse(today)) / 86400000) : null
  const remainingKm = forecast.nextOdometer != null && vehicle?.telemetry?.fresh && vehicle.telemetry.odometer != null ? forecast.nextOdometer - vehicle.telemetry.odometer : null
  const overdue = days != null && days < 0 || remainingKm != null && remainingKm < 0
  const soon = days != null && days <= 30 || remainingKm != null && remainingKm <= 1000
  return { days, remainingKm, status: overdue ? "overdue" : soon ? "soon" : "scheduled" }
}

export function FleetUpcomingMaintenanceWidget({ data }: { data: FleetData }) {
  const [vehicleId, setVehicleId] = useState("all"), [status, setStatus] = useState("all")
  const forecasts = (data.maintenanceForecasts ?? []).map(forecast => {
    const vehicle = data.vehicles.find(vehicle => vehicle.id === forecast.vehicleId)
    return { ...forecast, vehicle, ...forecastStatus(forecast, vehicle) }
  }).sort((a, b) => {
    const order = { overdue: 0, soon: 1, scheduled: 2 }
    return order[a.status as keyof typeof order] - order[b.status as keyof typeof order] || (a.nextDate ?? "9999").localeCompare(b.nextDate ?? "9999") || (a.remainingKm ?? Infinity) - (b.remainingKm ?? Infinity)
  })
  const filtered = forecasts.filter(forecast => (vehicleId === "all" || forecast.vehicleId === vehicleId) && (status === "all" || forecast.status === status))
  const vehicleOptions = data.vehicles.filter(vehicle => forecasts.some(forecast => forecast.vehicleId === vehicle.id)).map(vehicle => ({ value: vehicle.id, label: vehicle.plate }))
  return <Card className="@container h-[480px] min-w-0 gap-4 p-4" data-testid="fleet-upcoming-maintenance-widget">
    <div className="flex items-center justify-between gap-2">
      <h2 className="min-w-0 text-lg font-semibold">Próximas manutenções</h2>
      {fleetCan(data, "alerts.view") && <Button variant="ghost" size="icon" className="shrink-0" asChild><Link href="/frotas/configuracoes?tab=alerts" aria-label="Configurar previsões"><Settings2 className="h-4 w-4" /></Link></Button>}
    </div>
    <div className="grid min-w-0 grid-cols-2 gap-2">
      <SearchableSelect ariaLabel="Veículo das próximas manutenções" value={vehicleId} onValueChange={setVehicleId} options={vehicleOptions} allLabel="Todos os veículos" searchPlaceholder="Buscar veículo..." className="w-full min-w-0" />
      <SearchableSelect ariaLabel="Situação das próximas manutenções" value={status} onValueChange={setStatus} options={[{ value: "overdue", label: "Vencidas" }, { value: "soon", label: "Em breve" }, { value: "scheduled", label: "Programadas" }]} allLabel="Todas as situações" searchPlaceholder="Buscar situação..." className="w-full min-w-0" />
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-1" aria-label="Previsões de manutenção">
      <div className="grid grid-cols-1 content-start gap-3 @min-[440px]:grid-cols-2">
      {filtered.length ? filtered.map(forecast => <Link key={forecast.id} href={fleetCan(data, "vehicles.view") ? `/frotas/veiculos/${encodeURIComponent(forecast.vehicleId)}` : "/frotas/manutencoes"} className="group flex min-w-0 gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" data-testid="fleet-maintenance-forecast">
        <div className="grid h-10 w-10 shrink-0 place-items-center"><Wrench className="h-5 w-5 text-primary" /></div>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-semibold">{forecast.name}</p>
            <Badge variant="secondary" className={forecast.status === "overdue" ? "bg-red-100 text-red-700" : forecast.status === "soon" ? "bg-amber-100 text-amber-700" : "bg-blue-100 text-blue-700"}>{forecast.status === "overdue" ? "Vencida" : forecast.status === "soon" ? "Em breve" : "Programada"}</Badge>
          </div>
          <p className="truncate text-xs text-muted-foreground">{forecast.vehicle?.plate ?? "Veículo"}{forecast.vehicle?.model ? ` · ${forecast.vehicle.model}` : ""}</p>
          <div className="space-y-1 text-xs text-muted-foreground">
            {forecast.nextDate && <p className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 shrink-0" />{fleetDate(forecast.nextDate)}{forecast.days === 0 ? " · Hoje" : forecast.days === 1 ? " · Amanhã" : forecast.days != null && forecast.days < 0 ? ` · ${Math.abs(forecast.days)} ${forecast.days === -1 ? "dia" : "dias"} em atraso` : ""}</p>}
            {forecast.nextOdometer != null && <p className="flex flex-wrap items-center gap-x-1.5"><Gauge className="h-3.5 w-3.5 shrink-0" />{fleetKm(forecast.nextOdometer)}{forecast.remainingKm != null ? ` · ${forecast.remainingKm < 0 ? "Ultrapassou" : "Faltam"} ${fleetKm(Math.abs(forecast.remainingKm))}` : ""}</p>}
          </div>
        </div>
      </Link>) : <div className="col-span-full"><EmptyState icon={Wrench} title={forecasts.length ? "Nenhuma previsão para estes filtros." : "Nenhuma manutenção prevista."} compact /></div>}
      </div>
    </div>
  </Card>
}

function usageDuration(startedAt: string, now: number) {
  const elapsed = now - Date.parse(startedAt)
  if (!Number.isFinite(elapsed)) return null
  const minutes = Math.max(0, Math.floor(elapsed / 60000))
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60)
  return `${days} ${days === 1 ? "dia" : "dias"}${hours ? ` ${hours} h` : ""}`
}

export function FleetOperationWidget({ data, onOpen }: { data: FleetData; onOpen: (vehicle: FleetVehicle) => void }) {
  const [vehicleId, setVehicleId] = useState("all"), [driverId, setDriverId] = useState("all")
  const [now, setNow] = useState(() => Date.now())
  const active = data.vehicles.filter(vehicle => vehicle.activeTrip)
  const hasActiveTrips = active.length > 0
  useEffect(() => {
    if (!hasActiveTrips) return
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [hasActiveTrips])
  const filtered = active.filter(vehicle => (vehicleId === "all" || vehicle.id === vehicleId) && (driverId === "all" || vehicle.activeTrip!.driverId === driverId))
  const drivers = [...new Map(active.map(vehicle => [vehicle.activeTrip!.driverId, { value: vehicle.activeTrip!.driverId, label: vehicle.activeTrip!.driverName }])).values()]
  return <Card className="@container h-[480px] min-w-0 gap-4 p-4" data-testid="fleet-operation-widget">
    <div className="flex min-h-9 items-center justify-between gap-2"><h2 className="text-lg font-semibold">Agora na operação</h2><Badge variant="secondary">{active.length} em uso</Badge></div>
    <div className="grid min-w-0 grid-cols-2 gap-2">
      <SearchableSelect ariaLabel="Veículo em operação" value={vehicleId} onValueChange={setVehicleId} options={active.map(vehicle => ({ value: vehicle.id, label: vehicle.plate }))} allLabel="Todos os veículos" searchPlaceholder="Buscar veículo..." className="w-full min-w-0" />
      <SearchableSelect ariaLabel="Motorista em operação" value={driverId} onValueChange={setDriverId} options={drivers} allLabel="Todos os motoristas" searchPlaceholder="Buscar motorista..." className="w-full min-w-0" />
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-1" aria-label="Veículos em operação">
      <div className="grid grid-cols-1 content-start gap-3 @min-[440px]:grid-cols-2">
      {filtered.length ? filtered.map(vehicle => {
        const duration = usageDuration(vehicle.activeTrip!.startedAt, now)
        return <button key={vehicle.id} type="button" onClick={() => onOpen(vehicle)} className="group flex w-full min-w-0 cursor-pointer items-start gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" data-testid="fleet-active-vehicle">
          <FleetVehicleImage vehicle={vehicle} typeName={data.types.find(type => type.id === vehicle.typeId)?.name} />
          <div className="min-w-0 flex-1 space-y-1"><div className="flex flex-wrap items-center gap-2"><p className="text-sm font-semibold">{vehicle.plate}</p><span className="text-xs tabular-nums text-muted-foreground">{duration ? `${duration} em uso` : "Tempo de uso indisponível"}</span></div><p className="truncate text-xs text-muted-foreground">{vehicle.activeTrip!.driverName}</p><p className="text-xs text-muted-foreground">Saída {fleetDate(vehicle.activeTrip!.startedAt)}</p></div>
          <MapPin className="mt-1 h-4 w-4 shrink-0 text-primary" />
        </button>
      }) : <div className="col-span-full"><EmptyState icon={Truck} title={active.length ? "Nenhum veículo para estes filtros." : "Nenhum veículo em uso neste momento."} description={active.length ? "Selecione outro veículo ou motorista." : "Os check-ins aparecerão aqui com motorista e localização."} compact /></div>}
      </div>
    </div>
    {fleetCan(data, "trips.view") && <Button variant="ghost" size="sm" className="self-end text-xs" asChild><Link href="/frotas/historico">Ver histórico<ArrowRight className="ml-1 h-3 w-3" /></Link></Button>}
  </Card>
}
