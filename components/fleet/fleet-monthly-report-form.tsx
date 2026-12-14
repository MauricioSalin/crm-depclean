"use client"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Mail } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { fleetWrite, type FleetData, type FleetRecord } from "@/lib/api/fleet"
import { getApiErrorMessage } from "@/lib/api/errors"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { MultiSelect } from "@/components/ui/multi-select"
import { Skeleton } from "@/components/ui/skeleton"
import { NotificationRuleStatus } from "@/components/configuracoes/notification-rule-controls"
import { FleetDialog, FleetField } from "./fleet-ui"

export function FleetMonthlyReportForm({ data, record, onClose, onSaved }: { data: FleetData; record: FleetRecord; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState(() => structuredClone(record.data))
  const [busy, setBusy] = useState(false)
  const recipients = useQuery({ queryKey: ["fleet", "monthly-report-recipients", data.me.id], queryFn: async () => (await api.get<{ data: Array<{ id: string; name: string; email: string }> }>("/fleet/report-recipients")).data.data })
  const available = (recipients.data ?? []).filter((user) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email))
  const recipientOptions = [
    ...available.map((user) => ({ id: user.id, name: user.name, subtitle: user.email })),
    ...(form.recipientIds as string[]).filter((id) => !available.some((user) => user.id === id)).map((id) => ({ id, name: recipients.data?.find((user) => user.id === id)?.name ?? "Destinatário indisponível", subtitle: "Remova este destinatário antes de salvar." })),
  ]
  const delivery = data.integration.monthlyEmail
  return <FleetDialog open busy={busy} onClose={onClose} title="Relatório mensal por e-mail" onSubmit={async (event) => {
    event.preventDefault()
    if (form.enabled && !form.recipientIds.length) { toast.error("Selecione pelo menos um administrador."); return }
    setBusy(true)
    try {
      await fleetWrite("patch", "config/alerts/monthly_report", { revision: record.revision, data: { ...form, channels: ["email"], maintenanceRules: [] } })
      await onSaved()
      onClose()
      toast.success("Relatório mensal configurado.")
    } catch (error) { toast.error(getApiErrorMessage(error, "Não foi possível salvar a configuração.")) }
    finally { setBusy(false) }
  }} footer={<><Button type="button" variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={busy || recipients.isPending || recipients.isError}>{busy ? "Salvando…" : "Salvar"}</Button></>}>
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">No dia 1 de cada mês, os administradores selecionados recebem o relatório completo do mês anterior: usos, quilômetros registrados, abastecimentos, manutenções e custos por veículo, com resumo em CSV.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FleetField label="Dia do envio"><Input value="Todo dia 1" readOnly /></FleetField>
        <FleetField label="Horário do envio (Brasília)"><Input type="time" required value={form.monthlySendTime ?? "08:00"} onChange={(event) => setForm((current) => ({ ...current, monthlySendTime: event.target.value }))} /></FleetField>
      </div>
      <div className="space-y-2"><p className="text-sm font-medium">Canal</p><Badge variant="outline"><Mail className="mr-1 h-3.5 w-3.5" />E-mail</Badge></div>
      <FleetField label="Administradores que receberão o relatório">
        {recipients.isPending ? <Skeleton className="h-10 w-full" aria-label="Carregando administradores" /> : recipients.isError ? <div role="alert" className="space-y-2 text-sm"><p>Não foi possível carregar os administradores.</p><Button type="button" variant="outline" onClick={() => void recipients.refetch()}>Tentar novamente</Button></div> : <MultiSelect ariaLabel="Administradores do relatório mensal" options={recipientOptions} selected={form.recipientIds} onChange={(recipientIds) => setForm((current) => ({ ...current, recipientIds }))} placeholder="Selecionar administradores..." searchPlaceholder="Buscar por nome ou e-mail..." emptyMessage="Nenhum administrador com e-mail cadastrado." />}
      </FleetField>
      {recipients.data?.some((user) => !available.some((entry) => entry.id === user.id)) && <p className="text-xs text-muted-foreground">Administradores sem e-mail válido precisam atualizar o cadastro antes de receber o relatório.</p>}
      {form.recipientIds.some((id: string) => !available.some((user) => user.id === id)) && recipients.isSuccess && <p role="alert" className="text-sm text-destructive">Há destinatários indisponíveis. Revise a seleção antes de salvar.</p>}
      <NotificationRuleStatus checked={form.enabled} onChange={(enabled) => setForm((current) => ({ ...current, enabled }))} />
      {delivery && <p role="status" className="rounded-lg bg-muted/50 p-3 text-sm">{!delivery.configured ? "O serviço de e-mail ainda precisa ser configurado para iniciar as entregas." : delivery.dryRun ? "O envio de e-mails está em modo de simulação. Nenhum e-mail será enviado enquanto esse modo estiver ativo." : !delivery.scheduled ? "O agendamento automático ainda precisa ser habilitado para iniciar as entregas." : "Serviço de e-mail pronto para os próximos envios agendados."}</p>}
      <p className="text-xs text-muted-foreground">Salvar configura o próximo envio. Não há envio imediato nem reenvio de meses anteriores.</p>
    </div>
  </FleetDialog>
}
