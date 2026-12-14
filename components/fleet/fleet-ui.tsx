"use client"
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEventHandler,
} from "react"
import { useQuery } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import Image from "next/image"
import {
  FileText,
  Loader2,
  Eye,
  Edit,
  Trash2,
  Truck,
  Navigation,
  Clock3,
  CircleCheck,
  CircleAlert,
  MapPin,
  CheckCircle2,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import {
  fleetDate,
  fleetKm,
  uploadFleetFiles,
  type FleetAttachment,
  type FleetVehicle,
} from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { AttachmentPicker } from "@/components/ui/attachment-picker"
import { SavedAttachmentRow } from "@/components/ui/saved-attachment-row"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Card, CardContent } from "@/components/ui/card"
import { FormDialog, type FormDialogProps } from "@/components/ui/form-dialog"
import { FormField } from "@/components/ui/form-field"
import { SettingsRowActions } from "@/components/configuracoes/settings-row-actions"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DataPagination } from "@/components/ui/data-pagination"
import { EmptyState, TableEmptyState } from "@/components/ui/empty-state"
import { FleetVehicleImage } from "./fleet-vehicle-image"
import { vehicleVisualUrl } from "@/lib/fleet-vehicle-visuals"
import { FleetSkeleton } from "./fleet-loading"
const FleetMap = dynamic(() => import("./fleet-map").then((module) => module.FleetMap), { ssr: false, loading: () => <FleetSkeleton name="mapa" variant="map" className="h-full" /> })

const FleetFieldLabel = createContext<string | undefined>(undefined)
export function FleetField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <FleetFieldLabel.Provider value={label}>
      <FormField label={label}>{children}</FormField>
    </FleetFieldLabel.Provider>
  )
}
export function FleetSelect({
  value,
  onChange,
  options,
  placeholder = "Selecione",
  disabled = false,
  id,
}: {
  value: string
  onChange: (value: string) => void
  options: Array<{ value: string; label: string }>
  placeholder?: string
  id?: string
  disabled?: boolean
}) {
  const fieldLabel = useContext(FleetFieldLabel)
  return (
    <SearchableSelect
      id={id}
      ariaLabel={fieldLabel ?? placeholder}
      value={value}
      onValueChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
      searchPlaceholder="Buscar..."
      emptyMessage="Nenhum resultado."
      includeAll={false}
      options={[{ value: "", label: placeholder }, ...options.filter((option) => option.value !== "")]}
      className="w-full min-w-0"
    />
  )
}
export function FleetStatus({ status }: { status: string }) {
  const labels: Record<string, string> = {
    active: "Em uso",
    available: "Disponível",
    waiting: "Aguardando",
    approved: "Aprovada",
    in_progress: "Em andamento",
    completed: "Concluída",
    rejected: "Recusada",
    fresh: "Sinal recente",
    stale: "Última posição",
    overdue: "Vencida",
    no_position: "Sem localização",
  }
  return (
    <Badge
      variant="secondary"
      className={
        status === "active" || status === "fresh" || status === "completed"
          ? "bg-green-100 text-green-700 hover:bg-green-100"
          : status === "rejected" || status === "overdue"
            ? "bg-red-100 text-red-700 hover:bg-red-100"
            : status === "waiting" || status === "stale"
              ? "bg-amber-100 text-amber-700 hover:bg-amber-100"
              : "bg-blue-100 text-blue-700 hover:bg-blue-100"
      }
    >
      {labels[status] ?? status}
    </Badge>
  )
}
export function FleetDialog(props: FormDialogProps) {
  return <FormDialog {...props} />
}
const AttachmentUploads = createContext<{ busy: boolean; onBusyChange: (busy: boolean) => void } | null>(null)

export function FleetAttachmentDialog({ attachments, details, children, onSubmit, busy = false, saveLabel = "Salvar", disabled = false, attachmentsDisabled = false, validateDetails, readOnly = false, footerStart, ...props }: Omit<FormDialogProps, "footer" | "onSubmit"> & {
  attachments: ReactNode
  details?: ReactNode
  onSubmit: FormEventHandler<HTMLFormElement>
  saveLabel?: string
  disabled?: boolean
  attachmentsDisabled?: boolean
  validateDetails?: (step: number) => boolean
  readOnly?: boolean
  footerStart?: ReactNode
}) {
  const [step, setStep] = useState(0)
  const [uploads, setUploads] = useState(0)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { body.current?.closest('[data-slot="form-dialog-body"]')?.scrollTo({ top: 0 }) }, [step])
  const onBusyChange = useCallback((uploading: boolean) => setUploads((count) => Math.max(0, count + (uploading ? 1 : -1))), [])
  const pending = busy || uploads > 0
  const attachmentStep = details ? 2 : 1
  const actions = <>
    <Button type="button" variant="outline" disabled={pending} onClick={step === 0 ? props.onClose : () => setStep((current) => current - 1)}>{step === 0 ? "Cancelar" : "Voltar"}</Button>
    <Button key={step} type="submit" disabled={pending || disabled || (step === attachmentStep && attachmentsDisabled)}>{busy ? "Salvando…" : uploads > 0 ? "Enviando anexos…" : step < attachmentStep ? "Continuar" : saveLabel}</Button>
  </>
  return <AttachmentUploads.Provider value={{ busy: pending, onBusyChange }}>
    <FleetDialog {...props} busy={pending} onSubmit={readOnly ? undefined : (event) => {
      if (pending) { event.preventDefault(); return }
      if (step < attachmentStep) {
        event.preventDefault()
        if (event.currentTarget.reportValidity() && (!validateDetails || validateDetails(step))) setStep((current) => current + 1)
      } else onSubmit(event)
    }} footer={footerStart ? <div className="flex w-full flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 text-left text-xs text-muted-foreground">{footerStart}</div>
      {!readOnly && <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>}
    </div> : readOnly ? undefined : actions}>
      <div ref={body} key={step} data-slot="attachment-step" className="space-y-4">{step === 0 || readOnly ? children : step === attachmentStep ? attachments : details}</div>
    </FleetDialog>
  </AttachmentUploads.Provider>
}
export function FleetActions({
  items,
}: {
  items: Array<{ label: string; onClick: () => void; destructive?: boolean }>
}) {
  return <SettingsRowActions items={items.map((item) => ({ ...item, label: item.destructive ? "Excluir" : item.label, icon: item.destructive ? Trash2 : item.label === "Editar" ? Edit : Eye }))} />
}

export function FleetTable({
  headers,
  rows,
  empty = "Nenhum registro encontrado.",
  search = "",
  icon: Icon = FileText,
}: {
  headers: string[]
  rows: Array<{ id: string; search?: string; cells: ReactNode[]; icon?: ReactNode; onClick?: () => void }>
  icon?: LucideIcon | false
  empty?: string
  search?: string
}) {
  const [page, setPage] = useState(1),
    [size, setSize] = useState(10)
  const filtered = rows.filter((r) =>
    (r.search ?? "").toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR")),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / size)),
    current = Math.min(page, pages)
  return (
    <div className="flex min-w-0 min-h-0 flex-1 flex-col gap-4">
        <div className="rounded-md md:min-h-0 md:flex-1 md:overflow-hidden">
          <Table containerClassName="md:h-full" onSortChange={() => setPage(1)}>
            <TableHeader>
              <TableRow>
                {headers.map((h, i) => (
                  <TableHead key={`${h}-${i}`} className={h === "Ações" ? "px-4 text-right" : "px-4"}>
                    {h}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody page={filtered.length ? current : undefined} pageSize={filtered.length ? size : undefined}>
              {!filtered.length && <TableEmptyState colSpan={headers.length} title={empty} />}
              {filtered.map((row) => (
                <TableRow
                  key={row.id}
                  className={row.onClick ? "cursor-pointer" : undefined}
                  onClick={row.onClick ? (event) => {
                    if ((event.target as HTMLElement).closest("a, button, input, select, textarea, summary, [role='button'], [role='menuitem'], [role='checkbox']")) return
                    row.onClick?.()
                  } : undefined}
                >
                  {row.cells.map((cell, i) => (
                    <TableCell key={i} className={headers[i] === "Ações" ? "px-4 py-3 text-right" : "px-4 py-3"}>
                      {i === 0 && Icon !== false ? <div className="flex items-center gap-3"><span data-slot="fleet-row-icon" className="flex size-10 shrink-0 items-center justify-center text-primary">{row.icon ?? <Icon aria-hidden="true" className="size-5" />}</span><div className="min-w-0 font-medium">{cell}</div></div> : cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      <DataPagination
        currentPage={current}
        totalPages={pages}
        pageSize={size}
        totalItems={filtered.length}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setSize(s)
          setPage(1)
        }}
      />
    </div>
  )
}
export function FleetUpload({
  value,
  onChange,
  single = false,
  label = "Fotos e anexos",
  onBusyChange,
}: {
  value: FleetAttachment[]
  onChange: (value: FleetAttachment[]) => void
  single?: boolean
  label?: string
  onBusyChange?: (busy: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  const uploads = useContext(AttachmentUploads)
  const uploading = useRef(false)
  const upload = async (selected: File[]) => {
    if (!selected.length || uploading.current) return
    const limit = single ? 1 : 12 - value.length
    if (selected.length > limit) {
      toast.error(single ? "Selecione apenas um arquivo." : "Você pode adicionar até 12 anexos.")
      return
    }
    if (selected.some((file) => file.size > 10 * 1024 * 1024 || !/^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/.test(file.type))) {
      toast.error("Não foi possível anexar. Use fotos ou PDF de até 10 MB.")
      return
    }
    uploading.current = true
    setBusy(true)
    onBusyChange?.(true)
    uploads?.onBusyChange(true)
    try {
      const result = await uploadFleetFiles(selected)
      onChange(single ? result.slice(0, 1) : [...value, ...result].slice(0, 12))
    } catch {
      toast.error("Não foi possível anexar. Use fotos ou PDF de até 10 MB.")
    } finally {
      setBusy(false)
      uploading.current = false
      onBusyChange?.(false)
      uploads?.onBusyChange(false)
    }
  }
  return (
    <AttachmentPicker
        title={label}
        description="Aceita fotos e PDF de até 10 MB. Cada arquivo é enviado imediatamente."
        totalItems={value.length}
        fileInputLabel={label}
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf"
        multiple={!single}
        cameraTitle="Câmera do Frotas"
        cameraDescription="Fotografe o veículo ou documento. A foto não será salva na galeria do celular."
        disabled={busy || uploads?.busy}
        onAddFiles={(files) => void upload(files)}
    >
      {busy && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" />
          Enviando arquivos…
        </p>
      )}
      <div className="mt-4 space-y-2">
        {!value.length && !busy && <div className="rounded-xl border bg-background/60 px-4 py-5 text-center text-sm text-muted-foreground">Nenhum anexo adicionado ainda.</div>}
        {value.map((file) => (
          <div
            key={file.id}
            className="flex min-w-0 items-center gap-3 rounded-xl bg-background px-3 py-2 shadow-none"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><CheckCircle2 className="h-4 w-4" /></div>
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="text-xs text-muted-foreground">Anexo enviado</p></div>
            <Button
              type="button"
              aria-label={`Remover ${file.name}`}
              size="icon"
              variant="ghost"
              className="h-8 w-8 shrink-0 rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
              disabled={busy || uploads?.busy}
              onClick={() => onChange(value.filter((f) => f.id !== file.id))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
      </div>
    </AttachmentPicker>
  )
}
export function FleetFile({ file, photo = false, variant = "button", description = "Anexo salvo" }: { file: FleetAttachment; photo?: boolean; variant?: "button" | "row"; description?: string }) {
  const [url, setUrl] = useState("")
  const query = useQuery({
    queryKey: ["fleet-file", file.id],
    queryFn: async () =>
      (await api.get(file.url.replace("/api/v1", ""), { responseType: "blob" })).data as Blob,
    staleTime: Infinity,
  })
  useEffect(() => {
    if (!query.data) return
    const local = URL.createObjectURL(query.data)
    setUrl(local)
    return () => URL.revokeObjectURL(local)
  }, [query.data])
  if (photo)
    return url ? (
      <img src={url} alt={file.name} className="h-full w-full object-cover" />
    ) : query.isError ? <Truck className="h-12 w-12 text-primary/30" /> : <Skeleton className="h-full min-h-40 w-full" aria-label="Carregando foto" />
  if (variant === "row") return <SavedAttachmentRow
    fileName={file.name}
    state={url ? "ready" : query.isError ? "error" : "loading"}
    description={url ? description : query.isError ? "Anexo indisponível" : "Carregando anexo…"}
    actions={<Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-full" disabled={!url} asChild={Boolean(url)} aria-label={`Visualizar ${file.name}`} title="Visualizar anexo">
      {url ? <a href={url} target="_blank" rel="noreferrer" aria-label={`Visualizar ${file.name}`}><Eye className="h-4 w-4" /></a> : <Eye className="h-4 w-4" />}
    </Button>}
  />
  return (
    <Button variant="outline" size="sm" disabled={!url} asChild={Boolean(url)}>
      {url ? (
        <a href={url} target="_blank" rel="noreferrer">
          <FileText className="mr-2 h-4 w-4" />
          {file.name}
        </a>
      ) : (
        <span>{query.isError ? "Anexo indisponível" : "Carregando anexo…"}</span>
      )}
    </Button>
  )
}
export function VehicleMap({ vehicle, typeName, compact = false, fill = false }: { vehicle: FleetVehicle; typeName?: string; compact?: boolean; fill?: boolean }) {
  const t = vehicle.telemetry
  if (t?.latitude == null || t.longitude == null)
    return (
      <div className={`grid place-items-center rounded-xl border bg-muted/30 text-sm text-muted-foreground ${fill ? "h-full min-h-80" : "min-h-48"}`}>
        <div className="text-center">
          <MapPin className="mx-auto mb-2 h-7 w-7" />
          Localização indisponível
        </div>
      </div>
    )
  const x = t.longitude, y = t.latitude
  return (
    <FleetMap points={[{ latitude: y, longitude: x, title: vehicle.plate, heading: t.heading, iconUrl: vehicleVisualUrl(vehicle, typeName, "top") }]} title={`Localização de ${vehicle.plate}`} compact={compact} fill={fill} follow />
  )
}
export function VehicleCard({
  vehicle,
  type,
  onOpen,
  onCheckin,
  disabled,
  telemetryLoading = false,
}: {
  vehicle: FleetVehicle
  type?: string
  onOpen: () => void
  onCheckin?: () => void
  disabled?: boolean
  telemetryLoading?: boolean
}) {
  const t = vehicle.telemetry
  const banner = vehicle.details.photo ? undefined : vehicleVisualUrl(vehicle, type, "profile")
  return (
    <Card className="gap-0 overflow-hidden border-0 py-0 shadow-sm">
      <button
        type="button"
        aria-label={`Abrir ficha do veículo ${vehicle.plate}`}
        onClick={onOpen}
        className="relative flex aspect-[3/1] w-full cursor-pointer items-center justify-center overflow-hidden focus-visible:outline-primary focus-visible:-outline-offset-2"
      >
        <Image src={banner ?? "/frotas/official-v2/vehicle-profile-background.webp"} alt="" fill sizes="(min-width: 1536px) 25vw, (min-width: 1280px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
        {vehicle.details.photo ? <span className="relative flex h-full w-full items-center justify-center [&_img]:object-contain"><FleetFile file={vehicle.details.photo} photo /></span>
          : !banner && <FleetVehicleImage vehicle={vehicle} typeName={type} className="h-4/5 w-1/2" />}
        <div className="absolute left-4 top-4">
          <FleetStatus status={vehicle.activeTrip ? "active" : "available"} />
        </div>
      </button>
      <CardContent className="space-y-4 p-4">
        <button className="block w-full cursor-pointer text-left" onClick={onOpen}>
          <span className="text-lg font-bold tracking-wide">{vehicle.plate}</span>
          <p className="truncate text-sm text-muted-foreground">
            {vehicle.model || type || "Veículo"}
            {vehicle.year ? ` · ${vehicle.year}` : ""}
          </p>
        </button>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <span className="text-muted-foreground">Quilometragem</span>
            <div className="font-semibold">{telemetryLoading ? <Skeleton className="h-4 w-20" aria-label="Carregando quilometragem" /> : fleetKm(t?.odometer)}</div>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground">Ignição</span>
            <div className="flex items-center gap-1 font-semibold">
              {telemetryLoading ? <Skeleton className="h-4 w-20" aria-label="Carregando ignição" /> : <>{t?.ignition == null ? (
                <CircleAlert className="h-3 w-3" />
              ) : t.ignition ? (
                <Navigation className="h-3 w-3 text-primary" />
              ) : (
                <CircleCheck className="h-3 w-3" />
              )}
              {t?.ignition == null ? "Sem leitura" : t.ignition ? "Ligada" : "Desligada"}</>}
            </div>
          </div>
        </div>
        <div className="flex min-h-5 items-center gap-1 text-xs text-muted-foreground">
          <Clock3 className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {vehicle.activeTrip
              ? vehicle.activeTrip.driverName
              : telemetryLoading ? <Skeleton className="inline-block h-3 w-32 align-middle" aria-label="Carregando sinal do rastreador" /> : t
                ? fleetDate(t.observedAt)
                : "Sem rastreador vinculado"}
          </span>
        </div>
        {onCheckin && (
          <Button
            variant="outline"
            className="w-full"
            onClick={onCheckin}
            disabled={disabled || Boolean(vehicle.activeTrip)}
          >
            Fazer check-in
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
