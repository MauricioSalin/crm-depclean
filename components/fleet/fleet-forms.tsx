"use client"
import { useState, type FormEvent, type ReactNode } from "react"
import dynamic from "next/dynamic"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { Plus, Trash2, CheckCircle2, ArrowLeft, ClipboardCheck, ShieldCheck, Truck, Fuel, Bell, MessageCircle } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import {
  fleetCan,
  fleetDate,
  fleetKm,
  fleetLabel,
  fleetWrite,
  type FleetAttachment,
  type FleetData,
  type FleetRecord,
  type FleetTrip,
  type FleetVehicle,
  type Incident,
} from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumericInput } from "@/components/ui/numeric-input"
import { DatePicker } from "@/components/ui/date-picker"
import { parseCivilDate, toCivilDateKey } from "@/lib/date-utils"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { CheckboxField } from "@/components/ui/checkbox-field"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { Switch } from "@/components/ui/switch"
import { MultiSelect } from "@/components/ui/multi-select"
import { NotificationChannels, NotificationRuleStatus } from "@/components/configuracoes/notification-rule-controls"
import { AttendanceStartSlider } from "@/components/agendamentos/attendance-start-slider"
import { MaintenanceDataFields } from "./fleet-maintenance-data"
import { FleetMonthlyReportForm } from "./fleet-monthly-report-form"
import { FleetMaintenanceTypeForm } from "./fleet-maintenance-type-form"
import { FleetTripRoute } from "./fleet-trip-route"
import { FleetDialog, FleetAttachmentDialog, FleetField, FleetSelect, FleetUpload, FleetFile, FleetStatus } from "./fleet-ui"

const TermEditor = dynamic(
  () => import("@/components/contratos/contract-rich-editor").then((m) => m.ContractRichEditor),
  { ssr: false, loading: () => <div role="status" aria-label="Carregando editor" aria-busy="true" className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-56 w-full" /></div> },
)
type CommonProps = { data: FleetData; onClose: () => void; onSaved: () => Promise<void> }
function requireDetails(ready: boolean, message: string) {
  if (!ready) toast.error(message)
  return ready
}
export function useSave(onSaved: () => Promise<void>, onClose?: () => void) {
  const [busy, setBusy] = useState(false)
  const save = async (work: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await work()
      await onSaved()
      onClose?.()
      toast.success("Registro salvo com sucesso.")
    } catch (error) {
      toast.error(
        getApiErrorMessage(error, error instanceof Error ? error.message : "Não foi possível salvar."),
      )
      throw error
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    save,
    submit: (work: () => Promise<unknown>) => (event: FormEvent) => {
      event.preventDefault()
      void save(work).catch(() => undefined)
    },
  }
}
export function Footer({
  busy,
  disabled = false,
  onClose,
  label = "Salvar",
  form,
}: {
  busy: boolean
  disabled?: boolean
  onClose: () => void
  label?: string
  form?: string
}) {
  return (
    <>
      <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
        Cancelar
      </Button>
      <Button type="submit" form={form} disabled={busy || disabled}>
        {busy ? "Salvando…" : label}
      </Button>
    </>
  )
}
function Tick({
  checked,
  onChange,
  children,
  card = false,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
  card?: boolean
}) {
  return (
    <CheckboxField label={children} card={card} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
  )
}
const configDefaults: Record<string, Record<string, any>> = {
  checklists: { name: "", typeIds: [], active: true, items: [{ id: "item-1", label: "", required: true }] },
  terms: { name: "", html: "<p></p>", active: true },
  profiles: { name: "", permissions: [], dashboard: "driver" },

}
export function ConfigForm(props: CommonProps & { kind: string; record?: FleetRecord }) {
  if (props.kind === "maintenance_types") return <FleetMaintenanceTypeForm record={props.record} onClose={props.onClose} onSaved={props.onSaved} />
  return props.kind === "alerts" && props.record?.id === "monthly_report"
    ? <FleetMonthlyReportForm data={props.data} record={props.record} onClose={props.onClose} onSaved={props.onSaved} />
    : <StandardConfigForm {...props} />
}
function StandardConfigForm({
  data,
  kind,
  record,
  onClose,
  onSaved,
}: CommonProps & { kind: string; record?: FleetRecord }) {
  const [form, setForm] = useState<Record<string, any>>(() => {
    const initial = structuredClone(record?.data ?? configDefaults[kind] ?? {})
    if (kind === "alerts" && ["request_waiting", "request_approved", "request_in_progress"].includes(record?.id ?? "")) initial.minutes = Math.max(1, Math.ceil(initial.minutes / 1440)) * 1440
    return initial
  })
  const patch = (next: Record<string, unknown>) => setForm((f) => ({ ...f, ...next }))
  const allTypesSelected = kind === "checklists" && data.types.length > 0 && data.types.every((type) => form.typeIds.includes(type.id))
  const { busy, submit } = useSave(onSaved, onClose)
  const users = useQuery({
    queryKey: ["fleet-recipients"],
    queryFn: async () =>
      (await api.get<{ data: Array<{ id: string; name: string }> }>("/fleet/recipients")).data.data,
    enabled: kind === "alerts",
  })
  return (
    <FleetDialog busy={busy}
      open
      onClose={onClose}
      title={
        kind === "alerts"
          ? "Editar Notificação Padrão"
          : kind === "checklists" ? `${record ? "Editar" : "Novo"} checklist`
          : `${record ? "Editar" : "Novo cadastro"} · ${fleetLabel[kind]}`
      }
      wide={kind === "terms" || kind === "profiles"}
    
      onSubmit={submit(() =>
          fleetWrite(record ? "patch" : "post", `config/${kind}${record ? `/${record.id}` : ""}`, {
            data: form,
            ...(record ? { revision: record.revision } : {}),
          }),
        )}
      footer={<Footer busy={busy} onClose={onClose} />}
    >
      <div className={kind === "checklists" ? "space-y-6" : "space-y-4"}>
        <FleetField label="Nome">
          <Input
            required
            disabled={kind === "alerts"}
            value={form.name ?? ""}
            onChange={(e) => patch({ name: e.target.value })}
            maxLength={120}
          />
        </FleetField>
        {kind === "alerts" && <><FleetField label="Descrição"><Textarea rows={3} value={form.description ?? ""} onChange={(event) => patch({ description: event.target.value })} /></FleetField><FleetField label="Tipo"><FleetSelect disabled onChange={() => {}} value={record?.id ?? ""} options={[{ value: record?.id ?? "", label: record?.id.startsWith("request_") ? "Solicitação de manutenção" : record?.id === "fuel_reminder" ? "Abastecimento" : record?.id === "checkout_return" ? "Retorno do veículo" : "Previsão de manutenção" }]} /></FleetField></>}
        {kind !== "checklists" && "active" in form && (
          <Tick checked={form.active} onChange={(active) => patch({ active })}>
            Ativo
          </Tick>
        )}
        {kind === "checklists" && (
          <>
            <div className="space-y-2" role="group" aria-label="Tipos de veículo">
              <p className="text-sm font-medium">Tipos de veículo</p>
              <div className="flex flex-wrap gap-2">
                <Badge asChild variant="outline" className={`min-h-8 max-w-full cursor-pointer whitespace-normal rounded-full px-3 py-1.5 text-left transition-colors ${allTypesSelected ? "border-primary bg-primary/10 text-primary hover:bg-primary/15" : "border-border bg-background text-muted-foreground hover:bg-muted"}`}>
                  <button type="button" aria-pressed={allTypesSelected} disabled={!data.types.length} onClick={() => patch({ typeIds: data.types.map((type) => type.id) })}>Todos</button>
                </Badge>
                {data.types.map((type) => {
                  const selected = form.typeIds.includes(type.id)
                  return <Badge key={type.id} asChild variant="outline"
                    className={`min-h-8 max-w-full cursor-pointer gap-1.5 whitespace-normal rounded-full px-3 py-1.5 text-left transition-colors ${selected ? "border-primary bg-primary/10 text-primary hover:bg-primary/15" : "border-border bg-background text-muted-foreground hover:bg-muted"}`}>
                    <button type="button" aria-pressed={selected} onClick={() => patch({ typeIds: selected ? form.typeIds.filter((id: string) => id !== type.id) : [...form.typeIds, type.id] })}>
                      <span className="min-w-0 break-words">{type.name}</span>
                    </button>
                  </Badge>
                })}
              </div>
            </div>
            <div className="space-y-4" role="group" aria-label="Itens da inspeção">
              <p className="text-sm font-medium">Itens da inspeção</p>
              {form.items.map((item: any, index: number) => (
                <div key={item.id} data-slot="checklist-item" className="grid min-w-0 grid-cols-[1.25rem_minmax(0,1fr)_2rem] items-center gap-x-2 gap-y-2 sm:grid-cols-[1.25rem_minmax(0,1fr)_auto_2rem]">
                  <span className="col-start-1 row-start-1 text-xs tabular-nums text-muted-foreground">{index + 1}.</span>
                  <Input
                    aria-label={`Item ${index + 1}`}
                    required
                    value={item.label}
                    placeholder="Descreva o que deve ser verificado"
                    className="col-start-2 row-start-1 min-w-0"
                    onChange={(e) =>
                      patch({
                        items: form.items.map((i: any) =>
                          i.id === item.id ? { ...i, label: e.target.value } : i,
                        ),
                      })
                    }
                  />
                  <Label className="col-start-2 row-start-2 flex items-center gap-2 text-xs font-normal text-muted-foreground sm:col-start-3 sm:row-start-1">
                    <Checkbox
                      aria-label={`Item ${index + 1} obrigatório`}
                      checked={item.required}
                      onCheckedChange={(required) =>
                        patch({
                          items: form.items.map((i: any) =>
                            i.id === item.id ? { ...i, required: required === true } : i,
                          ),
                        })
                      }
                    />
                    Obrigatório
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="col-start-3 row-start-1 text-muted-foreground hover:text-destructive sm:col-start-4"
                    aria-label={`Remover item ${index + 1}`}
                    onClick={() => patch({ items: form.items.filter((i: any) => i.id !== item.id) })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  patch({ items: [...form.items, { id: crypto.randomUUID(), label: "", required: true }] })
                }
              >
                <Plus className="mr-2 h-4 w-4" />
                Adicionar item
              </Button>
            </div>
            {"active" in form && (
              <Tick checked={form.active} onChange={(active) => patch({ active })}>
                Ativo
              </Tick>
            )}
          </>
        )}
        {kind === "terms" && (
          <div className="h-[60vh] min-h-96">
            <TermEditor valueHtml={form.html} onChangeHtml={(html) => patch({ html })} />
          </div>
        )}
        {kind === "alerts" && (
          <>
            {form.channels.includes("whatsapp") && (
              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                O envio por WhatsApp depende de um template aprovado na Meta e configurado no servidor.
              </p>
            )}
            {record?.id === "fuel_reminder" ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Enviado ao motorista ao chegar a um posto cadastrado, dentro do raio de chegada,
                  com a ignição desligada e um uso ativo.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FleetField label="Intervalo entre lembretes (minutos)">
                    <NumericInput
                      
                      min={15}
                      max={1440}
                      required
                      value={form.cooldownMinutes ?? 60}
                      onValueChange={(value) => patch({ cooldownMinutes: value })} />
                  </FleetField>
                </div>
                <p className="rounded-lg bg-muted/40 p-3 text-sm">
                  Os postos ficam em{" "}
                  <Link
                    className="font-medium text-primary underline"
                    href="/frotas/configuracoes?tab=stations"
                  >
                    Configurações → Postos
                  </Link>
                  . Cadastre somente os locais utilizados pela equipe.
                </p>
              </>
            ) : record?.id === "checkout_return" ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Enviado ao próprio motorista após percorrer pelo menos 500 m, retornar à empresa e
                  permanecer parado com ignição desligada.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FleetField label="Espera no retorno (minutos)">
                    <NumericInput
                      
                      min={1}
                      required
                      value={form.minutes}
                      onValueChange={(value) => patch({ minutes: value })} />
                  </FleetField>
                  <FleetField label="Raio da empresa (metros)">
                    <NumericInput
                      
                      min={50}
                      max={10000}
                      required
                      value={form.radius}
                      onValueChange={(value) => patch({ radius: value })} />
                  </FleetField>
                  <FleetField label="Latitude da empresa">
                    <NumericInput
                      allowNegative
                      allowDecimal
                      min={-90}
                      max={90}
                      required={form.enabled}
                      value={form.latitude ?? ""}
                      onValueChange={(value) => patch({ latitude: value })} allowEmpty onEmpty={() => patch({ latitude: null })} />
                  </FleetField>
                  <FleetField label="Longitude da empresa">
                    <NumericInput
                      allowNegative
                      allowDecimal
                      min={-180}
                      max={180}
                      required={form.enabled}
                      value={form.longitude ?? ""}
                      onValueChange={(value) => patch({ longitude: value })} allowEmpty onEmpty={() => patch({ longitude: null })} />
                  </FleetField>
                </div>
              </>
            ) : (
              <>
                {record?.id.startsWith("request_") && record.id !== "request_new" && <FleetField label="Prazo sem andamento (dias)">
                  <NumericInput min={1} max={365} required value={Math.max(1, Math.ceil(form.minutes / 1440))} onValueChange={(days) => patch({ minutes: days * 1440 })} />
                </FleetField>}
                {record?.id === "request_new" && <p className="text-sm text-muted-foreground">Enviada assim que uma solicitação de manutenção é aberta.</p>}
              </>
            )}
            <NotificationChannels options={[{ value: "system", label: "Sistema", icon: Bell }, { value: "push", label: "Push", icon: Bell }, { value: "whatsapp", label: "WhatsApp", icon: MessageCircle }]} selected={form.channels} onToggle={(channel) => patch({ channels: form.channels.includes(channel) ? form.channels.filter((value: string) => value !== channel) : [...form.channels, channel] })} />
            {!["fuel_reminder", "checkout_return"].includes(record?.id ?? "") ? <div className="space-y-2">
              <Label>Destinatários</Label>
              {users.isLoading ? <div role="status" aria-label="Carregando destinatários"><Skeleton className="h-9 w-full" /></div> : users.isError && !users.data ? <div role="alert"><p>Não foi possível carregar os destinatários.</p><Button type="button" variant="outline" onClick={() => void users.refetch()}>Tentar novamente</Button></div> : <MultiSelect options={(users.data ?? []).map((user) => ({ id: user.id, name: user.name }))} selected={form.recipientIds} onChange={(recipientIds) => patch({ recipientIds })} placeholder="Buscar e adicionar usuários..." searchPlaceholder="Buscar usuário..." emptyMessage="Nenhum usuário encontrado." ariaLabel="Destinatários da notificação" />}
              <p className="text-xs text-muted-foreground">Selecione os responsáveis. Sem destinatários, o alerta não será enviado.</p>
            </div> : <p className="text-xs text-muted-foreground">Esta regra envia a notificação automaticamente ao motorista responsável pelo uso.</p>}
            <NotificationRuleStatus checked={form.enabled} onChange={(enabled) => patch({ enabled })} />

          </>
        )}
        
      
      </div>
    </FleetDialog>
  )
}
export function VehicleForm({ data, vehicle, onClose, onSaved }: CommonProps & { vehicle?: FleetVehicle }) {
  const [form, setForm] = useState(() => ({
    typeId: vehicle?.typeId ?? data.types[0]?.id ?? "",
    plate: vehicle?.plate ?? "",
    model: vehicle?.model ?? "",
    color: vehicle?.color ?? "",
    year: vehicle?.year ?? (null as number | null),
    revision: vehicle?.detailsRevision ?? 0,
    details: {
      photo: vehicle?.details.photo ?? null,
      brand: vehicle?.details.brand ?? "",
      modelYear: vehicle?.details.modelYear ?? (null as number | null),
      vin: vehicle?.details.vin ?? "",
      renavam: vehicle?.details.renavam ?? "",
      fuel: vehicle?.details.fuel ?? "",
      notes: vehicle?.details.notes ?? "",
      checklistId: vehicle?.details.checklistId ?? null,
      termId: vehicle?.details.termId ?? null,
      responsibleDriverId: vehicle?.details.responsibleDriverId ?? null,
      requireCheckinForIgnition: vehicle?.details.requireCheckinForIgnition ?? false,
      wialonUnitId: vehicle?.details.wialonUnitId ?? null,
    },
  }))
  const detail = (next: Partial<typeof form.details>) =>
    setForm((f) => ({ ...f, details: { ...f.details, ...next } }))
  const [pendingIgnitionRequirement, setPendingIgnitionRequirement] = useState<boolean | null>(null)
  const drivers = useQuery({
    queryKey: ["fleet-drivers", data.me.id],
    queryFn: async () =>
      (await api.get<{ data: Array<{ id: string; name: string }> }>("/fleet/drivers")).data.data,
  })
  const { busy, submit } = useSave(onSaved, onClose)
  return (
    <>
    <FleetAttachmentDialog busy={busy}
      open
      onClose={onClose}
      title={vehicle ? `Editar veículo · ${vehicle.plate}` : "Novo veículo"}
      validateDetails={() => requireDetails(Boolean(form.typeId), "Selecione o tipo do veículo.")}
    
      onSubmit={submit(() =>
          fleetWrite(vehicle ? "patch" : "post", `vehicles${vehicle ? `/${vehicle.id}` : ""}`, form),
        )}
      attachments={<FleetUpload label="Foto do veículo" single value={form.details.photo ? [form.details.photo] : []} onChange={(photos) => detail({ photo: photos[0] ?? null })} />}
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <FleetField label="Placa">
            <Input
              required
              maxLength={8}
              value={form.plate}
              onChange={(e) =>
                setForm({ ...form, plate: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })
              }
            />
          </FleetField>
          <FleetField label="Tipo">
            <FleetSelect
              value={form.typeId}
              onChange={(typeId) => setForm({ ...form, typeId })}
              options={data.types.map((t) => ({ value: t.id, label: t.name }))}
            />
          </FleetField>
          <FleetField label="Marca">
            <Input value={form.details.brand} onChange={(e) => detail({ brand: e.target.value })} />
          </FleetField>
          <FleetField label="Modelo">
            <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          </FleetField>
          <FleetField label="Ano de fabricação">
            <NumericInput
              
              min={1900}
              max={2100}
              value={form.year ?? ""}
              onValueChange={(value) => setForm({ ...form, year: value })} allowEmpty onEmpty={() => setForm({ ...form, year: null })} />
          </FleetField>
          <FleetField label="Ano do modelo">
            <NumericInput min={1900} max={2100} value={form.details.modelYear ?? ""}
              onValueChange={(modelYear) => detail({ modelYear })} allowEmpty onEmpty={() => detail({ modelYear: null })} />
          </FleetField>
          <FleetField label="Cor">
            <Input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} />
          </FleetField>
          <FleetField label="Chassi">
            <Input value={form.details.vin} onChange={(e) => detail({ vin: e.target.value })} />
          </FleetField>
          <FleetField label="Renavam">
            <Input value={form.details.renavam} onChange={(e) => detail({ renavam: e.target.value })} />
          </FleetField>
          <FleetField label="Combustível">
            <Input value={form.details.fuel} onChange={(e) => detail({ fuel: e.target.value })} />
          </FleetField>
          <FleetField label="Unidade Rastreasul / Wialon">
            <FleetSelect
              value={form.details.wialonUnitId?.toString() ?? ""}
              onChange={(v) => detail({ wialonUnitId: v ? Number(v) : null })}
              options={data.integration.units.map((u) => ({
                value: String(u.unitId),
                label: `${u.name} · ${u.unitId}`,
              }))}
              placeholder="Vincular automaticamente pela placa"
            />
          </FleetField>
          <FleetField label="Checklist de saída">
            <FleetSelect
              value={form.details.checklistId ?? ""}
              onChange={(v) => detail({ checklistId: v || null })}
              options={data.configs
                .filter((r) => r.kind === "checklists" && r.data.active)
                .map((r) => ({ value: r.id, label: r.name }))}
              placeholder="Usar checklist do tipo de veículo"
            />
          </FleetField>
          <FleetField label="Termo de responsabilidade">
            <FleetSelect
              value={form.details.termId ?? ""}
              onChange={(v) => detail({ termId: v || null })}
              options={data.configs
                .filter((r) => r.kind === "terms" && r.data.active)
                .map((r) => ({ value: r.id, label: r.name }))}
              placeholder="Usar termo padrão"
            />
          </FleetField>
          <FleetField label="Motorista responsável">
            <FleetSelect
              value={form.details.responsibleDriverId ?? ""}
              onChange={(id) => detail({ responsibleDriverId: id || null })}
              options={(drivers.data ?? []).map((driver) => ({ value: driver.id, label: driver.name }))}
              disabled={drivers.isPending || drivers.isError}
              placeholder={drivers.isPending ? "Carregando motoristas…" : "Sem motorista responsável"}
            />
            {drivers.isError && <div role="alert" className="text-sm text-destructive">
              Não foi possível carregar os motoristas.
              <Button type="button" variant="link" onClick={() => void drivers.refetch()}>Tentar novamente</Button>
            </div>}
          </FleetField>
        </div>
        <FleetField label="Observações">
          <Textarea value={form.details.notes} onChange={(e) => detail({ notes: e.target.value })} />
        </FleetField>
        <div className="flex items-center space-x-2 p-3 bg-muted rounded-lg">
          <Checkbox
            id="vehicle-require-checkin"
            aria-describedby="vehicle-require-checkin-description"
            checked={form.details.requireCheckinForIgnition}
            disabled={busy}
            onCheckedChange={(checked) => setPendingIgnitionRequirement(checked === true)}
          />
          <div className="flex min-w-0 flex-col">
            <Label htmlFor="vehicle-require-checkin" className="text-sm font-medium cursor-pointer">
              Exigir check-in para ligar o veículo
            </Label>
            <p id="vehicle-require-checkin-description" className="text-xs text-muted-foreground">
              Quando desativado, permite usar a ignição sem check-in. O controle físico pelo rastreador permanece desativado nesta etapa.
            </p>
          </div>
        </div>
      </div>
    </FleetAttachmentDialog>
    <ConfirmActionDialog
      open={pendingIgnitionRequirement !== null}
      title={pendingIgnitionRequirement ? "Exigir check-in para ligar o veículo?" : "Permitir ligar o veículo sem check-in?"}
      description={pendingIgnitionRequirement
        ? "Ao salvar o veículo, ele ficará configurado para exigir check-in antes da liberação da ignição. O controle físico permanece desativado nesta etapa; nenhum comando será enviado ao rastreador."
        : "Ao salvar o veículo, a configuração permitirá usar a ignição sem check-in. Nenhum comando será enviado ao rastreador."}
      confirmLabel="Confirmar alteração"
      cancelLabel="Cancelar"
      confirmVariant="default"
      busy={busy}
      onOpenChange={(open) => { if (!open) setPendingIgnitionRequirement(null) }}
      onConfirm={() => {
        if (pendingIgnitionRequirement !== null) detail({ requireCheckinForIgnition: pendingIgnitionRequirement })
        setPendingIgnitionRequirement(null)
      }}
    />
    </>
  )
}
export function IncidentFields({
  value,
  onChange,
  finalAction,
}: {
  value: Incident[]
  onChange: (value: Incident[]) => void
  finalAction?: (uploading: boolean) => ReactNode
}) {
  const [step, setStep] = useState(0)
  const [uploads, setUploads] = useState(0)
  return (
    <div className="space-y-4">
      {value.map((incident, i) => (
        <div key={incident.id} className="space-y-3 rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium">Ocorrência {i + 1}</h4>
            {step === 0 && <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remover ocorrência"
              onClick={() => onChange(value.filter((r) => r.id !== incident.id))}
            >
              <Trash2 className="h-4 w-4" />
            </Button>}
          </div>
          {step === 0 ? <Textarea
            aria-label={`Descrição da ocorrência ${i + 1}`}
            placeholder="Descreva o que aconteceu"
            value={incident.description}
            onChange={(e) =>
              onChange(value.map((r) => (r.id === incident.id ? { ...r, description: e.target.value } : r)))
            }
          /> : <>
          <p className="whitespace-pre-wrap text-sm">{incident.description}</p>
          <FleetUpload
            label={`Anexos da ocorrência ${i + 1}`}
            onBusyChange={(busy) => setUploads((count) => Math.max(0, count + (busy ? 1 : -1)))}
            value={incident.attachments}
            onChange={(attachments) =>
              onChange(value.map((r) => (r.id === incident.id ? { ...r, attachments } : r)))
            }
          /></>}
        </div>
      ))}
      {step === 0 ? <>
      <Button
        type="button"
        variant="outline"
        onClick={() => onChange([...value, { id: crypto.randomUUID(), description: "", attachments: [] }])}
      >
        <Plus className="mr-2 h-4 w-4" />
        Adicionar ocorrência
      </Button>
      <Button type="button" className="w-full" disabled={value.some((incident) => !incident.description.trim())} onClick={() => setStep(1)}>Continuar</Button>
      </> : <>
        {!value.length && <p className="text-sm text-muted-foreground">Nenhuma ocorrência para anexar fotos.</p>}
        <Button type="button" variant="outline" disabled={uploads > 0} onClick={() => setStep(0)}>Voltar</Button>
        {finalAction?.(uploads > 0)}
      </>}
    </div>
  )
}
export function TripFlow({
  data,
  vehicle,
  trip,
  onClose,
  onSaved,
}: CommonProps & { vehicle: FleetVehicle; trip?: FleetTrip }) {
  const [step, setStep] = useState(0),
    [accepted, setAccepted] = useState(false),
    [answers, setAnswers] = useState<Record<string, boolean>>({}),
    [occurrences, setOccurrences] = useState<Incident[]>([])
  const [completedTrip, setCompletedTrip] = useState<FleetTrip | null>(null)
  const term =
    data.configs.find(
      (r) =>
        r.kind === "terms" &&
        r.data.active &&
        (vehicle.details.termId ? r.id === vehicle.details.termId : r.id === "fleet-term-default"),
    ) ?? data.configs.find((r) => r.kind === "terms" && r.data.active)
  const checklist =
    data.configs.find(
      (r) =>
        r.kind === "checklists" &&
        r.data.active &&
        (vehicle.details.checklistId
          ? r.id === vehicle.details.checklistId
          : r.data.typeIds.includes(vehicle.typeId)),
    ) ?? data.configs.find((r) => r.kind === "checklists" && r.data.active && !r.data.typeIds.length)
  const { busy, save } = useSave(onSaved, trip ? undefined : onClose)
  const ready = Boolean(
    term &&
    checklist &&
    accepted &&
    checklist.data.items.every((item: any) => !item.required || answers[item.id]),
  )
  const elapsed = trip
    ? Math.max(0, Math.floor((Date.now() - new Date(trip.startedAt).getTime()) / 60000))
    : 0
  if (completedTrip) return <FleetDialog busy={busy} open onClose={onClose} title={`Checkout concluído · ${vehicle.plate}`} wide footer={<Button onClick={onClose} disabled={busy}>Fechar</Button>}><div className="space-y-4"><p className="text-sm text-muted-foreground">{fleetKm((completedTrip.endOdometer ?? 0) - (completedTrip.startOdometer ?? 0))} percorridos · {Math.floor(elapsed / 60)}h {elapsed % 60}min de uso</p><FleetTripRoute tripId={completedTrip.id} vehicle={vehicle} typeName={data.types.find((type) => type.id === vehicle.typeId)?.name} /></div></FleetDialog>
  return (
    <FleetDialog busy={busy}
      open
      onClose={onClose}
      title={`${trip ? "Check-out" : "Check-in"} · ${vehicle.plate}`}
      description={
        trip
          ? "Encerre o uso e registre o estado do veículo."
          : "Confira as condições antes de iniciar o uso."
      }
    >
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-4">
          <Truck className="h-9 w-9 text-primary" />
          <div>
            <p className="font-semibold">
              {vehicle.plate} · {vehicle.model}
            </p>
            <p className="text-xs text-muted-foreground">
              {fleetKm(vehicle.telemetry?.odometer)} ·{" "}
              {vehicle.telemetry?.fresh ? "Sinal recente" : "Aguardando leitura recente"}
            </p>
          </div>
        </div>
        {trip ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border p-4">
                <p className="text-xs text-muted-foreground">Tempo de uso</p>
                <p className="mt-1 text-lg font-semibold">
                  {Math.floor(elapsed / 60)}h {elapsed % 60}min
                </p>
              </div>
              <div className="rounded-lg border p-4">
                <p className="text-xs text-muted-foreground">Distância percorrida</p>
                <p className="mt-1 text-lg font-semibold">
                  {vehicle.telemetry?.odometer != null && trip.startOdometer != null
                    ? fleetKm(Math.max(0, vehicle.telemetry.odometer - trip.startOdometer))
                    : "Sem leitura"}
                </p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Saída em {fleetDate(trip.startedAt)}. Estacione e desligue a ignição para encerrar.
            </p>
            <h3 className="font-semibold">Ocorrências do uso</h3>
            <p className="text-sm text-muted-foreground">
              Se houve alguma ocorrência, adicione a descrição e fotos. Você pode registrar mais de uma.
            </p>
            <IncidentFields value={occurrences} onChange={setOccurrences} finalAction={(uploading) =>
            <AttendanceStartSlider
              action="finish"
              className="[&>div:nth-child(2)]:pl-16 [&>div:nth-child(2)]:pr-4"
              label="Arraste para concluir o checkout"
              submittingLabel="Encerrando uso…"
              disabled={
                uploading ||
                !vehicle.telemetry?.fresh ||
                vehicle.telemetry.ignition !== false ||
                occurrences.some((i) => !i.description.trim())
              }
              isSubmitting={busy}
              onComplete={() =>
                save(async () => {
                  const result = await fleetWrite("post", `trips/${trip.id}/checkout`, {
                    incidents: occurrences,
                    revision: trip.revision,
                  })
                  setCompletedTrip(result.data)
                })
              }
            />
            } />
            {!vehicle.telemetry?.fresh && (
              <p role="status" className="text-sm text-amber-700">
                Aguardando uma leitura recente do rastreador. Os dados são atualizados automaticamente.
              </p>
            )}
          </>
        ) : !term || !checklist ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Este veículo precisa de termo e checklist ativos. Solicite a configuração ao administrador.
          </div>
        ) : (
          <>
            {step === 0 ? (
              <>
                <iframe
                  title="Termo de responsabilidade"
                  sandbox=""
                  srcDoc={`<meta charset="utf-8"><style>body{font:15px/1.7 system-ui;padding:16px;color:#26342b}</style>${term.data.html}`}
                  className="h-72 w-full rounded-xl border"
                />
                <Tick card checked={accepted} onChange={setAccepted}>
                  Li e aceito o termo de responsabilidade para este uso.
                </Tick>
                <Button className="w-full" disabled={!accepted} onClick={() => setStep(1)}>
                  Continuar
                </Button>
              </>
            ) : (
              <>
                <p role="status" className="text-sm font-medium">
                  {checklist.data.items.filter((item: any) => answers[item.id]).length} de{" "}
                  {checklist.data.items.length} itens conferidos
                </p>
                <div className="space-y-2">
                  {checklist.data.items.map((item: any) => (
                    <Tick card
                      key={item.id}
                      checked={answers[item.id] ?? false}
                      onChange={(v) => setAnswers((a) => ({ ...a, [item.id]: v }))}
                    >
                      {item.label}
                      {item.required && <span className="ml-1 text-destructive">*</span>}
                    </Tick>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  O controle físico da ignição está desativado nesta etapa. Este check-in registra a
                  autorização de uso no sistema.
                </p>
                <AttendanceStartSlider
                  className="[&>div:nth-child(2)]:pl-16 [&>div:nth-child(2)]:pr-4"
                  label="Arraste para concluir o check-in"
                  submittingLabel="Registrando saída…"
                  disabled={
                    !ready ||
                    !vehicle.telemetry?.fresh ||
                    Boolean(vehicle.activeTrip) ||
                    data.trips.some((t) => t.status === "active")
                  }
                  isSubmitting={busy}
                  onComplete={() =>
                    save(() =>
                      fleetWrite("post", "trips/checkin", {
                        vehicleId: vehicle.id,
                        termId: term.id,
                        termRevision: term.revision,
                        checklistId: checklist.id,
                        checklistRevision: checklist.revision,
                        accepted: true,
                        answers,
                      }),
                    )
                  }
                />
                <Button variant="ghost" onClick={() => setStep(0)}>
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Rever termo
                </Button>
              </>
            )}
          </>
        )}
      </div>
    </FleetDialog>
  )
}
export function RequestForm({
  data,
  vehicleId = "",
  onClose,
  onSaved,
}: CommonProps & { vehicleId?: string }) {
  const [form, setForm] = useState({
    vehicleId,
    typeId: "",
    otherType: "",
    notes: "",
    attachments: [] as FleetAttachment[],
  })
  const { busy, submit } = useSave(onSaved, onClose)
  return (
    <FleetAttachmentDialog busy={busy} open onClose={onClose} title="Solicitar manutenção"
      validateDetails={() => requireDetails(Boolean(form.vehicleId), "Selecione o veículo.")}
      onSubmit={submit(() => fleetWrite("post", "requests", { ...form, typeId: form.typeId || null }))}
      saveLabel="Enviar solicitação"
      attachments={<FleetUpload value={form.attachments} onChange={(attachments) => setForm({ ...form, attachments })} />}
    >
      <div className="space-y-4">
        <FleetField label="Veículo">
          <FleetSelect
            value={form.vehicleId}
            onChange={(vehicleId) => setForm({ ...form, vehicleId })}
            options={data.vehicles.map((v) => ({ value: v.id, label: `${v.plate} · ${v.model}` }))}
          />
        </FleetField>
        <FleetField label="Tipo de manutenção">
          <FleetSelect
            value={form.typeId || "other"}
            onChange={(typeId) => setForm({ ...form, typeId: typeId === "other" ? "" : typeId })}
            options={[
              ...data.configs
                .filter((r) => r.kind === "maintenance_types" && r.data.active)
                .map((r) => ({ value: r.id, label: r.name })),
              { value: "other", label: "Outros" },
            ]}
          />
        </FleetField>
        {!form.typeId && (
          <FleetField label="Qual manutenção?">
            <Input
              required
              value={form.otherType}
              onChange={(e) => setForm({ ...form, otherType: e.target.value })}
            />
          </FleetField>
        )}
        <FleetField label="Observações">
          <Textarea
            required
            rows={4}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </FleetField>
        
      
      </div>
    </FleetAttachmentDialog>
  )
}
export type MaintenanceInput = {
  vehicleId: string
  typeId: string
  executedAt: string
  notes: string
  attachments: FleetAttachment[]
  invoice: FleetAttachment | null
  amount: number
  values: Record<string, string | number>
}
export const newMaintenance = (vehicleId = "", typeId = ""): MaintenanceInput => ({
  vehicleId,
  typeId,
  executedAt: new Date().toLocaleDateString("en-CA"),
  notes: "",
  attachments: [],
  invoice: null,
  amount: 0,
  values: {},
})
export function MaintenanceSelection({ data, value: form, onChange }: { data: FleetData; value: MaintenanceInput; onChange: (value: MaintenanceInput) => void }) {
  const patch = (next: Partial<MaintenanceInput>) => onChange({ ...form, ...next })
  return <div className="grid gap-4 sm:grid-cols-2">
        <FleetField label="Veículo">
          <FleetSelect
            value={form.vehicleId}
            onChange={(vehicleId) => { if (vehicleId !== form.vehicleId) patch({ vehicleId, values: {} }) }}
            options={data.vehicles.map((v) => ({ value: v.id, label: `${v.plate} · ${v.model}` }))}
          />
        </FleetField>
        <FleetField label="Manutenção">
          <FleetSelect
            value={form.typeId}
            onChange={(typeId) => { if (typeId !== form.typeId) patch({ typeId, values: {} }) }}
            options={data.configs
              .filter((r) => r.kind === "maintenance_types")
              .map((r) => ({ value: r.id, label: r.name }))}
          />
        </FleetField>

  </div>
}
export function MaintenanceFields({
  data,
  value: form,
  onChange,
}: {
  data: FleetData
  value: MaintenanceInput
  onChange: (v: MaintenanceInput) => void
}) {
  const patch = (next: Partial<MaintenanceInput>) => onChange({ ...form, ...next })
  const type = data.configs.find((r) => r.id === form.typeId && r.kind === "maintenance_types")
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FleetField label="Data de execução">
          <DatePicker
            ariaLabel="Data de execução"
            disabledDates={{ after: new Date() }}
            value={parseCivilDate(form.executedAt)}
            onChange={(date) => patch({ executedAt: date ? toCivilDateKey(date) : "" })}
          />
        </FleetField>
        <FleetField label="Valor (R$)">
          <NumericInput
            
            min={0}
            allowDecimal
            required
            value={form.amount}
            onValueChange={(value) => patch({ amount: value })} />
        </FleetField>
        <MaintenanceDataFields fields={type?.data.fields ?? []} values={form.values} onChange={(values) => patch({ values })} />
      </div>
      <FleetField label="Observações">
        <Textarea value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
      </FleetField>
    </div>
  )
}
export function MaintenanceAttachments({ value: form, onChange }: { value: MaintenanceInput; onChange: (value: MaintenanceInput) => void }) {
  return <div className="space-y-4">
    <p className="text-sm text-muted-foreground">A nota fiscal e as fotos são opcionais.</p>
    <FleetUpload label="Nota fiscal (foto ou PDF)" single value={form.invoice ? [form.invoice] : []} onChange={(files) => onChange({ ...form, invoice: files[0] ?? null })} />
    <FleetUpload value={form.attachments} onChange={(attachments) => onChange({ ...form, attachments })} />
  </div>
}
function validateMaintenanceDetails(form: MaintenanceInput, data: FleetData, withFields: boolean) {
  if (!requireDetails(Boolean(form.vehicleId && form.typeId && form.executedAt), "Informe o veículo, a manutenção e a data de execução.")) return false
  const fields = data.configs.find((record) => record.id === form.typeId)?.data.fields ?? []
  return !withFields || requireDetails(!fields.some((field: any) => field.required && (form.values[field.id] === undefined || form.values[field.id] === "")), "Preencha os dados obrigatórios da manutenção.")
}
export function MaintenanceForm({
  data,
  record,
  vehicleId,
  onClose,
  onSaved,
}: CommonProps & { record?: FleetRecord; vehicleId?: string }) {
  const [form, setForm] = useState<MaintenanceInput>(() =>
    record
      ? (Object.fromEntries(
          Object.keys(newMaintenance()).map((key) => [
            key,
            record.data[key] ?? newMaintenance()[key as keyof MaintenanceInput],
          ]),
        ) as MaintenanceInput)
      : newMaintenance(vehicleId),
  )
  const { busy, submit } = useSave(onSaved, onClose)
  return (
    <FleetAttachmentDialog busy={busy} open onClose={onClose} title={record ? "Editar manutenção" : "Registrar manutenção"}
      validateDetails={(step) => validateMaintenanceDetails(form, data, step > 0)}
      onSubmit={submit(() =>
          fleetWrite(record ? "patch" : "post", `maintenance${record ? `/${record.id}` : ""}`, {
            data: form,
            ...(record ? { revision: record.revision } : {}),
          }),
        )}
      details={<MaintenanceFields data={data} value={form} onChange={setForm} />}
      attachments={<MaintenanceAttachments value={form} onChange={setForm} />}
    >
      <div className="space-y-4">
        <MaintenanceSelection data={data} value={form} onChange={setForm} />
        
      
      </div>
    </FleetAttachmentDialog>
  )
}
export function RequestDetail({ data, record, onClose, onSaved }: CommonProps & { record: FleetRecord }) {
  const [status, setStatus] = useState(""),
    [text, setText] = useState(""),
    [files, setFiles] = useState<FleetAttachment[]>([]),
    [maintenance, setMaintenance] = useState(() => newMaintenance(record.vehicleId, record.data.typeId ?? ""))
  const { busy, submit } = useSave(onSaved, onClose)
  const manager = data.me.dashboard === "admin" && fleetCan(data, "requests.edit")
  const canComment =
    fleetCan(data, "requests.edit") &&
    (manager || (record.driverId === data.me.id && !["completed", "rejected"].includes(record.status)))
  const transitions: Record<string, string[]> = {
    waiting: ["approved", "rejected"],
    approved: ["in_progress", "rejected"],
    in_progress: ["completed", "rejected"],
    completed: [],
    rejected: [],
  }
  const stages = ["waiting", "approved", "in_progress", "completed"]
  const currentStage = stages.indexOf(record.status)
  const futureStages = currentStage < 0 ? [] : stages.slice(currentStage + 1)
  return (
    <FleetAttachmentDialog busy={busy}
      open
      onClose={onClose}
      title={record.name}
      titleAddon={<FleetStatus status={record.status} />}
      description={`${data.vehicles.find((v) => v.id === record.vehicleId)?.plate ?? "Veículo"} · Solicitação em ${fleetDate(record.createdAt)}`}
      footerStart={<>Atualizada em {fleetDate(record.updatedAt)}</>}
      wide
    
      details={status === "completed" ? <MaintenanceFields data={data} value={maintenance} onChange={setMaintenance} /> : undefined}
      readOnly={!canComment}
      validateDetails={(step) => status !== "completed" || validateMaintenanceDetails(maintenance, data, step > 0)}
      saveLabel="Registrar atualização"
      onSubmit={submit(() => fleetWrite("patch", `requests/${record.id}`, {
        revision: record.revision, text, attachments: files,
        ...(status ? { status } : {}),
        ...(status === "completed" ? { maintenance } : {}),
      }))}
      attachments={<>
        <FleetUpload value={files} onChange={setFiles} />
        {status === "completed" && <MaintenanceAttachments value={maintenance} onChange={setMaintenance} />}
      </>}
    >
      <div>
          <ol aria-label="Timeline da solicitação" className="space-y-0">
            {record.data.timeline?.map((event: any) => (
              <li key={event.id} className={`relative ml-3 border-l-2 border-primary/15 pb-6 pl-6 ${futureStages.length ? "" : "last:border-transparent last:pb-0"}`}>
                <span className="absolute -left-[7px] top-1 h-3 w-3 rounded-full border-2 border-background bg-primary" />
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{event.author}</p>
                  <span className="text-xs text-muted-foreground">{fleetDate(event.at)}</span>
                </div>
                <FleetStatus status={event.status} />
                {event.text && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{event.text}</p>}
                {Boolean(event.attachments?.length) && <div className="mt-3 flex flex-wrap gap-2">
                  {event.attachments?.map((file: FleetAttachment) => (
                    <FleetFile key={file.id} file={file} />
                  ))}
                </div>}
              </li>
            ))}
            {futureStages.map((stage) => <li key={stage} aria-label={`${fleetLabel[stage]} · Etapa futura`} className="relative ml-3 border-l-2 border-zinc-200 pb-6 pl-6 text-zinc-500 last:border-transparent last:pb-0 dark:border-zinc-700 dark:text-zinc-400">
              <span aria-hidden="true" className="absolute -left-[7px] top-1 size-3 rounded-full border-2 border-zinc-300 bg-zinc-100 dark:border-zinc-600 dark:bg-zinc-800" />
              <Badge variant="secondary" className="bg-zinc-100 font-normal text-zinc-500 hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-400">{fleetLabel[stage]}</Badge>
            </li>)}
          </ol>
          {record.data.maintenanceId && (
            <p className="mt-4 text-xs text-muted-foreground">
              Manutenção vinculada ao histórico do veículo.
            </p>
          )}
      </div>
      {canComment && (
        <div className="space-y-4 pt-5">
          {manager && Boolean(transitions[record.status]?.length) && (
            <FleetField label="Próxima ação">
              <FleetSelect
                value={status}
                onChange={setStatus}
                placeholder="Somente adicionar informações"
                options={(transitions[record.status] ?? [])
                  .filter((s) => s !== "completed" || fleetCan(data, "maintenance.create"))
                  .map((s) => ({ value: s, label: fleetLabel[s] ?? s }))}
              />
            </FleetField>
          )}
          <FleetField label={status === "rejected" ? "Motivo da recusa *" : "Adicionar informação"}>
            <Textarea
              required={status === "rejected"}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </FleetField>
          {status === "completed" && (
            <div className="rounded-xl border p-4">
              <h3 className="mb-4 font-semibold">Dados da manutenção executada</h3>
              <MaintenanceFields data={data} value={maintenance} onChange={setMaintenance} />
            </div>
          )}
          
        </div>
      )}
    </FleetAttachmentDialog>
  )
}
export function FuelForm({ data, vehicleId: initialVehicleId, onClose, onSaved }: CommonProps & { vehicleId?: string }) {
  const admin = data.me.dashboard === "admin" && fleetCan(data, "fuels.create_from_profile")
  const trip = data.trips.find((t) => t.status === "active" && t.driverId === data.me.id)
  const [vehicleId, setVehicleId] = useState(admin ? initialVehicleId ?? "" : trip?.vehicleId ?? "")
  const vehicle = data.vehicles.find((v) => v.id === vehicleId)
  const [amount, setAmount] = useState(""),
    [uploading, setUploading] = useState(false),
    [invoice, setInvoice] = useState<FleetAttachment[]>([])
  const { busy, submit } = useSave(onSaved, onClose)
  return (
    <FleetAttachmentDialog busy={busy} open onClose={onClose} title="Registrar abastecimento"
      validateDetails={() => requireDetails(Boolean(vehicle), "Selecione o veículo.")}
      onSubmit={submit(async () => {
          if (!invoice[0]) throw new Error("Anexe a nota fiscal.")
          return fleetWrite("post", "fuels", {
            ...(admin ? { vehicleId } : {}),
            amount: Number(amount.replace(",", ".")),
            invoice: invoice[0],
            locationName: "",
          })
        })}
      saveLabel="Registrar abastecimento"
      attachmentsDisabled={!invoice.length}
      disabled={
            !vehicle ||
            uploading ||
            (!admin && !vehicle.telemetry?.fresh) ||
            !amount ||
            Number(amount.replace(",", ".")) <= 0
          }
      attachments={<FleetUpload label="Nota fiscal do abastecimento" single value={invoice} onChange={setInvoice} onBusyChange={setUploading} />}
    >
      <div className="space-y-4">
        {admin && <FleetField label="Veículo">
          <FleetSelect value={vehicleId} onChange={setVehicleId} placeholder="Selecione o veículo" options={data.vehicles.map(vehicle => ({ value: vehicle.id, label: `${vehicle.plate}${vehicle.model ? ` · ${vehicle.model}` : ""}` }))} />
        </FleetField>}
        <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-4">
          <Fuel className="h-8 w-8 text-primary" />
          <div>
            <p className="font-semibold">{vehicle?.plate ?? (admin ? "Selecione um veículo" : "Nenhum uso ativo")}</p>
            <p className="text-sm text-muted-foreground">
              {fleetKm(vehicle?.telemetry?.odometer)} · {admin && !vehicle?.telemetry?.fresh ? "Última leitura disponível do rastreador" : "Quilometragem e localização pelo rastreador"}
            </p>
          </div>
        </div>
        {admin && vehicle && !vehicle.telemetry?.fresh && <p role="status" className="text-xs text-muted-foreground">{vehicle.telemetry?.odometer != null ? "O rastreador está sem leitura recente. Será usada a última quilometragem disponível, sem atribuir uma localização atual." : "Sem leitura do rastreador. O abastecimento será registrado sem quilometragem e localização."}</p>}
        <FleetField label="Valor total (R$)">
          <Input
            required
            type="text"
            inputMode="decimal"
            pattern="[0-9]+([.,][0-9]{1,2})?"
            placeholder="0,00"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </FleetField>
        <p className="text-xs text-muted-foreground">
          {admin ? "A nota fiscal e o valor ficam vinculados ao veículo selecionado. Se houver um uso ativo, ele será vinculado automaticamente." : trip?.vehicleId === vehicleId ? "A foto e o valor ficam vinculados ao seu uso ativo neste veículo." : "A foto e o valor ficam vinculados a este veículo e ao seu cadastro."}
        </p>
        
      
      </div>
    </FleetAttachmentDialog>
  )
}
