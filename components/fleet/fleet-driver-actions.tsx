"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { ArrowRight, Fuel, Wrench } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { getApiErrorMessage } from "@/lib/api/errors"
import {
  fleetDate,
  fleetKm,
  fleetWrite,
  type FleetRecord,
  type FleetTrip,
  type FleetVehicle,
} from "@/lib/api/fleet"
import { FleetStatus } from "./fleet-ui"
import { FleetVehicleImage } from "./fleet-vehicle-image"
import { FleetTripRoute } from "./fleet-trip-route"

export function DriverActiveTrip({
  trip,
  vehicle,
  canFuel,
  canCheckout,
  typeName,
  onRequest,
  onFuel,
  onCheckout,
}: {
  trip: FleetTrip
  vehicle: FleetVehicle
  canFuel: boolean
  canCheckout: boolean
  typeName?: string
  onRequest?: () => void
  onFuel: () => void
  onCheckout: () => void
}) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const minutes = Math.max(0, Math.floor((now - new Date(trip.startedAt).getTime()) / 60000))
  const distance =
    vehicle.telemetry?.odometer != null && trip.startOdometer != null
      ? Math.max(0, vehicle.telemetry.odometer - trip.startOdometer)
      : null
  return (
    <Card className="border-primary/30 py-0" data-testid="driver-active-trip">
      <CardContent className="grid min-w-0 gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
        <h2 className="text-lg font-semibold">Seu uso atual</h2>
        <div className="flex min-w-0 items-center gap-3">
          <FleetVehicleImage vehicle={vehicle} typeName={typeName} className="size-20 sm:size-24" />
          <div className="min-w-0 flex-1">
            <FleetStatus status="active" />
            <Link href={`/frotas/veiculos/${encodeURIComponent(vehicle.id)}`} className="mt-1 block text-xl font-semibold hover:text-primary">{vehicle.plate}</Link>
            {vehicle.model && <p className="truncate text-sm text-muted-foreground">{vehicle.model}</p>}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-xl bg-muted/40 p-3 text-sm">
          <div>
            <p className="text-xs text-muted-foreground">Tempo de uso</p>
            <p className="mt-1 font-semibold">
              {Math.floor(minutes / 60)}h {minutes % 60}min
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Distância percorrida</p>
            <p className="mt-1 font-semibold">{fleetKm(distance)}</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Saída {fleetDate(trip.startedAt)} ·{" "}
          {vehicle.telemetry?.fresh ? "Sinal recente" : "Aguardando atualização do rastreador"}
        </p>
        <div className="flex flex-wrap gap-2">
          {canFuel && (
            <Button className="min-h-11 w-full sm:w-auto" variant="outline" onClick={onFuel}>
              <Fuel className="mr-2 h-4 w-4" />
              Registrar abastecimento
            </Button>
          )}
          {canCheckout && (
            <Button className="min-h-11 w-full sm:w-auto" onClick={onCheckout}>
              Fazer checkout
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          )}
          {onRequest && <Button className="min-h-11 w-full sm:w-auto" variant="outline" onClick={onRequest}><Wrench className="mr-2 h-4 w-4" />Solicitar manutenção</Button>}
        </div>
        </div>
        <FleetTripRoute tripId={trip.id} vehicle={vehicle} typeName={typeName} active compact />
      </CardContent>
    </Card>
  )
}

export function FuelReminder({
  event,
  onRegister,
  onSaved,
}: {
  event: FleetRecord
  onRegister: () => void
  onSaved: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  return (
    <div
      role="status"
      className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-950"
    >
      <p className="flex items-center gap-2 font-semibold">
        <Fuel className="h-5 w-5 shrink-0" />
        Abasteceu nesta parada?
      </p>
      <p className="text-sm">{event.data.message}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button className="min-h-11" onClick={onRegister}>
          Registrar abastecimento
        </Button>
        <Button
          className="min-h-11"
          variant="outline"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await fleetWrite("patch", `notifications/${event.id}/not-fueled`)
              await onSaved()
            } catch (error) {
              toast.error(getApiErrorMessage(error, "Não foi possível responder ao lembrete."))
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? "Salvando…" : "Não abasteci"}
        </Button>
      </div>
    </div>
  )
}
