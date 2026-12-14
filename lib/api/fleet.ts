import { api } from "@/lib/api/client"
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { getStoredUser } from "@/lib/auth/session"
import type { AxiosError } from "axios"

export type FleetAttachment = { id: string; name: string; url: string; mimeType: string }
export type Incident = { id: string; description: string; attachments: FleetAttachment[] }
export type FleetRecord = {
  id: string
  kind: string
  vehicleId: string
  driverId: string
  name: string
  status: string
  data: Record<string, any>
  revision: number
  createdAt: string
  updatedAt: string
}
export type FleetTrip = {
  id: string
  vehicleId: string
  driverId: string
  driverName: string
  status: "active" | "completed"
  startedAt: string
  endedAt: string | null
  startOdometer: number | null
  endOdometer: number | null
  acceptance: { html: string; acceptedAt: string }
  checklist: {
    items: Array<{ id: string; label: string; required: boolean }>
    answers: Record<string, boolean>
  }
  incidents: Incident[]
  revision: number
  simulated?: boolean
}
export type FleetVehicle = {
  id: string
  typeId: string
  plate: string
  model: string
  color: string
  year: number | null
  details: {
    photo?: FleetAttachment | null
    brand?: string
    modelYear?: number | null
    vin?: string
    renavam?: string
    fuel?: string
    notes?: string
    checklistId?: string | null
    termId?: string | null
    responsibleDriverId?: string | null
    requireCheckinForIgnition?: boolean
    wialonUnitId?: number | null
  }
  detailsRevision: number
  responsibleDriverName?: string | null
  telemetry: {
    unitId: number
    name: string
    latitude: number | null
    longitude: number | null
    speed: number | null
    heading?: number | null
    ignition: boolean | null
    odometer: number | null
    observedAt: string | null
    fresh: boolean
    fuelLevels?: Array<{ sensorId: number; name: string; value: number | null; unit: string }>
  } | null
  activeTrip: Pick<
    FleetTrip,
    "id" | "vehicleId" | "driverId" | "driverName" | "startedAt" | "startOdometer" | "status"
  > | null
}
export type FleetMaintenanceForecast = { id: string; vehicleId: string; typeId: string; name: string; nextDate: string | null; nextOdometer: number | null }
export type FleetData = {
  me: { id: string; name: string; permissions: string[]; dashboard: "admin" | "driver"; profileId: string }
  types: Array<{ id: string; name: string }>
  vehicles: FleetVehicle[]
  configs: FleetRecord[]
  trips: FleetTrip[]
  records: FleetRecord[]
  maintenanceForecasts?: FleetMaintenanceForecast[]
  integration: {
    monthlyEmail?: { configured: boolean; dryRun: boolean; scheduled: boolean }
    configured: boolean
    mode: string
    commandsEnabled: false
    error: string
    updatedAt: string
    units: Array<{
      unitId: number
      name: string
      plate: string
      commands: Array<{ name: string; type: string }>
      hardware: number | null
    }>
  }
}
export type FleetPart = "vehicles" | "configs" | "trips" | "requests" | "maintenance" | "fuels" | "notifications" | "telemetry"
export async function getFleet(includeTelemetry = true, part?: FleetPart) {
  return (
    await api.get<{ success: true; data: FleetData }>("/fleet/bootstrap", {
      params: { telemetry: includeTelemetry ? undefined : "false", part },
    })
  ).data.data
}
export function useFleetSession(enabled = true) {
  const userId = getStoredUser()?.id
  const query = useQuery({
    queryKey: ["fleet", "session", userId],
    queryFn: async () => (await api.get<{ data: FleetData["me"] }>("/fleet/session")).data.data,
    enabled: enabled && Boolean(userId),
    staleTime: 60_000,
    placeholderData: undefined,
  })
  return { ...query, data: (query.error as AxiosError | null)?.response?.status === 403 ? undefined : query.data }
}
export function useFleet(enabled = true, includeTelemetry = true, pathname = "/frotas", settingsTab = "") {
  const session = useFleetSession(enabled)
  const client = useQueryClient()
  const page = pathname.split("/")[2] ?? ""
  const required: FleetPart[] = page === "configuracoes" ? settingsTab === "alerts" ? ["configs", "vehicles"] : ["configs"]
    : page === "checklists" ? ["configs", "vehicles"]
    : page === "notificacoes" ? ["notifications"]
    : page === "solicitacoes" ? ["vehicles", "configs", "requests"]
    : page === "manutencoes" ? ["vehicles", "configs", "maintenance"]
    : page === "abastecimentos" ? ["vehicles", "trips", "fuels"]
    : page === "historico" ? ["vehicles", "trips"]
    : page === "relatorios" ? ["vehicles"]
    : page === "veiculos" && pathname.split("/")[3] ? ["vehicles", "configs", "trips", "requests", "maintenance", "fuels", "notifications"]
    : page === "veiculos" || page === "rastreamento" ? ["vehicles", "configs", "trips"]
    : ["vehicles", "configs", "trips", "requests", "maintenance"]
  const parts: FleetPart[] = ["vehicles", "configs", "trips", "requests", "maintenance", "fuels", "notifications", "telemetry"]
  const telemetryEnabled = includeTelemetry && ["", "veiculos", "rastreamento", "historico", "abastecimentos", "checkin"].includes(page)
  const results = useQueries({ queries: parts.map((part) => ({
    queryKey: ["fleet", "resource", session.data?.id, part],
    queryFn: async () => {
      const result = await getFleet(part === "telemetry", part)
      if (part === "telemetry" && result.integration.error) throw new Error(result.integration.error)
      return result
    },
    enabled: enabled && Boolean(session.data) && (part === "telemetry" ? telemetryEnabled : required.includes(part) || part === "notifications"),
    staleTime: part === "telemetry" ? 10_000 : 60_000,
    refetchInterval: part === "telemetry" || part === "notifications" ? 30_000 : false,
    placeholderData: undefined,
  })) })
  const states = Object.fromEntries(parts.map((part, index) => [part, results[index]])) as Record<FleetPart, typeof results[number]>
  const cached = (part: FleetPart) => states[part].data ?? client.getQueryData<FleetData>(["fleet", "resource", session.data?.id, part])
  const telemetry = cached("telemetry")
  const baseVehicles = cached("vehicles")?.vehicles ?? []
  const data: FleetData | undefined = session.data ? {
    me: session.data,
    types: cached("vehicles")?.types ?? [],
    vehicles: baseVehicles.map((vehicle) => ({ ...vehicle, telemetry: telemetry?.vehicles.find((live) => live.id === vehicle.id)?.telemetry ?? vehicle.telemetry })),
    configs: cached("configs")?.configs ?? [],
    trips: cached("trips")?.trips ?? [],
    records: (["requests", "maintenance", "fuels", "notifications"] as FleetPart[]).flatMap((part) => cached(part)?.records ?? []),
    maintenanceForecasts: cached("maintenance")?.maintenanceForecasts ?? [],
    integration: { monthlyEmail: cached("configs")?.integration.monthlyEmail, ...(telemetry?.integration ?? { configured: false, mode: "read_only", commandsEnabled: false as const, error: "", updatedAt: "", units: [] }), error: telemetryEnabled && states.telemetry.error ? states.telemetry.error.message : "" },
  } : undefined
  const firstError = required.map((part) => states[part]).find((state) => state.isError && !state.data)
  const pageParts = page === "veiculos" || page === "rastreamento" ? ["vehicles" as const] : required
  const pageError = pageParts.map((part) => states[part]).find((state) => state.isError && !state.data)
  return {
    data, states,
    isLoading: session.isLoading || (page !== "" && pageParts.some((part) => !states[part].data && states[part].isPending)),
    isError: session.isError && !session.data || page !== "" && Boolean(pageError),
    error: session.error ?? pageError?.error ?? firstError?.error,
    isFetching: session.isFetching || results.some((state) => state.isFetching),
    isStaleError: required.some((part) => states[part].isError && Boolean(states[part].data)),
    refetch: async () => { await Promise.all([session.refetch(), ...results.filter((state) => state.isEnabled).map((state) => state.refetch())]) },
  }
}
export const fleetWrite = async (method: "post" | "patch" | "delete", path: string, body?: unknown) =>
  (await api.request({ method, url: `/fleet/${path}`, data: body })).data
export async function uploadFleetFiles(files: FileList | File[]) {
  const form = new FormData()
  Array.from(files).forEach((file) => form.append("files", file))
  return (
    await api.post<{ success: true; data: FleetAttachment[] }>("/fleet/attachments", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
  ).data.data
}
export const fleetCan = (data: FleetData, permission: string) => data.me.permissions.includes(permission)
export const fleetLabel: Record<string, string> = {
  notifications: "Notificações",
  export: "Exportar",
  scheduled: "Agendado",
  rescheduled: "Reagendado",
  cancelled: "Cancelado",
  partially_completed: "Realizado parcialmente",
  not_completed: "Não realizado",
  awaiting_schedule: "Aguardando agendamento",
  dashboard: "Dashboard",
  vehicles: "Veículos",
  tracking: "Rastreamento",
  trips: "Histórico de uso",
  checklists: "Checklists",
  maintenance_types: "Tipos de manutenção",
  maintenance: "Manutenções",
  requests: "Solicitações",
  fuels: "Abastecimentos",
  alerts: "Alertas",
  reports: "Relatórios",
  users: "Usuários",
  profiles: "Perfis de permissão",
  terms: "Termos",
  stations: "Postos",
  waiting: "Aguardando",
  approved: "Aprovada",
  in_progress: "Em andamento",
  completed: "Concluída",
  rejected: "Recusada",
  active: "Em uso",
  view: "Visualizar",
  create: "Criar",
  edit: "Editar",
  delete: "Remover",
  incidents: "Ocorrências",
}
export const fleetRoutes = [
  { key: "dashboard", path: "/frotas", label: "Dashboard", icon: "dashboard" },
  { key: "vehicles", path: "/frotas/veiculos", label: "Veículos", icon: "truck" },
  { key: "tracking", path: "/frotas/rastreamento", label: "Rastreamento", icon: "map" },
  { key: "trips", path: "/frotas/historico", label: "Histórico de uso", icon: "history" },
  { key: "requests", path: "/frotas/solicitacoes", label: "Solicitações", icon: "clipboard" },
  { key: "maintenance", path: "/frotas/manutencoes", label: "Manutenções", icon: "wrench" },
  { key: "fuels", path: "/frotas/abastecimentos", label: "Abastecimentos", icon: "fuel" },
  { key: "checklists", path: "/frotas/checklists", label: "Checklists", icon: "check" },
  { key: "reports", path: "/frotas/relatorios", label: "Relatórios", icon: "chart" },
]
export const fleetSettingsSections = [
  { key: "users", label: "Usuários do Sistema", permissions: ["users.view"] },
  { key: "profiles", label: "Perfis de Permissões", permissions: ["profiles.view"] },
  { key: "terms", label: "Termos", permissions: ["terms.view"] },
  { key: "stations", label: "Postos", permissions: ["stations.view"] },
  { key: "alerts", label: "Alertas", permissions: ["alerts.view"] },
  { key: "maintenance_types", label: "Tipos de manutenção", permissions: ["maintenance_types.view"] },
]
export const fleetMoney = (value: number) =>
  (value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
export const fleetKm = (value: number | null | undefined) =>
  value == null ? "Sem leitura" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`
export const fleetDate = (value: string | null | undefined) =>
  value
    ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleString(
        "pt-BR",
        value.length === 10 ? { dateStyle: "short" } : { dateStyle: "short", timeStyle: "short" },
      )
    : "—"
