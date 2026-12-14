"use client"
import { useEffect, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import dynamic from "next/dynamic"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  Users,
  FileText,
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  XCircle,
  CircleHelp,
  CheckCheck,
  ClipboardCheck,
  Fuel,
  History,
  LayoutGrid,
  List,
  Plus,
  Pencil,
  QrCode,
  Settings,
  ShieldCheck,
  Truck,
  Wrench,
} from "lucide-react"
import { FleetVehicleImage } from "./fleet-vehicle-image"
import { vehicleVisualUrl } from "@/lib/fleet-vehicle-visuals"
import { portalIsProduction } from "@/lib/fleet-portal"
import QRCode from "qrcode"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import {
  getFleet,
  fleetCan,
  fleetDate,
  fleetKm,
  fleetLabel,
  fleetMoney,
  fleetSettingsSections,
  fleetWrite,
  useFleet,
  type FleetData,
  type FleetRecord,
  type FleetTrip,
  type FleetVehicle,
  type Incident,
  type FleetAttachment,
} from "@/lib/api/fleet"
import { SettingsNavigation } from "@/components/configuracoes/settings-navigation"
import { Header } from "@/components/dashboard/header"
import { GlobalSearch } from "@/components/dashboard/global-search"
import { FilterSearchInput } from "@/components/ui/filter-search-input"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { useMobileFiltersOpen } from "@/lib/hooks/use-mobile-filters"
import { useResponsiveDefaultViewMode } from "@/hooks/use-responsive-default-view-mode"
import { Badge } from "@/components/ui/badge"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { EmptyState } from "@/components/ui/empty-state"
import {
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu"
import {
  FleetActions,
  FleetDialog,
  FleetFile,
  FleetSelect,
  FleetStatus,
  FleetTable,
  VehicleCard,
  VehicleMap,
} from "./fleet-ui"
import {
  ConfigForm,
  FuelForm,
  IncidentFields,
  MaintenanceForm,
  RequestDetail,
  RequestForm,
  TripFlow,
  VehicleForm,
} from "./fleet-forms"
import { FleetMetric } from "./fleet-metric"
import { FleetLoadBoundary, FleetPageSkeleton, FleetSkeleton } from "./fleet-loading"
import { Skeleton } from "@/components/ui/skeleton"
const FleetReports = dynamic(() => import("./fleet-reports").then((module) => module.FleetReports), { loading: () => <FleetSkeleton name="relatórios" variant="reports" /> })
const FleetReportSummary = dynamic(() => import("./fleet-reports").then((module) => module.FleetReports), { loading: () => <FleetSkeleton name="relatórios" variant="report-summary" /> })
import { VehicleTypesDialog } from "./fleet-vehicle-types"
import { DriverActiveTrip, FuelReminder } from "./fleet-driver-actions"
import { FleetStationForm } from "./fleet-station-form"
import { FleetProfiles, FleetProfileForm, FleetUsers } from "./fleet-access-settings"
import { FleetAlertSettings } from "./fleet-alert-settings"
import { NotificacoesContent } from "@/components/notificacoes/notificacoes-content"
import { useFleetNotifications, type FleetNotification } from "./fleet-notifications"
import { FleetTripRoute } from "./fleet-trip-route"
import { FleetTripFuels } from "./fleet-trip-fuels"
import { FleetOperationWidget, FleetUpcomingMaintenanceWidget } from "./fleet-dashboard-widgets"
import { MaintenanceDetail } from "./fleet-maintenance-detail"
import { FleetTracking } from "./fleet-tracking"
import { FleetVehicleAlerts } from "./fleet-vehicle-alerts"

type Modal =
  | { kind: "vehicle-types" }
  | { kind: "vehicle"; vehicle?: FleetVehicle }
  | { kind: "config"; config: string; record?: FleetRecord; readOnly?: boolean }
  | { kind: "checkin"; vehicle: FleetVehicle; trip?: FleetTrip }
  | { kind: "request"; vehicleId?: string }
  | { kind: "request-detail"; record: FleetRecord }
  | { kind: "maintenance"; vehicleId?: string; record?: FleetRecord }
  | { kind: "fuel"; vehicleId?: string }
  | { kind: "trip"; trip: FleetTrip }
  | { kind: "map"; vehicle: FleetVehicle }
  | { kind: "qr"; vehicle: FleetVehicle }
  | { kind: "record"; record: FleetRecord }
const paths: Record<string, string> = {
  veiculos: "vehicles",
  rastreamento: "tracking",
  historico: "trips",
  solicitacoes: "requests",
  manutencoes: "maintenance",
  abastecimentos: "fuels",
  checklists: "checklists",
  notificacoes: "notifications",
  relatorios: "reports",
  configuracoes: "settings",
  checkin: "vehicles",
}
const descriptions: Record<string, string> = {
  dashboard: "Acompanhe a operação, cuide dos veículos e mantenha a frota em movimento.",
  vehicles: "Cadastro, disponibilidade e histórico dos veículos da Depclean.",
  tracking: "Posição, ignição e quilometragem informadas pelo rastreador.",
  trips: "Saídas, retornos e ocorrências em uma linha do tempo confiável.",
  requests: "Da solicitação à execução, acompanhe cada etapa da manutenção.",
  maintenance: "Registre revisões, custos, documentos e próximas intervenções.",
  maintenance_types: "Defina os serviços e os dados solicitados em cada manutenção.",
  fuels: "Comprovantes, valores e localização vinculados ao uso do veículo.",
  checklists: "Padronize a inspeção de saída de cada tipo de veículo.",
  alerts: "Configure prazos, canais e responsáveis pelos alertas da operação.",
  notifications: "Avisos e lembretes da sua operação.",
  reports: "Entenda os custos e a utilização da frota por veículo e motorista.",
  settings: "Gerencie usuários, termos, postos, alertas e tipos de manutenção.",
}

export function FleetApp() {
  const pathname = usePathname(),
    searchParams = useSearchParams(),
    query = useFleet(true, !pathname.startsWith("/frotas/configuracoes"), pathname, searchParams.get("tab") ?? ""),
    client = useQueryClient(),
    router = useRouter()
  const [modal, setModal] = useState<Modal | null>(null),
    [remove, setRemove] = useState<{ title: string; path: string } | null>(null),
    [removing, setRemoving] = useState(false),
    [search, setSearch] = useState(""),
    [filter, setFilter] = useState("")
  const [mode, setMode] = useResponsiveDefaultViewMode("table", "cards")
  const mobileFiltersOpen = useMobileFiltersOpen()
  const qrOpened = useRef(false)
  const fuelOpened = useRef("")
  const parts = pathname.split("/").filter(Boolean),
    section = paths[parts[1] ?? ""] ?? "dashboard"
  const vehicleId = parts[1] === "veiculos" ? parts[2] : undefined
  const data = query.data
  useEffect(() => {
    setSearch(searchParams.get("q") ?? "")
    setFilter("")
  }, [pathname, searchParams])
  useEffect(() => {
    if (!data || parts[1] !== "checkin" || qrOpened.current || query.states.vehicles.isPending || query.states.configs.isPending || query.states.trips.isPending) return
    const id = new URLSearchParams(window.location.search).get("vehicle")
    const vehicle = data.vehicles.find((v) => v.id === id)
    if (!vehicle) return
    qrOpened.current = true
    const trip = data.trips.find(
      (t) => t.status === "active" && t.vehicleId === vehicle.id && t.driverId === data.me.id,
    )
    setModal({ kind: "checkin", vehicle, trip })
  }, [data, parts])
  const refresh = async () => {
    // Tracker refreshes must never hold a save or the closing of a dialog.
    void client.invalidateQueries({ queryKey: ["fleet"], predicate: (entry) => entry.queryKey[1] === "resource" && entry.queryKey[3] === "telemetry" })
    await Promise.all([
      client.invalidateQueries({ queryKey: ["fleet"], predicate: (entry) => entry.queryKey[1] !== "resource" || entry.queryKey[3] !== "telemetry" }),
      client.invalidateQueries({ queryKey: ["fleet-report"] }),
    ])
  }
  const open = (value: Modal) => setModal(value)
  const notificationState = useFleetNotifications(data, async () => { await client.invalidateQueries({ queryKey: ["fleet", "resource", data?.me.id, "notifications"] }) })
  const openNotification = (notification: FleetNotification) => {
    if (!notification.isRead) notificationState.markRead(notification.id)
    const record = notification.record
    if (record.data.action === "fuel") router.push(`/frotas/abastecimentos${record.data.resolvedAt ? "" : "?registrar=1"}`)
    else if (String(record.data.ruleId).startsWith("request_") && fleetCan(data!, "requests.view")) router.push("/frotas/solicitacoes")
    else if (record.vehicleId && fleetCan(data!, "vehicles.view")) router.push(`/frotas/veiculos/${encodeURIComponent(record.vehicleId)}`)
  }
  const can = (permission: string) => Boolean(data && fleetCan(data, permission))
  const availableSettings = fleetSettingsSections.filter((setting) => setting.permissions.some(can))
  const settingsTab =
    availableSettings.find((setting) => setting.key === searchParams.get("tab"))?.key ??
    availableSettings[0]?.key ??
    ""
  const close = () => setModal(null)
  const editConfig = (kind: string, record?: FleetRecord) => open({ kind: "config", config: kind, record })
  const removeRecord = (record: FleetRecord) =>
    setRemove({ title: record.name, path: `records/${record.kind}/${record.id}` })
  const removeConfig = (record: FleetRecord) =>
    setRemove({ title: record.name, path: `config/${record.kind}/${record.id}` })
  const vehicle = data?.vehicles.find((v) => v.id === vehicleId)
  const title = vehicle
    ? vehicle.plate
    : section === "settings"
      ? "Configurações"
      : (fleetLabel[section] ?? "Dashboard")
  const listPage = !vehicleId && ["vehicles", "trips", "requests", "maintenance", "fuels", "checklists"].includes(section)
  const viewToggle = <Tabs value={mode} onValueChange={(value) => setMode(value as "table" | "cards")}><TabsList><TabsTrigger value="table" aria-label="Visualizar em tabela"><List className="h-4 w-4" /></TabsTrigger><TabsTrigger value="cards" aria-label="Visualizar em cards"><LayoutGrid className="h-4 w-4" /></TabsTrigger></TabsList></Tabs>
  const ownTrip = data?.trips.find((t) => t.status === "active" && t.driverId === data.me.id)
  const ownVehicle = data?.vehicles.find((v) => v.id === ownTrip?.vehicleId)
  const canFuelFromProfile = data?.me.dashboard === "admin" && can("fuels.create_from_profile")
  const pendingFuelReminder = data?.records.find(
    (r) =>
      r.kind === "alert_events" &&
      r.data.action === "fuel" &&
      !r.data.resolvedAt &&
      r.data.tripId === ownTrip?.id,
  )
  useEffect(() => {
    if (!data || section !== "fuels" || searchParams.get("registrar") !== "1") {
      fuelOpened.current = ""
      return
    }
    if ((!canFuelFromProfile && query.states.trips.isPending) || query.states.vehicles.isPending) return
    const key = `${pathname}?${searchParams.toString()}`
    if (fuelOpened.current === key) return
    fuelOpened.current = key
    if (canFuelFromProfile || ownTrip && fleetCan(data, "fuels.create")) setModal({ kind: "fuel" })
    else toast.info("Registre pelo check-in ativo. Se esqueceu de registrar, solicite ao seu supervisor.")
  }, [data, section, searchParams, pathname, ownTrip, canFuelFromProfile, query.states.trips.isPending, query.states.vehicles.isPending])
  const newAction = (): ReactNode => {
    if (section === "notifications" && notificationState.unreadCount > 0) return <Button variant="outline" size="sm" className="bg-white" disabled={notificationState.isPending} onClick={notificationState.markAll}><CheckCheck className="mr-2 h-4 w-4" />Marcar todas como lidas</Button>
    if (section === "settings" && ["profiles", "terms", "stations", "maintenance_types"].includes(settingsTab) && can(`${settingsTab}.create`)) {
      const label = { profiles: "Novo perfil", terms: "Novo termo", stations: "Novo posto", maintenance_types: "Novo tipo de manutenção" }[settingsTab as "profiles" | "terms" | "stations" | "maintenance_types"]
      return <Button className="h-9 w-full min-w-0 text-sm sm:w-auto" onClick={() => editConfig(settingsTab)}><Plus className="h-4 w-4 shrink-0 sm:mr-2" /><span className="truncate">{label}</span></Button>
    }
    if (section === "vehicles" && can("vehicles.create"))
      return (
        <Button className="min-w-0" aria-label="Novo veículo" onClick={() => open({ kind: "vehicle" })}>
          <Plus className="h-4 w-4 shrink-0 sm:mr-2" />
          <span className="truncate sm:hidden">Novo</span><span className="hidden truncate sm:inline">Novo veículo</span>
        </Button>
      )
    if (section === "requests" && can("requests.create"))
      return (
        <Button className="h-9 w-full min-w-0 text-sm sm:w-auto" onClick={() => open({ kind: "request" })}>
          <Plus className="h-4 w-4 shrink-0 sm:mr-2" />
          <span className="truncate">Solicitar manutenção</span>
        </Button>
      )
    if (section === "maintenance" && can("maintenance.create"))
      return (
        <Button className="h-9 w-full min-w-0 text-sm sm:w-auto" onClick={() => open({ kind: "maintenance" })}>
          <Plus className="h-4 w-4 shrink-0 sm:mr-2" />
          <span className="truncate">Registrar manutenção</span>
        </Button>
      )
    if (section === "checklists" && can("checklists.create"))
      return (
        <Button className="h-9 w-full min-w-0 text-sm sm:w-auto" onClick={() => editConfig(section)}>
          <Plus className="h-4 w-4 shrink-0 sm:mr-2" />
          <span className="truncate">Novo cadastro</span>
        </Button>
      )
    if (section === "fuels" && (canFuelFromProfile || ownTrip && can("fuels.create")))
      return (
        <Button className="h-9 w-full min-w-0 text-sm sm:w-auto" onClick={() => open({ kind: "fuel" })}>
          <Fuel className="h-4 w-4 shrink-0 sm:mr-2" />
          <span className="truncate">Registrar abastecimento</span>
        </Button>
      )
    return null
  }
  const primaryAction = newAction()
  const vehicleLink = (id: string) => {
    const v = data?.vehicles.find((v) => v.id === id)
    return (
      <Link className="font-medium hover:text-primary" href={`/frotas/veiculos/${id}`}>
        {v?.plate ?? "Veículo"}
      </Link>
    )
  }
  const tripsTable = (trips: FleetTrip[]) => (
    <FleetTable
      icon={Truck}
      search={search}
      headers={["Veículo", "Motorista", "Saída", "Retorno", "Distância", "Status", "Ações"]}
      rows={trips.map((t) => ({
        id: t.id,
        onClick: () => open({ kind: "trip", trip: t }),
        icon: <FleetVehicleImage vehicle={data?.vehicles.find((v) => v.id === t.vehicleId)} typeName={data?.types.find((type) => type.id === data?.vehicles.find((v) => v.id === t.vehicleId)?.typeId)?.name} />,
        search: `${data?.vehicles.find((v) => v.id === t.vehicleId)?.plate} ${t.driverName}`,
        cells: [
          <button key="vehicle" type="button" className="cursor-pointer text-left font-medium hover:text-primary" onClick={() => open({ kind: "trip", trip: t })}>
            {data?.vehicles.find((v) => v.id === t.vehicleId)?.plate ?? "Veículo"}
          </button>,
          t.driverName,
          fleetDate(t.startedAt),
          fleetDate(t.endedAt),
          fleetKm(
            t.endOdometer != null && t.startOdometer != null
              ? Math.max(0, t.endOdometer - t.startOdometer)
              : null,
          ),
          <div key="status" className="flex flex-wrap items-center gap-2"><FleetStatus status={t.status} />{t.simulated && <Badge variant="secondary">Simulação</Badge>}</div>,
          <FleetActions
            key="actions"
            items={[{ label: "Ver detalhes", onClick: () => open({ kind: "trip", trip: t }) }]}
          />,
        ],
      }))}
    />
  )
  const recordsTable = (kind: string, vid?: string) => {
    const items = (data?.records ?? []).filter(
      (r) =>
        r.kind === kind &&
        (!vid || r.vehicleId === vid) &&
        (!filter || r.status === filter),
    )
    const isRequests = kind === "requests",
      isFuel = kind === "fuels"
    return (
      <FleetTable
        icon={isRequests ? ClipboardCheck : isFuel ? Fuel : Wrench}
        search={search}
        headers={
          isRequests
            ? ["Solicitação", "Veículo", "Abertura", "Status", "Atualização", "Ações"]
            : [
                isFuel ? "Registro" : "Manutenção",
                "Veículo",
                "Data",
                "Valor",
                isFuel ? "Quilometragem" : "Próxima previsão",
                "Ações",
              ]
        }
        rows={items.map((r) => ({
          id: r.id,
          onClick: isRequests ? () => open({ kind: "request-detail", record: r }) : undefined,
          search: `${r.name} ${data?.vehicles.find((v) => v.id === r.vehicleId)?.plate}`,
          cells: [
            <button
              key="name"
              type="button"
              className={isRequests ? "cursor-pointer text-left font-medium hover:text-primary" : "text-left font-medium hover:text-primary"}
              onClick={() =>
                open(isRequests ? { kind: "request-detail", record: r } : { kind: "record", record: r })
              }
            >
              {r.name}
            </button>,
            isRequests ? <button key="vehicle" type="button" className="cursor-pointer text-left font-medium hover:text-primary" onClick={() => open({ kind: "request-detail", record: r })}>
              {data?.vehicles.find((v) => v.id === r.vehicleId)?.plate ?? "Veículo"}
            </button> : vehicleLink(r.vehicleId),
            fleetDate(r.data.executedAt ?? r.createdAt),
            isRequests ? <FleetStatus key="status" status={r.status} /> : fleetMoney(r.data.amount),
            isRequests ? (
              fleetDate(r.updatedAt)
            ) : isFuel ? (
              fleetKm(r.data.odometer)
            ) : (
              <span key="next" className="text-xs">
                {r.data.nextOdometer != null ? fleetKm(r.data.nextOdometer) : ""}
                {r.data.nextOdometer != null && r.data.nextDate ? " · " : ""}
                {r.data.nextDate
                  ? fleetDate(r.data.nextDate)
                  : r.data.nextOdometer == null
                    ? "Sem previsão"
                    : ""}
              </span>
            ),
            <FleetActions
              key="actions"
              items={[
                {
                  label: "Ver detalhes",
                  onClick: () =>
                    open(isRequests ? { kind: "request-detail", record: r } : { kind: "record", record: r }),
                },
                ...(kind === "maintenance" && can("maintenance.edit")
                  ? [{ label: "Editar", onClick: () => open({ kind: "maintenance", record: r }) }]
                  : []),
                ...(can(`${kind}.delete`)
                  ? [{ label: "Remover", onClick: () => removeRecord(r), destructive: true }]
                  : []),
              ]}
            />,
          ],
        }))}
      />
    )
  }
  const configsTable = (kind: string) => (
    <FleetTable
      icon={kind === "checklists" ? ClipboardCheck : kind === "stations" ? Fuel : kind === "maintenance_types" ? Wrench : kind === "profiles" ? ShieldCheck : FileText}
      search={search}
      headers={["Nome", "Resumo", "Atualização", "Ações"]}
      rows={(data?.configs ?? [])
        .filter((r) => r.kind === kind)
        .map((r) => ({
          id: r.id,
          onClick: kind === "checklists" ? () => open({ kind: "record", record: r }) : undefined,
          search: `${r.name} ${r.data.address ?? ""}`,
          cells: [
            kind === "checklists" ? <button key="name" type="button" className="cursor-pointer text-left font-medium hover:text-primary" onClick={() => open({ kind: "record", record: r })}>{r.name}</button> : r.name,
            kind === "checklists"
              ? `${r.data.items.length} itens · ${r.data.typeIds.length ? r.data.typeIds.map((id: string) => data?.types.find((t) => t.id === id)?.name).join(", ") : "Todos os tipos"}`
              : kind === "stations"
                ? `${r.data.address || "Endereço pendente"} · Raio de ${r.data.radius} m · ${r.data.active ? "Ativo" : "Inativo"}`
                : kind === "profiles"
                  ? `${r.data.permissions.length} permissões · ${r.data.dashboard === "admin" ? "Administrador" : "Motorista"}`
                  : kind === "maintenance_types"
                    ? `${r.data.fields.length} dados · ${r.data.active ? "Ativo" : "Inativo"}`
                    : r.data.active
                      ? "Ativo"
                      : "Inativo",
            fleetDate(r.updatedAt),
            <FleetActions
              key="actions"
              items={[
                { label: "Visualizar", onClick: () => open({ kind: "record", record: r }) },
                ...(can(`${kind}.edit`) ? [{ label: "Editar", onClick: () => editConfig(kind, r) }] : []),
                ...(can(`${kind}.delete`)
                  ? [{ label: "Remover", onClick: () => removeConfig(r), destructive: true }]
                  : []),
              ]}
            />,
          ],
        }))}
    />
  )
  const vehicleCards = (items: FleetVehicle[]) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {items.map((v) => (
        <VehicleCard
          key={v.id}
          vehicle={v}
          type={data?.types.find((t) => t.id === v.typeId)?.name}
          onOpen={() => router.push(`/frotas/veiculos/${v.id}`)}
          onCheckin={can("trips.create") ? () => open({ kind: "checkin", vehicle: v }) : undefined}
          disabled={Boolean(ownTrip) || query.states.trips.isPending || query.states.configs.isPending}
          telemetryLoading={query.states.telemetry.isPending && query.states.telemetry.isEnabled && !query.states.telemetry.data}
        />
      ))}
    </div>
  )
  return (
      <main className={section === "tracking"
        ? "flex min-h-screen min-w-0 flex-1 flex-col px-3 pb-4 md:h-dvh md:min-h-0 md:overflow-hidden md:px-4 lg:ml-60 lg:px-5"
        : listPage
        ? "flex min-w-0 min-h-screen flex-1 flex-col px-3 pb-4 md:h-screen md:min-h-0 md:overflow-hidden md:px-4 md:[@media(max-height:799px)]:h-[calc(100dvh+140px)] md:[@media(max-height:799px)]:min-h-[calc(100dvh+140px)] lg:ml-60 lg:px-5"
        : "min-w-0 flex-1 px-3 pb-4 md:px-4 lg:ml-60 lg:px-5"}>
        <Header
          title={title}
          titleAddon={vehicle ? <FleetStatus status={vehicle.activeTrip ? "active" : "available"} /> : section === "notifications" && notificationState.unreadCount > 0 ? <Badge variant="secondary" className="text-xs">{notificationState.unreadCount} novas</Badge> : undefined}
          description={vehicle ? `${vehicle.model || data?.types.find((t) => t.id === vehicle.typeId)?.name || "Veículo"}${vehicle.year ? ` · ${vehicle.year}${vehicle.details.modelYear ? `/${vehicle.details.modelYear}` : ""}` : ""}` : descriptions[section]}
          hasFilters={section === "tracking" || listPage && ["vehicles", "trips", "requests", "maintenance", "fuels"].includes(section) || section === "settings" && ["users", "profiles"].includes(settingsTab)}
          viewToggle={section === "vehicles" && !vehicleId ? viewToggle : undefined}
          actions={primaryAction || vehicle || (section === "vehicles" && can("vehicles.edit")) ? <>
            {section === "vehicles" && !vehicle && can("vehicles.edit") && <Button className="h-9 min-w-0 flex-1 text-sm sm:flex-none" aria-label="Tipos de veículo" variant="outline" onClick={() => open({ kind: "vehicle-types" })}><span className="truncate sm:hidden">Tipos</span><span className="hidden truncate sm:inline">Tipos de veículo</span></Button>}
            {!vehicle && primaryAction}
            {vehicle && <div className="flex w-full flex-wrap justify-end gap-2 sm:w-auto sm:max-w-md xl:max-w-none">
              <Button variant="outline" className="h-9 text-sm bg-transparent" asChild><Link href="/frotas/veiculos"><ArrowLeft className="mr-2 h-4 w-4" />Voltar</Link></Button>
              {can("requests.create") && <Button variant="outline" className="h-9 text-sm" onClick={() => open({ kind: "request", vehicleId: vehicle.id })}>Solicitar manutenção</Button>}
              {canFuelFromProfile && <Button variant="outline" className="h-9 text-sm" onClick={() => open({ kind: "fuel", vehicleId: vehicle.id })}><Fuel className="mr-2 h-4 w-4" />Registrar abastecimento</Button>}
              {can("maintenance.create") && <Button variant="outline" className="h-9 text-sm" onClick={() => open({ kind: "maintenance", vehicleId: vehicle.id })}>Registrar manutenção</Button>}
              {can("trips.create") && !vehicle.activeTrip && !ownTrip && <Button className="h-9 text-sm" onClick={() => open({ kind: "checkin", vehicle })}>Fazer check-in</Button>}
            </div>}
          </> : undefined}
          portal={{
            name: data?.me.name ?? "Depclean",
            role: data?.me.dashboard === "admin" ? "Administrador de Frotas" : "Motorista",
            search: <GlobalSearch loadCatalog={can("vehicles.view") ? async () => { const inventory = await getFleet(false, "vehicles"); return [{ key: "vehicles", title: "Veículos", href: "/frotas/veiculos", items: inventory.vehicles.map((v) => ({ id: v.id, title: v.plate, description: v.model, href: `/frotas/veiculos/${v.id}`, icon: <FleetVehicleImage vehicle={v} typeName={data?.types.find((type) => type.id === v.typeId)?.name} className="size-8" /> })) }] } : undefined} catalog={can("vehicles.view") ? [{ key: "vehicles", title: "Veículos", href: "/frotas/veiculos", items: (data?.vehicles ?? []).map((v) => ({ id: v.id, title: v.plate, description: `${v.model} · ${data?.types.find((t) => t.id === v.typeId)?.name ?? "Veículo"}`, href: `/frotas/veiculos/${v.id}`, icon: <FleetVehicleImage vehicle={v} typeName={data?.types.find((type) => type.id === v.typeId)?.name} className="size-8" /> })) }] : []} />,
            menu: <>
              <DropdownMenuItem className="cursor-pointer" onSelect={() => window.dispatchEvent(new CustomEvent("depclean:request-push-permission"))}><Bell className="mr-2 h-4 w-4" />Ativar notificações</DropdownMenuItem>
              {availableSettings.length > 0 && <DropdownMenuItem asChild><Link href="/frotas/configuracoes"><Settings className="mr-2 h-4 w-4" />Configurações</Link></DropdownMenuItem>}
            </>,
            notifications: (data?.records ?? []).filter((r) => r.kind === "alert_events" && r.data.recipientId === data?.me.id).map((r) => ({ id: r.id, title: r.name, message: String(r.data.message ?? ""), type: "informative", isRead: Boolean(r.data.readAt) })),
            notificationsHref: "/frotas/notificacoes",
            onMarkRead: notificationState.markRead,
            onOpenNotification: () => router.push("/frotas/notificacoes"),
            onRefresh: () => { void query.refetch() },
            onLogout: () => router.replace("/login?portal=frotas"),
          }}
        />
        <div className={listPage || section === "tracking" ? "flex min-h-0 flex-1 flex-col gap-4" : "mt-4 md:mt-5"}>
        {query.isStaleError && section !== "dashboard" && <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">Não foi possível atualizar os dados. Exibindo a última consulta.<Button variant="ghost" size="sm" onClick={() => void query.refetch()}>Tentar novamente</Button></div>}
        {query.isLoading ? (
          section === "notifications" ? <div role="status" aria-label="Carregando Notificações" aria-busy="true"><NotificacoesContent notificationsList={[]} isLoading onMarkAsRead={() => {}} onMarkAsUnread={() => {}} onDelete={() => {}} onOpenNotification={() => {}} /></div> : <FleetPageSkeleton name={title} section={section} vehicleId={vehicleId} mode={mode} settingsTab={settingsTab} dashboard={data?.me.dashboard} showMap={data?.me.dashboard === "admin" && can("tracking.view")} />
        ) : query.isError || !data ? (
          <Card>
            <CardContent className="space-y-4 p-6">
              <p className="font-semibold">Não foi possível abrir o Frotas.</p>
              <p className="text-sm text-muted-foreground">
                {getApiErrorMessage(
                  query.error,
                  "Verifique a conexão e a liberação de acesso nas configurações do CRM.",
                )}
              </p>
              <Button onClick={() => void query.refetch()}>Tentar novamente</Button>
              <Button variant="outline" asChild>
                <Link href="/">Voltar ao CRM</Link>
              </Button>
            </CardContent>
          </Card>
        ) : section !== "dashboard" &&
          section !== "settings" &&
          section !== "notifications" &&
          !can(`${section}.view`) ? (
          <EmptyState title="Você não tem permissão para acessar esta página." />
        ) : (
          <>
            {data.integration.error && (
              <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {data.integration.error}
              </div>
            )}
            {section === "dashboard" && (
              <div className="space-y-6">
                <FleetLoadBoundary name="Seu uso atual" states={[query.states.vehicles, query.states.trips]} variant="active-trip">{ownTrip && ownVehicle && (
                  <DriverActiveTrip
                    trip={ownTrip}
                    vehicle={ownVehicle}
                    typeName={data.types.find((type) => type.id === ownVehicle.typeId)?.name}
                    canFuel={can("fuels.create")}
                    canCheckout={can("trips.edit")}
                    onFuel={() => open({ kind: "fuel", ...(canFuelFromProfile ? { vehicleId: ownVehicle.id } : {}) })}
                    onCheckout={() => open({ kind: "checkin", vehicle: ownVehicle, trip: ownTrip })}
                    onRequest={can("requests.create") ? () => open({ kind: "request", vehicleId: ownVehicle.id }) : undefined}
                  />
                )}</FleetLoadBoundary>
                {data.me.dashboard === "driver" ? (
                  <>
                    {pendingFuelReminder && ownTrip && can("fuels.create") && (
                      <FuelReminder
                        event={pendingFuelReminder}
                        onRegister={() => open({ kind: "fuel" })}
                        onSaved={refresh}
                      />
                    )}
                    {!ownTrip && <div className="rounded-xl border bg-card p-5 md:p-6">
                      <div className="mb-5 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-primary">
                        <ShieldCheck className="h-4 w-4" />
                        Sua jornada
                      </div>
                      <h2 className="text-2xl font-semibold">Olá, {data.me.name.split(" ")[0]}.</h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Confira o veículo, registre a saída e siga com segurança.
                      </p>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {can("requests.create") && (
                          <Button disabled={query.states.vehicles.isPending || query.states.configs.isPending} onClick={() => open({ kind: "request", vehicleId: ownVehicle?.id })}>
                            <Wrench className="mr-2 h-4 w-4" />
                            Solicitar manutenção
                          </Button>
                        )}
                      </div>
                    </div>}
                    <FleetLoadBoundary name="Seus veículos recentes" states={[query.states.vehicles, query.states.trips, query.states.configs]} variant="vehicles"><div>
                      <h2 className="mb-4 text-lg font-semibold">
                        {data.trips.length ? "Seus veículos recentes" : "Escolha um veículo para iniciar"}
                      </h2>
                      {vehicleCards(
                        data.trips.length
                          ? [...new Set(data.trips.map((t) => t.vehicleId))]
                              .map((id) => data.vehicles.find((v) => v.id === id))
                              .filter((v): v is FleetVehicle => Boolean(v))
                              .slice(0, 4)
                          : data.vehicles.slice(0, 4),
                      )}
                    </div></FleetLoadBoundary>
                    <FleetLoadBoundary name="Suas solicitações" states={[query.states.requests]} columns={6}><div>
                      <h2 className="mb-3 text-lg font-semibold">Suas solicitações</h2>
                      {recordsTable("requests")}
                    </div></FleetLoadBoundary>
                  </>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                      <FleetLoadBoundary name="Veículos em uso" states={[query.states.vehicles]} metric><FleetMetric
                        title="Veículos em uso"
                        value={data.vehicles.filter((v) => v.activeTrip).length}
                        detail={`de ${data.vehicles.length} veículos cadastrados`}
                      /></FleetLoadBoundary>
                      <FleetLoadBoundary name="Disponíveis" states={[query.states.vehicles]} metric><FleetMetric
                        title="Disponíveis"
                        value={data.vehicles.filter((v) => !v.activeTrip).length}
                        detail="Sem ciclo de uso ativo"
                      /></FleetLoadBoundary>
                      <FleetLoadBoundary name="Solicitações abertas" states={[query.states.requests]} metric><FleetMetric
                        title="Solicitações abertas"
                        value={
                          data.records.filter(
                            (r) => r.kind === "requests" && !["completed", "rejected"].includes(r.status),
                          ).length
                        }
                        detail="Aguardando conclusão"
                      /></FleetLoadBoundary>
                      <FleetLoadBoundary name="Sinais recentes" states={[query.states.vehicles, query.states.telemetry]} metric><FleetMetric
                        title="Sinais recentes"
                        value={data.vehicles.filter((v) => v.telemetry?.fresh).length}
                        detail="Posição recebida nos últimos 5 minutos"
                      /></FleetLoadBoundary>
                    </div>
                    <div className={`grid gap-4 ${can("maintenance.view") && can("vehicles.view") ? "lg:grid-cols-2" : ""}`} data-testid="fleet-dashboard-widgets">
                      {can("vehicles.view") && <FleetLoadBoundary name="Agora na operação" states={[query.states.vehicles]} variant="operation">
                        <FleetOperationWidget data={data} onOpen={vehicle => can("tracking.view") ? open({ kind: "map", vehicle }) : router.push(`/frotas/veiculos/${vehicle.id}`)} />
                      </FleetLoadBoundary>}
                      {can("maintenance.view") && <FleetLoadBoundary name="Próximas manutenções" states={[query.states.maintenance, query.states.vehicles]} variant="forecast">
                        <FleetUpcomingMaintenanceWidget data={data} />
                      </FleetLoadBoundary>}
                    </div>
                    {can("reports.view") && <FleetReportSummary data={data} compact />}
                  </>
                )}
              </div>
            )}
            {section === "vehicles" && !vehicleId && (
              <>
                <div className={`${mobileFiltersOpen ? "grid" : "hidden"} -m-1 shrink-0 grid-cols-2 gap-2 overflow-visible p-1 sm:flex sm:items-center`}>
                  <FilterSearchInput wrapperClassName="sm:w-80 sm:flex-none" placeholder="Buscar por placa, marca, modelo ou tipo" aria-label="Buscar veículos" value={search} onValueChange={setSearch} />
                  <SearchableSelect value={filter || "all"} onValueChange={(value) => setFilter(value === "all" ? "" : value)} placeholder="Status" allLabel="Todos os status" searchPlaceholder="Buscar status..." options={[{ value: "active", label: "Em uso" }, { value: "available", label: "Disponível" }]} className="sm:w-[160px] sm:flex-none" />
                  <div className="hidden shrink-0 sm:block">{viewToggle}</div>
                </div>
                {(() => {
                  const items = data.vehicles.filter(
                    (v) =>
                      `${v.plate} ${v.details.brand ?? ""} ${v.model} ${data.types.find((t) => t.id === v.typeId)?.name}`
                        .toLowerCase()
                        .includes(search.toLowerCase()) &&
                      (!filter || Boolean(v.activeTrip) === (filter === "active")),
                  )
                  return items.length ? (
                    mode === "cards" ? (
                      <div className="md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1">{vehicleCards(items)}</div>
                    ) : (
                      <FleetTable
                        headers={["Placa", "Marca", "Modelo", "Tipo", "Status", "Motorista", "Quilometragem", "Ações"]}
                        rows={items.map((v) => ({
                          id: v.id,
                          icon: <FleetVehicleImage vehicle={v} typeName={data.types.find((type) => type.id === v.typeId)?.name} />,
                          cells: [
                            vehicleLink(v.id),
                            v.details.brand || "—",
                            v.model || "—",
                            data.types.find((t) => t.id === v.typeId)?.name,
                            <FleetStatus key="status" status={v.activeTrip ? "active" : "available"} />,
                            v.activeTrip?.driverName ?? "—",
                            query.states.telemetry.isPending && query.states.telemetry.isEnabled && !query.states.telemetry.data ? <Skeleton key="mileage" className="h-4 w-20" aria-label="Carregando quilometragem" /> : fleetKm(v.telemetry?.odometer),
                            <FleetActions
                              key="actions"
                              items={[
                                {
                                  label: "Ver perfil",
                                  onClick: () => router.push(`/frotas/veiculos/${v.id}`),
                                },
                                ...(can("vehicles.edit")
                                  ? [
                                      {
                                        label: "Editar",
                                        onClick: () => open({ kind: "vehicle", vehicle: v }),
                                      },
                                    ]
                                  : []),
                                ...(can("vehicles.delete")
                                  ? [
                                      {
                                        label: "Remover",
                                        onClick: () =>
                                          setRemove({ title: v.plate, path: `vehicles/${v.id}` }),
                                        destructive: true,
                                      },
                                    ]
                                  : []),
                              ]}
                            />,
                          ],
                        }))}
                      />
                    )
                  ) : (
                    <EmptyState icon={Truck} title="Nenhum veículo encontrado." />
                  )
                })()}
              </>
            )}
            {section === "vehicles" &&
              vehicleId &&
              (vehicle ? (
                <VehicleProfile
                  data={data}
                  states={query.states}
                  vehicle={vehicle}
                  open={open}
                  tripsTable={tripsTable}
                  recordsTable={recordsTable}
                  onSaved={refresh}
                />
              ) : (
                <EmptyState title="Veículo não encontrado." />
              ))}
            {section === "tracking" && data.me.dashboard === "admin" && can("tracking.view") && (
              <FleetTracking data={data} telemetryState={query.states.telemetry} />
            )}
            {["trips", "requests", "maintenance", "fuels"].includes(section) && (
              <>
                {section === "fuels" && !ownTrip && !canFuelFromProfile && can("fuels.create") && <p className="text-sm text-muted-foreground">Esqueceu de registrar um abastecimento? Solicite ao seu supervisor.</p>}
                <div className={`${mobileFiltersOpen ? "grid" : "hidden"} -m-1 shrink-0 grid-cols-2 gap-2 overflow-visible p-1 sm:flex sm:items-center`}>
                  <FilterSearchInput wrapperClassName="sm:w-80 sm:flex-none" placeholder="Buscar por veículo ou nome" aria-label="Buscar registros" value={search} onValueChange={setSearch} />
                  {section === "requests" && <SearchableSelect value={filter || "all"} onValueChange={(value) => setFilter(value === "all" ? "" : value)} placeholder="Status" allLabel="Todos os status" searchPlaceholder="Buscar status..." options={["waiting", "approved", "in_progress", "completed", "rejected"].map((value) => ({ value, label: fleetLabel[value] }))} className="sm:w-[160px] sm:flex-none" />}
                </div>
                {section === "trips" ? tripsTable(data.trips) : recordsTable(section)}
              </>
            )}
            {section === "checklists" && configsTable("checklists")}
            {section === "notifications" && <NotificacoesContent
              notificationsList={notificationState.notifications}
              onMarkAsRead={notificationState.markRead}
              onMarkAsUnread={notificationState.markUnread}
              onDelete={notificationState.remove}
              onOpenNotification={openNotification}
            />}
            {section === "reports" && <FleetReports data={data} />}
            {section === "settings" && (
              <div className="min-w-0 space-y-6 [@media(max-height:719px)]:space-y-4">
                <SettingsNavigation singleRow
                  sections={availableSettings.map((setting) => ({
                    id: setting.key, label: setting.label,
                    ...({
                      users: { icon: Users, description: "Gerencie usuários e seus acessos ao Frotas" },
                      profiles: { icon: ShieldCheck, description: "Configure níveis de acesso ao sistema" },
                      terms: { icon: FileText, description: "Configure os termos de uso dos veículos" },
                      stations: { icon: Fuel, description: "Cadastre os postos para lembretes de abastecimento" },
                      alerts: { icon: Bell, description: "Defina quem recebe cada tipo de notificação" },
                      maintenance_types: { icon: Wrench, description: "Configure serviços e dados da manutenção" },
                    }[setting.key]!),
                  }))}
                  activeSection={settingsTab}
                  onChange={(tab) => { const params = new URLSearchParams(searchParams.toString()); params.set("tab", tab); router.push(`${pathname}?${params}`, { scroll: false }) }}
                />
                {!availableSettings.length && <EmptyState title="Você não tem permissão para acessar estas configurações." />}
                {settingsTab === "users" && <FleetUsers data={data} onSaved={refresh} />}
                {settingsTab === "alerts" && <FleetAlertSettings data={data} onEdit={(rule) => editConfig("alerts", rule)} onSaved={refresh} />}
                {settingsTab === "profiles" && <FleetProfiles data={data} onEdit={(record) => editConfig("profiles", record)} onView={(record) => open({ kind: "config", config: "profiles", record, readOnly: true })} onDelete={removeConfig} />}
                {["terms", "stations", "maintenance_types"].includes(settingsTab) && configsTable(settingsTab)}
              </div>
            )}
          </>
        )}
        </div>
        {data && modal && (
          <>
            {modal.kind === "vehicle" && (
              <VehicleForm data={data} vehicle={modal.vehicle} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "config" && modal.config === "stations" && (
              <FleetStationForm record={modal.record} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "config" && modal.config === "profiles" && <FleetProfileForm record={modal.record} readOnly={modal.readOnly} onClose={close} onSaved={refresh} />}
            {modal.kind === "config" && modal.config !== "stations" && modal.config !== "profiles" && (
              <ConfigForm
                data={data}
                kind={modal.config}
                record={modal.record}
                onClose={close}
                onSaved={refresh}
              />
            )}
            {modal.kind === "checkin" && (
              <TripFlow
                data={data}
                vehicle={data.vehicles.find((v) => v.id === modal.vehicle.id) ?? modal.vehicle}
                trip={modal.trip}
                onClose={close}
                onSaved={async () => {
                  await refresh()
                  requestAnimationFrame(() =>
                    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" })),
                  )
                }}
              />
            )}
            {modal.kind === "request" && (
              <RequestForm data={data} vehicleId={modal.vehicleId} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "request-detail" && (
              <RequestDetail data={data} record={modal.record} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "maintenance" && (
              <MaintenanceForm
                data={data}
                record={modal.record}
                vehicleId={modal.vehicleId}
                onClose={close}
                onSaved={refresh}
              />
            )}
            {modal.kind === "vehicle-types" && (
              <VehicleTypesDialog data={data} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "fuel" && <FuelForm data={data} vehicleId={modal.vehicleId} onClose={close} onSaved={refresh} />}
            {modal.kind === "trip" && (
              <TripDetail data={data} trip={modal.trip} onClose={close} onSaved={refresh} />
            )}
            {modal.kind === "map" && data.me.dashboard === "admin" && can("tracking.view") && (
              <FleetDialog open onClose={close} title={`Localização · ${modal.vehicle.plate}`} wide className="h-[85dvh] sm:max-w-6xl" bodyClassName="flex flex-col">
                <FleetLoadBoundary name="Localização do veículo" states={[query.states.telemetry]} variant="map" className="min-h-0 flex-1"><VehicleMap fill typeName={data.types.find((type) => type.id === modal.vehicle.typeId)?.name} vehicle={data.vehicles.find((v) => v.id === modal.vehicle.id) ?? modal.vehicle} /></FleetLoadBoundary>
              </FleetDialog>
            )}
            {modal.kind === "qr" && <VehicleQr vehicle={modal.vehicle} onClose={close} />}
            {modal.kind === "record" && (modal.record.kind === "maintenance"
              ? <MaintenanceDetail record={modal.record} data={data} onClose={close} />
              : <RecordDetail record={modal.record} onClose={close} onEdit={modal.record.kind === "checklists" && can("checklists.edit") ? () => editConfig("checklists", modal.record) : undefined} />)}
          </>
        )}
        <ConfirmActionDialog
          open={Boolean(remove)}
          title="Remover registro?"
          description={`${remove?.title ?? ""}. O histórico vinculado será preservado. Veículos com histórico não podem ser removidos.`}
          confirmLabel="Remover"
          busy={removing}
          onOpenChange={(v) => {
            if (!v) setRemove(null)
          }}
          onConfirm={async () => {
            if (!remove) return
            setRemoving(true)
            try {
              await fleetWrite("delete", remove.path)
              await refresh()
              setRemove(null)
              toast.success("Registro removido.")
            } catch (e) {
              toast.error(getApiErrorMessage(e, "Não foi possível remover."))
            } finally {
              setRemoving(false)
            }
          }}
        />
      </main>
  )
}

function VehicleProfile({
  data,
  vehicle: v,
  states,
  open,
  tripsTable,
  recordsTable,
  onSaved,
}: {
  data: FleetData
  vehicle: FleetVehicle
  states: ReturnType<typeof useFleet>["states"]
  open: (v: Modal) => void
  tripsTable: (trips: FleetTrip[]) => ReactNode
  recordsTable: (kind: string, vid?: string) => ReactNode
  onSaved: () => Promise<void>
}) {
  const [tab, setTab] = useState(
      fleetCan(data, "trips.view")
        ? "history"
        : fleetCan(data, "maintenance.view")
          ? "maintenance"
          : fleetCan(data, "requests.view")
            ? "requests"
            : "history",
    ),
    can = (p: string) => fleetCan(data, p)
  const own = data.trips.find(
    (t) => t.status === "active" && t.vehicleId === v.id && t.driverId === data.me.id,
  )
  const appointments = useQuery({
    queryKey: ["fleet-appointments", v.id],
    queryFn: async () =>
      (
        await api.get<{
          data: Array<{ id: string; date: string; time: string; status: string; clientName: string }>
        }>(`/fleet/vehicles/${v.id}/appointments`)
      ).data.data,
    enabled: tab === "appointments" && data.me.dashboard === "admin",
  })
  const trips = data.trips.filter((t) => t.vehicleId === v.id)
  const profileBanner = v.details.photo ? undefined : vehicleVisualUrl(v, data.types.find((type) => type.id === v.typeId)?.name, "profile")
  const lastFuel = data.records
    .filter((record) => record.kind === "fuels" && record.vehicleId === v.id)
    .sort((a, b) => new Date(b.data.registeredAt ?? b.createdAt).getTime() - new Date(a.data.registeredAt ?? a.createdAt).getTime())[0]
  const tabs = [
    ...(can("trips.view") ? [{ id: "history", label: "Histórico", icon: History }] : []),
    ...(can("maintenance.view") ? [{ id: "maintenance", label: "Manutenções", icon: Wrench }] : []),
    ...(can("alerts.view") ? [{ id: "alerts", label: "Alertas", icon: Bell }] : []),
    ...(data.me.dashboard === "admin" ? [{ id: "appointments", label: "Agendamentos", icon: Calendar }] : []),
    ...(can("requests.view") ? [{ id: "requests", label: "Solicitações", icon: ClipboardCheck }] : []),
  ]
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1fr_1.2fr]">
        <Card className="overflow-hidden py-0">
          <div data-testid="vehicle-profile-banner" className="relative isolate flex aspect-[3/1] w-full items-center justify-center overflow-hidden">
            <Image data-testid="vehicle-profile-background" src={profileBanner ?? "/frotas/official-v2/vehicle-profile-background.webp"} alt="" fill sizes="(min-width: 1280px) 45vw, 100vw" className="pointer-events-none object-contain" priority />
            {!profileBanner && <div data-testid="vehicle-profile-image" className="absolute top-[56%] z-10 flex h-[90%] max-h-52 w-3/5 max-w-80 -translate-y-1/2 items-center justify-center [&_img]:object-contain">
              {v.details.photo ? (
                <FleetFile file={v.details.photo} photo />
              ) : (
                <FleetVehicleImage vehicle={v} typeName={data.types.find((type) => type.id === v.typeId)?.name} className="h-full w-full" />
              )}
            </div>}
            <div className="absolute right-3 top-3 z-20 flex items-center gap-2">
              {can("vehicles.edit") && <Button variant="ghost" size="sm" className="bg-background/90 shadow-sm hover:bg-background max-sm:size-8 max-sm:p-0" onClick={() => open({ kind: "vehicle", vehicle: v })}>
                <Pencil className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">Editar veículo</span>
              </Button>}
              <Button variant="ghost" size="sm" className="bg-background/90 shadow-sm hover:bg-background max-sm:size-8 max-sm:p-0" onClick={() => open({ kind: "qr", vehicle: v })}>
                <QrCode className="h-4 w-4" />
                <span className="sr-only sm:not-sr-only">QR code</span>
              </Button>
            </div>
          </div>
          <CardContent className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-4 text-sm">
              {[
                ["Quilometragem", fleetKm(v.telemetry?.odometer)],
                [
                  "Ignição",
                  v.telemetry?.ignition == null
                    ? "Sem leitura"
                    : v.telemetry.ignition
                      ? "Ligada"
                      : "Desligada",
                ],
                ["Marca / modelo", `${v.details.brand || ""} ${v.model || "—"}`],
                ["Fabricação / modelo", `${v.year ?? "—"} / ${v.details.modelYear ?? "—"}`],
                ["Cor", v.color || "—"],
                ["Tipo", data.types.find((t) => t.id === v.typeId)?.name ?? "—"],
                ["Combustível", v.details.fuel || "—"],
                [
                  "Último abastecimento",
                  !can("fuels.view")
                    ? "—"
                    : states.fuels.isPending
                      ? "Carregando…"
                      : states.fuels.isError
                        ? "Não foi possível carregar"
                        : lastFuel
                          ? fleetDate(lastFuel.data.registeredAt ?? lastFuel.createdAt)
                          : "Nenhum abastecimento registrado",
                ],
                ["Chassi", v.details.vin || "—"],
                ["Renavam", v.details.renavam || "—"],
              ].map(([label, value]) => (
                <div key={label}>
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <div className="mt-1 break-words font-medium">{(label === "Último abastecimento" && can("fuels.view") && states.fuels.isPending && !states.fuels.data) || (["Quilometragem", "Ignição"].includes(label) && states.telemetry.isPending && !states.telemetry.data) ? <Skeleton className="h-5 w-24" aria-label={`Carregando ${label.toLocaleLowerCase("pt-BR")}`} /> : value}</div>
                </div>
              ))}
            </div>
            {v.activeTrip && (
              <div className="rounded-lg bg-primary/5 p-3 text-sm">
                <p className="font-semibold">Em uso com {v.activeTrip.driverName}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Saída {fleetDate(v.activeTrip.startedAt)} · {fleetKm(v.activeTrip.startOdometer)}
                </p>
                {own && can("trips.edit") && (
                  <Button
                    className="mt-3 w-full"
                    onClick={() => open({ kind: "checkin", vehicle: v, trip: own })}
                  >
                    Fazer checkout
                  </Button>
                )}
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">Motorista responsável</p>
              <p className="mt-1 text-sm">{v.responsibleDriverName || "Sem motorista responsável"}</p>
            </div>
            {v.details.notes && (
              <div>
                <p className="text-xs text-muted-foreground">Observação</p>
                <p className="mt-1 text-sm">{v.details.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>
        {data.me.dashboard === "admin" && fleetCan(data, "tracking.view") && <div className="grid min-w-0">
          <FleetLoadBoundary name="Localização atual" states={[states.telemetry]} variant="map" className="h-full"><VehicleMap typeName={data.types.find((type) => type.id === v.typeId)?.name} vehicle={v} fill /></FleetLoadBoundary>
        </div>}
      </div>
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <div className="w-full overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <TabsList className="flex h-auto min-w-full w-max justify-start gap-2 overflow-visible bg-transparent p-0 lg:w-full [&_[data-slot=tabs-indicator]]:hidden">
            {tabs.map((t) => (
              <TabsTrigger key={t.id} value={t.id} onFocus={(event) => event.currentTarget.focus({ preventScroll: true })} className="h-10 w-36 shrink-0 cursor-pointer rounded-full bg-muted px-4 py-2 text-sm transition-[background-color,color,transform] duration-300 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground lg:w-auto lg:min-w-0 lg:flex-1">
                <t.icon className="h-4 w-4" />
                <span className="font-semibold">{t.label}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="history" className="mt-4">
          <FleetLoadBoundary name="Histórico de uso" states={[states.trips]} columns={7}>{tripsTable(trips)}</FleetLoadBoundary>
        </TabsContent>
        <TabsContent value="maintenance" className="mt-4">
          <FleetLoadBoundary name="Manutenções" states={[states.maintenance]} columns={6}>{recordsTable("maintenance", v.id)}</FleetLoadBoundary>
        </TabsContent>
        <TabsContent value="requests" className="mt-4">
          <FleetLoadBoundary name="Solicitações" states={[states.requests]} columns={6}>{recordsTable("requests", v.id)}</FleetLoadBoundary>
        </TabsContent>
        <TabsContent value="alerts" className="mt-4">
          <FleetLoadBoundary name="Alertas do veículo" states={[states.configs]} columns={3}>
            {can("alerts.view") && <FleetVehicleAlerts data={data} vehicle={v} onSaved={onSaved} />}
          </FleetLoadBoundary>
        </TabsContent>
        <TabsContent value="appointments" className="mt-4">
          {appointments.isLoading ? (
            <FleetSkeleton name="agendamentos" columns={4} toolbar={false} />
          ) : appointments.isError && !appointments.data ? (
            <div role="alert"><p>Não foi possível carregar os agendamentos.</p><Button variant="outline" onClick={() => void appointments.refetch()}>Tentar novamente</Button></div>
          ) : (
            <FleetTable
              icon={Building2}
              headers={["Cliente", "Data", "Status", "Ações"]}
              rows={(appointments.data ?? []).map((a) => ({
                id: a.id,
                cells: [
                  a.clientName,
                  `${fleetDate(a.date)} ${a.time}`,
                  a.status === "completed" ? "Realizado" : fleetLabel[a.status] ?? a.status,
                  <Button key="open" variant="ghost" size="sm" asChild>
                    <a
                      href={`${portalIsProduction() ? "https://crm.depcleanrs.com.br" : ""}/agendamentos/${encodeURIComponent(a.id)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Ver agendamento
                    </a>
                  </Button>,
                ],
              }))}
            />
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
function TripDetail({
  data,
  trip,
  onClose,
  onSaved,
}: {
  data: FleetData
  trip: FleetTrip
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false),
    [incidents, setIncidents] = useState<Incident[]>(trip.incidents),
    [busy, setBusy] = useState(false)
  const vehicle = data.vehicles.find((v) => v.id === trip.vehicleId)
  const items = trip.checklist?.items ?? []
  const approved = items.filter((item) => trip.checklist.answers[item.id] === true).length
  const rejected = items.filter((item) => trip.checklist.answers[item.id] === false).length
  const metrics = [
    { label: "Motorista", value: trip.driverName },
    { label: "Saída", value: fleetDate(trip.startedAt) },
    { label: "Retorno", value: fleetDate(trip.endedAt) },
    { label: "Distância", value: fleetKm(trip.endOdometer != null && trip.startOdometer != null ? Math.max(0, trip.endOdometer - trip.startOdometer) : null) },
  ]
  return (
    <FleetDialog
      open
      onClose={onClose}
      title={`Registro de uso · ${vehicle?.plate ?? "Veículo"}`}
      titleAddonPosition="inline"
      titleAddon={<><FleetStatus status={trip.status} />{trip.simulated && <Badge variant="secondary">Simulação</Badge>}</>}
      wide
    >
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-xl bg-muted/40 p-4 sm:grid-cols-4">
          {metrics.map(({ label, value }) => <div key={label} className="min-w-0 space-y-1">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="break-words text-sm font-normal leading-relaxed">{value}</dd>
          </div>)}
        </dl>
        <Accordion type="single" collapsible className="rounded-xl border px-3">
          <AccordionItem value="checklist">
            <AccordionTrigger className="cursor-pointer items-center gap-2 py-3 hover:no-underline [&>svg]:translate-y-0">
              <span className="min-w-0 flex-1">Checklist realizado</span>
              <span className="ml-auto flex shrink-0 flex-col items-end gap-1.5 sm:flex-row">
                <Badge variant="secondary" className="bg-green-100 text-green-700 hover:bg-green-100">{approved} {approved === 1 ? "aprovado" : "aprovados"}</Badge>
                <Badge variant="secondary" className="bg-red-100 text-red-700 hover:bg-red-100">{rejected} {rejected === 1 ? "recusado" : "recusados"}</Badge>
              </span>
            </AccordionTrigger>
            <AccordionContent>
              {items.length ? <div className="grid gap-2 sm:grid-cols-2">
                {items.map((item) => {
                  const answer = trip.checklist.answers[item.id]
                  const StatusIcon = answer === true ? CheckCircle2 : answer === false ? XCircle : CircleHelp
                  return <div key={item.id} className="flex items-start gap-2 rounded-lg bg-muted/30 p-3 text-sm">
                    <StatusIcon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${answer === true ? "text-green-600" : answer === false ? "text-red-600" : "text-muted-foreground"}`} />
                    <span className="min-w-0 flex-1">{item.label}</span>
                    <span className="sr-only">{answer === true ? "Aprovado" : answer === false ? "Recusado" : "Sem resposta"}</span>
                  </div>
                })}
              </div> : <p className="text-sm text-muted-foreground">Nenhum item registrado.</p>}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        {trip.status === "completed" && <FleetTripRoute tripId={trip.id} vehicle={vehicle} typeName={data.types.find((type) => type.id === vehicle?.typeId)?.name} />}
        {fleetCan(data, "incidents.view") && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-semibold">Ocorrências</h3>
              {fleetCan(data, "incidents.edit") && trip.status === "completed" && (
                <Button size="sm" variant="outline" onClick={() => setEditing(!editing)}>
                  {editing ? "Cancelar edição" : "Editar ocorrências"}
                </Button>
              )}
            </div>
            {editing ? (
              <>
                <IncidentFields value={incidents} onChange={setIncidents} finalAction={(uploading) =>
                <Button
                  disabled={busy || uploading}
                  onClick={async () => {
                    setBusy(true)
                    try {
                      await fleetWrite("patch", `trips/${trip.id}/incidents`, {
                        revision: trip.revision,
                        incidents,
                      })
                      await onSaved()
                      onClose()
                    } catch (e) {
                      toast.error(getApiErrorMessage(e, "Não foi possível editar."))
                    } finally {
                      setBusy(false)
                    }
                  }}
                >
                  Salvar ocorrências
                </Button>
                } />
              </>
            ) : trip.incidents.length ? (
              trip.incidents.map((i) => (
                <div className="space-y-3 rounded-xl border p-4" key={i.id}>
                  <p className="whitespace-pre-wrap text-sm">{i.description}</p>
                  <div className="flex flex-wrap gap-2">
                    {i.attachments.map((file) => (
                      <FleetFile key={file.id} file={file} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma ocorrência registrada.</p>
            )}
          </div>
        )}
        {fleetCan(data, "fuels.view") && <FleetTripFuels tripId={trip.id} />}
      </div>
    </FleetDialog>
  )
}
function RecordDetail({ record: r, onClose, onEdit }: { record: FleetRecord; onClose: () => void; onEdit?: () => void }) {
  return (
    <FleetDialog
      open
      onClose={onClose}
      title={r.name}
      wide={r.kind === "terms"}
      className={onEdit ? "[&_[data-slot=dialog-header]]:pr-24 sm:[&_[data-slot=dialog-header]]:pr-24" : undefined}
      titleAddon={onEdit ? <Button type="button" variant="ghost" size="icon" className="absolute right-14 top-4 size-8 rounded-full text-muted-foreground hover:text-foreground" aria-label="Editar checklist" title="Editar checklist" onClick={onEdit}><Pencil className="size-4" /></Button> : undefined}
    >
      <div className="space-y-4">
        {r.kind === "terms" ? (
          <iframe
            title="Termo de responsabilidade"
            sandbox=""
            srcDoc={r.data.html}
            className="h-[60vh] w-full rounded-lg border"
          />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(r.data)
                .filter(
                  ([key, value]) =>
                    ["string", "number", "boolean"].includes(typeof value) &&
                    !["typeId", "vehicleId", "tripId", "requestId", "maintenanceId", "simulated", "previewSeedKey"].includes(key),
                )
                .map(([key, value]) => (
                  <div key={key} className="rounded-lg border p-3">
                    <p className="text-xs text-muted-foreground">
                      {(
                        {
                          notes: "Observações",
                          amount: "Valor",
                          executedAt: "Data da execução",
                          odometer: "Quilometragem",
                          odometerObservedAt: "Leitura da quilometragem",
                          nextOdometer: "Próxima quilometragem",
                          nextDate: "Próxima data",
                          invoiceUnavailableReason: "Motivo da ausência de nota",
                          name: "Nome",
                          active: "Ativo",
                          locationName: "Local",
                          registeredAt: "Registrado em",
                          dashboard: "Dashboard",
                          typeName: "Tipo",
                        } as Record<string, string>
                      )[key] ?? key}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">
                      {key === "amount"
                        ? fleetMoney(Number(value))
                        : typeof value === "boolean"
                          ? value
                            ? "Sim"
                            : "Não"
                          : ["executedAt", "nextDate", "registeredAt", "odometerObservedAt"].includes(key)
                            ? fleetDate(String(value))
                            : ["odometer", "nextOdometer"].includes(key)
                              ? fleetKm(Number(value))
                              : key === "dashboard"
                                ? value === "admin"
                                  ? "Administrador"
                                  : "Motorista"
                                : String(value)}
                    </p>
                  </div>
                ))}
            </div>
            {r.data.items && (
              <ul className="space-y-2">
                {r.data.items.map((item: any) => (
                  <li key={item.id} className="rounded-lg border p-3 text-sm">
                    {item.label}
                    {item.required ? " *" : ""}
                  </li>
                ))}
              </ul>
            )}
            {r.data.permissions && (
              <div className="flex flex-wrap gap-2">
                {r.data.permissions.map((p: string) => (
                  <Badge key={p} variant="outline">
                    {p
                      .split(".")
                      .map((part) => fleetLabel[part] ?? part)
                      .join(" · ")}
                  </Badge>
                ))}
              </div>
            )}
            {r.data.fields?.map((f: any) => (
              <p key={f.id} className="text-sm">
                {f.name} · {({ text: "Texto", number: "Número", mileage: "Quilometragem", date: "Data / prazo" } as Record<string, string>)[f.type] ?? f.type}
                {f.required ? " · obrigatório" : ""}
              </p>
            ))}
            {r.data.values &&
              Object.entries(r.data.values).map(([key, value]) => (
                <p key={key} className="text-sm">
                  {r.data.fieldDefinitions?.find((field: { id: string; name: string }) => field.id === key)
                    ?.name ?? key}
                  : {String(value)}
                </p>
              ))}
            <div className={r.kind === "fuels" ? "space-y-2" : "flex flex-wrap gap-2"}>
              {[...(r.data.attachments ?? []), ...(r.data.invoice ? [r.data.invoice] : [])].map(
                (file: FleetAttachment) => (
                  <FleetFile key={file.id} file={file} variant={r.kind === "fuels" ? "row" : "button"} description="Salvo no abastecimento" />
                ),
              )}
            </div>
            {r.kind !== "fuels" && r.data.position && (
              <p className="text-xs text-muted-foreground">
                Coordenadas registradas: {r.data.position.latitude}, {r.data.position.longitude}
              </p>
            )}
          </>
        )}
        {r.kind !== "fuels" && <p className="text-xs text-muted-foreground">
          Atualizado em {fleetDate(r.updatedAt)} · Versão {r.revision}
        </p>}
      </div>
    </FleetDialog>
  )
}
function VehicleQr({ vehicle, onClose }: { vehicle: FleetVehicle; onClose: () => void }) {
  const [qr, setQr] = useState("")
  const url =
    typeof window !== "undefined" && /depcleanrs\.com\.br$/.test(window.location.hostname)
      ? `https://frotas.depcleanrs.com.br/frotas/checkin?vehicle=${encodeURIComponent(vehicle.id)}`
      : typeof window !== "undefined"
        ? `${window.location.origin}/frotas/checkin?vehicle=${encodeURIComponent(vehicle.id)}`
        : ""
  useEffect(() => {
    void QRCode.toDataURL(url, { width: 640, margin: 2, errorCorrectionLevel: "M" }).then(setQr)
  }, [url])
  return (
    <FleetDialog open onClose={onClose} title={`QR code · ${vehicle.plate}`}>
      <div className="space-y-4 text-center">
        {qr && (
          <img src={qr} alt={`QR code de acesso ao veículo ${vehicle.plate}`} className="mx-auto w-64" />
        )}
        <p className="text-sm text-muted-foreground">
          Ao escanear, o motorista entra com seu login e acessa o check-in deste veículo.
        </p>
        <Input readOnly value={url} aria-label="Link do check-in" />
        {qr && (
          <Button asChild>
            <a href={qr} download={`checkin-${vehicle.plate}.png`}>
              Baixar QR code
            </a>
          </Button>
        )}
      </div>
    </FleetDialog>
  )
}
