"use client"

import type { ReactNode } from "react"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { FleetMetric } from "./fleet-metric"
import { cn } from "@/lib/utils"
import { useMobileFiltersOpen } from "@/lib/hooks/use-mobile-filters"

type LoadState = { isPending: boolean; isFetching: boolean; isError: boolean; data?: unknown; refetch: () => unknown }

type SkeletonVariant = "table" | "vehicles" | "profile" | "tracking" | "map" | "operation" | "forecast" | "reports" | "report-summary" | "settings" | "alerts" | "dashboard" | "driver" | "active-trip" | "notifications"
type SkeletonProps = { name?: string; metric?: boolean; variant?: SkeletonVariant; columns?: number; toolbar?: boolean; className?: string; settingsTab?: string; showMap?: boolean }

function ToolbarSkeleton({ filters = 1 }: { filters?: number }) {
  const mobileFiltersOpen = useMobileFiltersOpen()
  return <div aria-hidden="true" className={cn("min-w-0 gap-2 sm:flex", mobileFiltersOpen ? "grid grid-cols-2" : "hidden")}><Skeleton className={cn("h-9 w-full max-w-full sm:w-80", !filters && "col-span-2")} />{Array.from({ length: filters }, (_, i) => <Skeleton key={i} className="h-9 w-full sm:w-40" />)}</div>
}

function TableSkeleton({ columns = 5 }: { columns?: number }) {
  return <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col gap-4" data-skeleton-layout="table">
    <div className="min-h-64 flex-1 overflow-x-auto rounded-t-2xl">
      <div className="min-w-[560px]" style={{ minWidth: columns > 5 ? 720 : 560 }}>
        <div className="grid gap-6 bg-secondary px-4 py-4" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{Array.from({ length: columns }, (_, i) => <Skeleton key={i} className="h-3 w-3/4" />)}</div>
        {Array.from({ length: 5 }, (_, row) => <div key={row} className="grid items-center gap-6 border-b px-4 py-5 last:border-0" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{Array.from({ length: columns }, (_, column) => <Skeleton key={column} className={cn("h-4", column === columns - 1 ? "w-6 justify-self-end" : row % 2 ? "w-4/5" : "w-3/5")} />)}</div>)}
      </div>
    </div>
    <div className="flex items-center justify-between gap-4"><Skeleton className="h-9 w-36" /><Skeleton className="h-9 w-40" /></div>
  </div>
}

function VehicleCardsSkeleton({ count = 6 }: { count?: number }) {
  return <div aria-hidden="true" className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" data-skeleton-layout="vehicles">
    {Array.from({ length: count }, (_, i) => (
      <Card key={i} className="gap-0 overflow-hidden border-0 py-0 shadow-sm">
        <Skeleton className="aspect-[3/1] w-full rounded-none" />
        <CardContent className="space-y-4 p-4">
          <div className="space-y-1"><Skeleton className="h-6 w-28" /><Skeleton className="h-4 w-3/4" /></div>
          <div className="grid grid-cols-2 gap-3">{[0, 1].map(j => <div key={j} className="space-y-1"><Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-24" /></div>)}</div>
          <Skeleton className="h-4 w-2/3" />
        </CardContent>
      </Card>
    ))}
  </div>
}

function MapSkeleton() {
  return <div aria-hidden="true" className="relative h-full min-h-80 overflow-hidden rounded-xl border" data-skeleton-layout="map"><Skeleton className="absolute inset-0 h-full w-full rounded-none" /><div className="absolute right-3 top-3 space-y-2"><Skeleton className="size-9 bg-background/60" /><Skeleton className="h-20 w-9 bg-background/60" /></div></div>
}

function WidgetSkeleton({ forecast = false }: { forecast?: boolean }) {
  return <Card aria-hidden="true" className="h-[480px] min-w-0 gap-4 p-4" data-skeleton-layout={forecast ? "forecast" : "operation"}>
    <div className="flex min-h-9 items-center justify-between gap-3"><Skeleton className="h-6 w-48 max-w-[75%]" /><Skeleton className="size-7" /></div>
    <div className="grid grid-cols-2 gap-2"><Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" /></div>
    <div className="min-h-0 flex-1 space-y-3 overflow-hidden">{Array.from({ length: 3 }, (_, i) => <div key={i} className="flex gap-3 rounded-lg p-3"><Skeleton className="size-10 shrink-0" /><div className="min-w-0 flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /><Skeleton className="h-3 w-2/3" />{forecast && <Skeleton className="h-5 w-24 rounded-full" />}</div></div>)}</div>
    {!forecast && <Skeleton className="h-7 w-28 self-end" />}
  </Card>
}

function ReportsSkeleton({ compact = false }: { compact?: boolean }) {
  return <div aria-hidden="true" className="min-w-0 space-y-5" data-skeleton-layout={compact ? "report-summary" : "reports"}>
    {!compact && <div className="grid items-end gap-3 p-1 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3].map(i => <div key={i} className={cn("min-w-0 space-y-2", i === 2 && "sm:col-span-2")}><Skeleton className="h-3 w-20" /><Skeleton className="h-9 w-full" /></div>)}</div>}
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{["Abastecimentos", "Manutenções", "Distância percorrida", "Custo por quilômetro"].map(title => <FleetMetric key={title} title={title} value="" loading />)}</div>
    <div className="grid gap-5 xl:grid-cols-2">{[0, 1].map(i => <Card key={i} className="gap-4 p-6"><Skeleton className="h-5 w-44" /><div className="flex h-72 items-end gap-3 border-b border-l p-4">{i === 0 ? [45, 65, 35, 80, 55, 90].map((height, j) => <Skeleton key={j} className="min-w-0 flex-1 rounded-b-none" style={{ height: `${height}%` }} />) : <Skeleton className="h-full w-full rounded-none [clip-path:polygon(0_80%,20%_65%,40%_75%,60%_35%,80%_45%,100%_10%,100%_100%,0_100%)]" />}</div></Card>)}</div>
    {!compact && <><Skeleton className="h-5 w-48" /><TableSkeleton columns={6} /><Skeleton className="h-5 w-40" /><TableSkeleton columns={4} /></>}
  </div>
}

function ProfileSkeleton({ showMap = true }: { showMap?: boolean }) {
  return <div aria-hidden="true" className="space-y-5" data-skeleton-layout="profile"><div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]"><Card className="gap-0 overflow-hidden py-0"><Skeleton className="aspect-[3/1] w-full rounded-none" /><div className="grid grid-cols-2 gap-4 p-5">{Array.from({ length: 10 }, (_, i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-20" /><Skeleton className="h-4 w-4/5" /></div>)}</div></Card>{showMap && <MapSkeleton />}</div><div className="flex gap-2 overflow-hidden">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-10 min-w-28 flex-1 rounded-full" />)}</div><TableSkeleton columns={7} /></div>
}

function SettingsSkeleton({ tab = "users" }: { tab?: string }) {
  return <div aria-hidden="true" className="space-y-6" data-skeleton-layout="settings">
    <div className="flex gap-2 overflow-hidden sm:hidden [@media(max-height:719px)]:flex">{[0, 1, 2].map(i => <Skeleton key={i} className="h-9 w-32 shrink-0 rounded-full" />)}</div>
    <div className="hidden gap-4 overflow-hidden sm:grid sm:grid-cols-6 [@media(max-height:719px)]:hidden">{Array.from({ length: 6 }, (_, i) => <Card key={i} className="min-h-[132px] min-w-0 gap-3 p-4"><Skeleton className="size-9" /><Skeleton className="h-4 w-full" /><Skeleton className="h-3 w-4/5" /></Card>)}</div>
    <ToolbarSkeleton filters={0} />
    {tab === "alerts" ? <AlertCardsSkeleton /> : <TableSkeleton columns={tab === "users" ? 6 : 4} />}
  </div>
}

function AlertCardsSkeleton() {
  return <div aria-hidden="true" className="grid gap-4 md:grid-cols-2" data-skeleton-layout="alerts">{Array.from({ length: 6 }, (_, i) => <Card key={i} className="space-y-3 p-5"><Skeleton className="size-9" /><Skeleton className="h-5 w-4/5" /><Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-3/4" /><div className="flex gap-2"><Skeleton className="h-5 w-16 rounded-full" /><Skeleton className="h-5 w-16 rounded-full" /></div></Card>)}</div>
}

function ActiveTripSkeleton() {
  return <Card aria-hidden="true" className="space-y-4 p-5" data-skeleton-layout="active-trip"><div className="flex gap-3"><Skeleton className="size-12 shrink-0" /><div className="flex-1 space-y-2"><Skeleton className="h-6 w-28" /><Skeleton className="h-4 w-1/2" /></div></div><div className="grid grid-cols-2 gap-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div><Skeleton className="h-3 w-3/4" /><div className="grid gap-2 sm:grid-cols-2"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div></Card>
}

export function FleetSkeleton({ name = "página", metric = false, variant = "table", columns = 5, toolbar = true, className, settingsTab, showMap }: SkeletonProps) {
  return <div role="status" aria-live="polite" aria-busy="true" aria-label={`Carregando ${name}`} className={cn("flex min-w-0 flex-col gap-4", variant === "table" && !metric && "min-h-0 flex-1", className)} data-testid="fleet-skeleton" data-skeleton-variant={metric ? "metric" : variant}>
    {metric ? <FleetMetric title={name} value="" loading />
      : variant === "map" ? <MapSkeleton />
      : variant === "operation" || variant === "forecast" ? <WidgetSkeleton forecast={variant === "forecast"} />
      : variant === "reports" || variant === "report-summary" ? <ReportsSkeleton compact={variant === "report-summary"} />
      : variant === "profile" ? <ProfileSkeleton showMap={showMap} />
      : variant === "notifications" ? <div aria-hidden="true" className="space-y-4" data-skeleton-layout="notifications">{[0, 1, 2, 3].map(i => <Card key={i} className="p-4"><div className="flex gap-4"><Skeleton className="size-10 shrink-0 rounded-full" /><div className="min-w-0 flex-1 space-y-3"><Skeleton className="h-4 w-48 max-w-full" /><Skeleton className="h-3 w-4/5" /><div className="flex gap-2"><Skeleton className="h-5 w-24 rounded-full" /><Skeleton className="h-5 w-20 rounded-full" /></div></div><Skeleton className="h-8 w-16 shrink-0" /></div></Card>)}</div>
      : variant === "settings" ? <SettingsSkeleton tab={settingsTab} />
      : variant === "alerts" ? <AlertCardsSkeleton />
      : variant === "tracking" ? <><ToolbarSkeleton filters={0} /><div className="grid min-h-0 flex-1 gap-4 md:grid-cols-5" data-skeleton-layout="tracking"><div className="h-[55dvh] min-h-80 md:col-span-3 md:h-full"><MapSkeleton /></div><div className="space-y-3 md:col-span-2"><Skeleton className="h-5 w-28" />{[0, 1, 2, 3].map(i => <Card key={i} className="space-y-3 p-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-5 w-32" /><Skeleton className="h-3 w-3/4" /></Card>)}</div></div></>
      : variant === "vehicles" ? <>{toolbar && <ToolbarSkeleton />}<VehicleCardsSkeleton count={toolbar ? 6 : 4} /></>
      : variant === "active-trip" ? <ActiveTripSkeleton />
      : variant === "driver" ? <><ActiveTripSkeleton /><Card className="space-y-3 p-5"><Skeleton className="h-7 w-52" /><Skeleton className="h-4 w-3/4" /><Skeleton className="h-10 w-44" /></Card><VehicleCardsSkeleton count={4} /><TableSkeleton columns={6} /></>
      : variant === "dashboard" ? <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{["Veículos em uso", "Disponíveis", "Solicitações abertas", "Sinais recentes"].map(title => <FleetMetric key={title} title={title} value="" loading />)}</div><div className="grid gap-4 lg:grid-cols-2"><WidgetSkeleton /><WidgetSkeleton forecast /></div><ReportsSkeleton compact /></>
      : <>{toolbar && <ToolbarSkeleton filters={0} />}<TableSkeleton columns={columns} /></>}
    <span className="sr-only">Aguarde o carregamento.</span>
  </div>
}

export function FleetPageSkeleton({ section, vehicleId, mode, settingsTab, dashboard, showMap, name = "página" }: { section: string; vehicleId?: string; mode?: string; settingsTab?: string; dashboard?: string; name?: string; showMap?: boolean }) {
  const variant: SkeletonVariant = section === "vehicles" ? vehicleId ? "profile" : mode === "table" ? "table" : "vehicles" : section === "tracking" ? "tracking" : section === "reports" ? "reports" : section === "settings" ? "settings" : section === "notifications" ? "notifications" : section === "dashboard" ? dashboard === "driver" ? "driver" : "dashboard" : "table"
  const columns = section === "vehicles" ? 8 : section === "trips" ? 7 : section === "checklists" ? 4 : 6
  return <FleetSkeleton name={name} variant={variant} columns={columns} settingsTab={settingsTab} showMap={showMap} />
}

export function FleetLoadBoundary({ name, states, metric, children, className, variant, columns, toolbar = false }: { name: string; states: LoadState[]; children: ReactNode } & Omit<SkeletonProps, "name" | "settingsTab">) {
  if (states.some((state) => state.isError && !state.data)) return <Card role="alert" className={cn("min-w-0", (variant === "operation" || variant === "forecast") && "h-[480px]", variant === "map" && "h-full min-h-80", metric && "h-full min-h-32", className)}><CardContent className="space-y-3"><p className="text-sm">Não foi possível carregar {name.toLocaleLowerCase("pt-BR")}.</p><Button variant="outline" size="sm" onClick={() => states.filter((state) => state.isError).forEach((state) => void state.refetch())}>Tentar novamente</Button></CardContent></Card>
  if (states.some((state) => state.isPending && !state.data)) return <FleetSkeleton name={name} metric={metric} variant={variant} columns={columns} toolbar={toolbar} className={className} />
  return <div className={cn("min-w-0", variant === "map" && "flex min-h-0 flex-col", className)} aria-busy={states.some((state) => state.isFetching)} data-widget={name}>
    {states.some((state) => state.isError) && <div role="status" className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">Não foi possível atualizar. Exibindo a última consulta.<Button variant="ghost" size="sm" onClick={() => states.filter((state) => state.isError).forEach((state) => void state.refetch())}>Tentar novamente</Button></div>}
    {children}
  </div>
}
