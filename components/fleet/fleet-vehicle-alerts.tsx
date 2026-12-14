"use client"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Bell, Plus, Pencil, Trash2, MessageCircle } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetCan, fleetDate, fleetWrite, type FleetData, type FleetRecord, type FleetVehicle } from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { CheckboxField } from "@/components/ui/checkbox-field"
import { NumericInput } from "@/components/ui/numeric-input"
import { DatePicker } from "@/components/ui/date-picker"
import { MultiSelect } from "@/components/ui/multi-select"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/ui/empty-state"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { NotificationChannels, NotificationRuleStatus } from "@/components/configuracoes/notification-rule-controls"
import { parseCivilDate, toCivilDateKey } from "@/lib/date-utils"
import { FleetDialog, FleetField, FleetSelect } from "./fleet-ui"
import { FleetSkeleton } from "./fleet-loading"
import { MaintenanceDataFields, type MaintenanceField } from "./fleet-maintenance-data"
import { useSave } from "./fleet-forms"

type Values = Record<string, string | number>
type Condition = { fieldId: string; interval: number; unit: "km" | "days" | "months" | "years"; operator?: "gte" | "lte" | "eq"; target?: string | number }
type AlertData = { name: string; typeId: string; enabled: boolean; values: Values; conditions: Condition[]; channels: string[]; recipientIds: string[] }
const executionDateField: MaintenanceField = { id: "executedAt", name: "Prazo", type: "date", required: false }
const units = { km: ["km", "km"], days: ["dia", "dias"], months: ["mês", "meses"], years: ["ano", "anos"] }
const operators = { gte: "atingir ou ultrapassar", lte: "ficar igual ou abaixo de", eq: "for igual a" }
function conditionLabel(condition: Condition, fields: MaintenanceField[]) {
  const field = fields.find((entry) => entry.id === condition.fieldId)
  const period = `${condition.interval.toLocaleString("pt-BR")} ${units[condition.unit][condition.interval === 1 ? 0 : 1]}`
  if (condition.fieldId === "executedAt") return condition.target !== undefined
    ? `A partir de ${fleetDate(String(condition.target))}.`
    : `Após ${period} da última manutenção.`
  if (field?.type === "mileage") return condition.target !== undefined
    ? `Ao atingir ${Number(condition.target).toLocaleString("pt-BR")} km.`
    : `Após percorrer ${condition.interval.toLocaleString("pt-BR")} km desde a última manutenção.`
  return condition.target !== undefined
    ? `${field?.name ?? "Dado"}: ${field?.type === "date" ? fleetDate(String(condition.target)) : `${operators[condition.operator ?? "gte"]} ${typeof condition.target === "number" ? condition.target.toLocaleString("pt-BR") : condition.target}`}.`
    : `${field?.name ?? "Dado"}: após ${period}.`
}

export function FleetVehicleAlerts({ data, vehicle, onSaved }: { data: FleetData; vehicle: FleetVehicle; onSaved: () => Promise<void> }) {
  const query = useQuery({ queryKey: ["fleet", "vehicle-alerts", data.me.id, vehicle.id], queryFn: async () => (await api.get<{ data: FleetRecord[] }>(`/fleet/vehicles/${vehicle.id}/alerts`)).data.data })
  const [editing, setEditing] = useState<FleetRecord | "new" | null>(null)
  const [removing, setRemoving] = useState<FleetRecord | null>(null)
  const [busy, setBusy] = useState(false)
  const canEdit = fleetCan(data, "alerts.edit")
  const recipients = useQuery({ queryKey: ["fleet-recipients", data.me.id], enabled: canEdit, queryFn: async () => (await api.get<{ data: Array<{ id: string; name: string }> }>("/fleet/recipients")).data.data })
  return <div className="space-y-4">
    <div className="flex justify-end">
      {canEdit && <Button disabled={query.isPending || query.isError} onClick={() => setEditing("new")}><Plus className="mr-2 h-4 w-4" />Criar alerta</Button>}
    </div>
    {query.isPending ? <FleetSkeleton name="alertas do veículo" variant="alerts" /> : query.isError ? <div role="alert" className="space-y-2 text-sm"><p>Não foi possível carregar os alertas do veículo.</p><Button variant="outline" onClick={() => void query.refetch()}>Tentar novamente</Button></div> : !query.data.length ? <EmptyState icon={Bell} title="Nenhum alerta configurado para este veículo." /> : <div className="grid min-w-0 gap-4 md:grid-cols-2">{query.data.map((record) => {
      const type = data.configs.find((entry) => entry.id === record.data.typeId && entry.kind === "maintenance_types")
      return <Card key={record.id} data-testid="fleet-vehicle-alert-card" className={`flex h-full min-w-0 flex-col ${record.data.enabled ? "" : "opacity-60"}`}>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
            <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-auto">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Bell className="h-4.5 w-4.5" /></div>
              <div className="min-w-0"><CardTitle role="heading" aria-level={3} className="min-w-0 break-words text-base leading-tight">{record.name}</CardTitle><CardDescription className="mt-1 text-sm">{type?.name ?? "Manutenção indisponível"}</CardDescription></div>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {canEdit ? <>
                <Switch aria-label={`Ativar alerta ${record.name}`} checked={record.data.enabled} disabled={busy} onCheckedChange={async (enabled) => {
                  setBusy(true)
                  try { await fleetWrite("patch", `vehicles/${vehicle.id}/alerts/${record.id}`, { data: { ...record.data, enabled }, revision: record.revision }); await onSaved() }
                  catch (error) { toast.error(getApiErrorMessage(error, "Não foi possível atualizar o alerta.")) }
                  finally { setBusy(false) }
                }} />
                <Button size="icon" variant="ghost" disabled={busy} aria-label={`Editar alerta ${record.name}`} onClick={() => setEditing(record)}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" disabled={busy} aria-label={`Remover alerta ${record.name}`} onClick={() => setRemoving(record)}><Trash2 className="h-4 w-4" /></Button>
              </> : <Badge variant="secondary">{record.data.enabled ? "Ativo" : "Inativo"}</Badge>}
            </div>
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-3 text-sm">
          <ul className="space-y-1 text-sm text-muted-foreground">{(record.data.conditions as Condition[]).map((condition) => <li className="break-words" key={condition.fieldId}>{conditionLabel(condition, [executionDateField, ...(type?.data.fields ?? [])])}</li>)}</ul>
          <div className="mt-auto space-y-3 pt-1">
            <div className="flex flex-wrap gap-1.5">{record.data.channels.map((channel: string) => <Badge key={channel} variant="outline">{({ system: "Aplicação", push: "Push", whatsapp: "WhatsApp" } as Record<string, string>)[channel]}</Badge>)}</div>
            <div className="flex flex-wrap gap-1.5">{recipients.data ? record.data.recipientIds.map((id: string) => <Badge key={id} variant="outline" className="px-3 py-1 text-xs">{recipients.data.find((user) => user.id === id)?.name ?? "Usuário indisponível"}</Badge>) : <span className="text-xs text-muted-foreground">{record.data.recipientIds.length} {record.data.recipientIds.length === 1 ? "destinatário" : "destinatários"}</span>}</div>
          </div>
      </CardContent></Card>
    })}</div>}
    {editing && <VehicleAlertForm data={data} vehicle={vehicle} record={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
    <ConfirmActionDialog open={Boolean(removing)} title="Remover alerta do veículo" description="Este alerta deixará de gerar avisos para o veículo. As entregas pendentes deste alerta serão canceladas." confirmLabel="Remover alerta" busy={busy} onOpenChange={(open) => { if (!open && !busy) setRemoving(null) }} onConfirm={async () => {
      if (!removing || busy) return
      setBusy(true)
      try { await fleetWrite("delete", `vehicles/${vehicle.id}/alerts/${removing.id}?revision=${removing.revision}`); await onSaved(); setRemoving(null); toast.success("Alerta removido.") }
      catch (error) { toast.error(getApiErrorMessage(error, "Não foi possível remover o alerta.")) }
      finally { setBusy(false) }
    }} />
  </div>
}

function VehicleAlertForm({ data, vehicle, record, onClose, onSaved }: { data: FleetData; vehicle: FleetVehicle; record?: FleetRecord; onClose: () => void; onSaved: () => Promise<void> }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState<AlertData>(() => record ? structuredClone(record.data) as AlertData : { name: "", typeId: "", enabled: true, values: {}, conditions: [], channels: ["system"], recipientIds: [] })
  const patch = (next: Partial<AlertData>) => setForm((current) => ({ ...current, ...next }))
  const types = data.configs.filter((entry) => entry.kind === "maintenance_types" && (entry.data.active !== false || entry.id === form.typeId))
  const type = types.find((entry) => entry.id === form.typeId)
  const fields: MaintenanceField[] = type?.data.fields ?? []
  const conditionFields = [executionDateField, ...fields]
  const reference = useQuery({ queryKey: ["fleet", "maintenance-reference", data.me.id, form.typeId, vehicle.id], enabled: Boolean(form.typeId), staleTime: 0, placeholderData: undefined, queryFn: async () => (await api.get<{ data: { executedAt: string; values: Values } | null }>("/fleet/maintenance-reference", { params: { typeId: form.typeId, vehicleId: vehicle.id } })).data.data })
  const recipients = useQuery({ queryKey: ["fleet-recipients", data.me.id], queryFn: async () => (await api.get<{ data: Array<{ id: string; name: string }> }>("/fleet/recipients")).data.data })
  const recipientOptions = [...(recipients.data ?? []), ...form.recipientIds.filter((id) => !recipients.data?.some((user) => user.id === id)).map((id) => ({ id, name: "Destinatário indisponível", subtitle: "Remova este destinatário antes de salvar." }))]
  const latest: Values = reference.data ? { ...reference.data.values, executedAt: reference.data.executedAt } : {}
  const values = { ...form.values, ...latest }
  const { busy, save } = useSave(onSaved, onClose)
  const setCondition = (fieldId: string, change: Partial<Condition>) => patch({ conditions: form.conditions.map((condition) => condition.fieldId === fieldId ? { ...condition, ...change } : condition) })
  const blocked = busy || !type || reference.isPending || reference.isError || recipients.isPending || recipients.isError
  return <FleetDialog open busy={busy} onClose={onClose} title={`${record ? "Editar" : "Criar"} alerta · ${vehicle.plate}`} onSubmit={(event) => {
    event.preventDefault()
    if (blocked || !event.currentTarget.reportValidity()) return
    if (step === 0) {
      if (!form.name.trim() || !form.typeId) { toast.error("Informe o nome do alerta e a manutenção."); return }
      if (fields.some((field) => field.required && (values[field.id] === undefined || values[field.id] === ""))) { toast.error("Preencha os dados obrigatórios da manutenção."); return }
      setStep(1); return
    }
    if (!form.conditions.length) { toast.error("Selecione pelo menos um dado para acompanhar."); return }
    if (form.conditions.some((condition) => condition.target === "" || (condition.target === undefined && (values[condition.fieldId] === undefined || values[condition.fieldId] === "")))) { toast.error("Preencha os valores de referência e os limites selecionados."); return }
    if (!form.channels.length || !form.recipientIds.length) { toast.error("Selecione os canais e quem receberá o alerta."); return }
    void save(() => fleetWrite(record ? "patch" : "post", `vehicles/${vehicle.id}/alerts${record ? `/${record.id}` : ""}`, { data: { ...form, values }, ...(record ? { revision: record.revision } : {}) })).catch(() => undefined)
  }} footer={<><Button type="button" variant="outline" disabled={busy} onClick={() => step === 0 ? onClose() : setStep(0)}>{step === 0 ? "Cancelar" : "Voltar"}</Button><Button key={step} type="submit" disabled={blocked}>{busy ? "Salvando…" : step === 0 ? "Continuar" : "Salvar alerta"}</Button></>}>
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground">{step === 0 ? "1 de 2 · Manutenção e dados de referência" : "2 de 2 · Condições e destinatários"}</p>
      {step === 0 ? <>
        <FleetField label="Nome do alerta"><Input required maxLength={120} value={form.name} onChange={(event) => patch({ name: event.target.value })} placeholder="Ex.: Próxima troca de óleo" /></FleetField>
        <FleetField label="Manutenção"><FleetSelect value={form.typeId} options={types.map((entry) => ({ value: entry.id, label: entry.name }))} onChange={(typeId) => patch({ typeId, values: {}, conditions: [] })} /></FleetField>
        {!types.length && <p className="text-sm text-muted-foreground">Cadastre um tipo de manutenção nas configurações para criar alertas.</p>}
        {type && (fields.length > 0 || reference.isError) && <div className="space-y-4"><h3 className="text-sm font-semibold">Dados da manutenção</h3>{reference.isPending ? <Skeleton className="h-20 w-full" aria-label="Carregando última manutenção" /> : reference.isError ? <div role="alert" className="space-y-2 text-sm"><p>Não foi possível consultar a última manutenção.</p><Button type="button" variant="outline" onClick={() => void reference.refetch()}>Tentar novamente</Button></div> : fields.map((field) => <MaintenanceDataFields key={field.id} fields={[field]} values={values} readOnly={latest[field.id] !== undefined} onChange={(next) => patch({ values: next })} />)}</div>}
      </> : <>
        <div className="space-y-4"><h3 className="text-sm font-semibold">Quando alertar</h3>
          {conditionFields.map((field) => {
            const condition = form.conditions.find((entry) => entry.fieldId === field.id)
            const offset = condition?.target === undefined
            return <div key={field.id} className="space-y-3 border-b pb-4">
              <CheckboxField label={field.id === "executedAt" ? "Acompanhar prazo" : `Acompanhar ${field.name}`} checked={Boolean(condition)} onCheckedChange={(checked) => patch({ conditions: checked ? [...form.conditions, { fieldId: field.id, interval: 1, unit: field.type === "mileage" ? "km" : "months", ...(field.id === "executedAt" && !values.executedAt ? { operator: "gte" as const, target: "" } : ["number", "text"].includes(field.type) ? { operator: field.type === "text" ? "eq" as const : "gte" as const, target: field.type === "text" ? "" : 0 } : {}) }] : form.conditions.filter((entry) => entry.fieldId !== field.id) })} />
              {condition && <>
                {field.type !== "text" && <FleetField label={field.id === "executedAt" ? "Condição do prazo" : `Condição de ${field.name}`}><FleetSelect value={offset ? "offset" : condition.operator ?? "gte"} options={field.type === "mileage" ? [{ value: "offset", label: "Após percorrer uma distância" }, { value: "gte", label: "Ao atingir a quilometragem" }] : field.type === "date" ? [...(field.id !== "executedAt" || values.executedAt ? [{ value: "offset", label: "Após um prazo" }] : []), { value: "gte", label: "Na data ou depois" }] : [{ value: "gte", label: "Igual ou maior que" }, { value: "lte", label: "Igual ou menor que" }, { value: "eq", label: "Igual a" }]} onChange={(mode) => setCondition(field.id, mode === "offset" ? { operator: undefined, target: undefined, unit: field.type === "mileage" ? "km" : "months" } : { operator: mode as Condition["operator"], target: field.type === "date" ? "" : 0 })} /></FleetField>}
                {offset ? <div className="space-y-3">{field.id !== "executedAt" && <p className="text-xs text-muted-foreground">Referência: {values[field.id] === undefined || values[field.id] === "" ? "Preencha o dado na etapa anterior" : field.type === "date" ? fleetDate(String(values[field.id])) : `${values[field.id]} km`}</p>}<div className="grid gap-3 sm:grid-cols-2"><FleetField label={field.id === "executedAt" ? "Prazo" : field.type === "mileage" ? `Distância após ${field.name} (km)` : `Prazo após ${field.name}`}><NumericInput min={field.type === "mileage" ? 0.1 : 1} max={field.type === "mileage" ? 1e9 : condition.unit === "years" ? 100 : condition.unit === "months" ? 1200 : 36500} allowDecimal={field.type === "mileage"} required value={condition.interval} onValueChange={(interval) => setCondition(field.id, { interval })} /></FleetField>{field.type === "date" && <FleetField label={field.id === "executedAt" ? "Unidade do prazo" : `Unidade de ${field.name}`}><FleetSelect value={condition.unit} options={[{ value: "days", label: "Dias" }, { value: "months", label: "Meses" }, { value: "years", label: "Anos" }]} onChange={(unit) => setCondition(field.id, { unit: unit as Condition["unit"] })} /></FleetField>}</div></div> : <FleetField label={field.id === "executedAt" ? "Data do alerta" : `Valor limite de ${field.name}`}>
                  {field.type === "date" ? <DatePicker ariaLabel={field.id === "executedAt" ? "Data do alerta" : `Valor limite de ${field.name}`} value={parseCivilDate(String(condition.target ?? ""))} onChange={(date) => setCondition(field.id, { target: date ? toCivilDateKey(date) : "" })} /> : field.type === "text" ? <Input required value={condition.target ?? ""} onChange={(event) => setCondition(field.id, { target: event.target.value })} /> : <NumericInput required allowDecimal allowNegative={field.type === "number"} min={field.type === "mileage" ? 0 : undefined} value={condition.target} onValueChange={(target) => setCondition(field.id, { target })} />}
                </FleetField>}
              </>}
            </div>
          })}
        </div>
        <NotificationChannels options={[{ value: "system", label: "Sistema", icon: Bell }, { value: "push", label: "Push", icon: Bell }, { value: "whatsapp", label: "WhatsApp", icon: MessageCircle }]} selected={form.channels} onToggle={(channel) => patch({ channels: form.channels.includes(channel) ? form.channels.filter((entry) => entry !== channel) : [...form.channels, channel] })} />
        {form.channels.includes("whatsapp") && <p className="text-xs text-muted-foreground">O WhatsApp precisa estar configurado com um template aprovado para entregar os avisos.</p>}
        <FleetField label="Destinatários do alerta">{recipients.isPending ? <Skeleton className="h-10 w-full" /> : recipients.isError ? <div role="alert" className="space-y-2 text-sm"><p>Não foi possível carregar os destinatários.</p><Button type="button" variant="outline" onClick={() => void recipients.refetch()}>Tentar novamente</Button></div> : <MultiSelect ariaLabel="Destinatários do alerta do veículo" options={recipientOptions} selected={form.recipientIds} onChange={(recipientIds) => patch({ recipientIds })} placeholder="Selecionar usuários..." searchPlaceholder="Buscar usuário..." emptyMessage="Nenhum usuário disponível." />}</FleetField>
        <NotificationRuleStatus checked={form.enabled} onChange={(enabled) => patch({ enabled })} />
      </>}
    </div>
  </FleetDialog>
}
