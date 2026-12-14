"use client"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Bell, Edit } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetCan, fleetWrite, type FleetData, type FleetRecord } from "@/lib/api/fleet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { EmptyState } from "@/components/ui/empty-state"
import { FilterSearchInput } from "@/components/ui/filter-search-input"
import { DataPagination } from "@/components/ui/data-pagination"

const automaticRecipients = new Set(["checkout_return", "fuel_reminder"])
const duration = (minutes: number) =>
  minutes >= 1440
    ? `${Math.round(minutes / 1440)} dia(s)`
    : minutes >= 60
      ? `${Math.round(minutes / 60)} hora(s)`
      : `${minutes} minuto(s)`
const summaries: Record<string, (rule: FleetRecord) => string> = {
  checkout_return: (r) =>
    `Após retornar à empresa e permanecer parado por ${duration(r.data.minutes)}, no raio de ${r.data.radius} m.`,
  fuel_reminder: (r) =>
    `Ao chegar a um posto cadastrado com a ignição desligada. Intervalo de ${duration(r.data.cooldownMinutes ?? 60)} entre lembretes.`,
  request_new: () => "Quando uma solicitação de manutenção é aberta.",
  request_waiting: (r) => `Quando uma solicitação aguarda aprovação por ${duration(r.data.minutes)}.`,
  request_approved: (r) =>
    `Quando uma solicitação aprovada fica sem andamento por ${duration(r.data.minutes)}.`,
  request_in_progress: (r) =>
    `Quando uma manutenção em andamento fica sem conclusão por ${duration(r.data.minutes)}.`,
  monthly_report: (r) => `Todo dia 1 às ${r.data.monthlySendTime ?? "08:00"} (Brasília), com os dados do mês anterior.`,
}

export function FleetAlertSettings({
  data,
  onEdit,
  onSaved,
}: {
  data: FleetData
  onEdit: (rule: FleetRecord) => void
  onSaved: () => Promise<void>
}) {
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [savingId, setSavingId] = useState<string | null>(null)
  const canEdit = fleetCan(data, "alerts.edit")
  const recipients = useQuery({
    queryKey: ["fleet-recipients"],
    enabled: canEdit,
    queryFn: async () =>
      (await api.get<{ data: Array<{ id: string; name: string }> }>("/fleet/recipients")).data.data,
  })
  const rules = data.configs.filter(
    (r) =>
      r.kind === "alerts" &&
      `${r.name} ${summaries[r.id]?.(r) ?? ""}`
        .toLocaleLowerCase("pt-BR")
        .includes(search.toLocaleLowerCase("pt-BR")),
  )
  const pages = Math.max(1, Math.ceil(rules.length / pageSize)),
    currentPage = Math.min(page, pages)
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-col gap-3 overflow-visible p-1 sm:flex-row sm:items-center">
        <FilterSearchInput
          wrapperClassName="w-full sm:max-w-md"
          placeholder="Buscar regras..."
          aria-label="Buscar regras de alerta"
          value={search}
          onValueChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
        />
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {!rules.length ? (
          <EmptyState icon={Bell} title="Nenhuma regra encontrada." className="md:col-span-2" />
        ) : (
          rules.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((rule) => (
            <Card key={rule.id} className={`flex h-full min-w-0 flex-col ${!rule.data.enabled ? "opacity-60" : ""}`}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
                  <div className="flex min-w-0 flex-1 basis-full items-start gap-3 sm:basis-auto">
                    <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <Bell className="h-4.5 w-4.5" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle
                        role="heading"
                        aria-level={3}
                        className="min-w-0 break-words text-base leading-tight"
                      >
                        {rule.name}
                      </CardTitle>
                      <CardDescription className="mt-1 text-sm">
                        {rule.id === "monthly_report" ? "Relatório por e-mail" : automaticRecipients.has(rule.id) ? "Lembrete ao motorista" : "Alerta da operação"}
                      </CardDescription>
                    </div>
                  </div>
                  <div className="ml-auto flex items-center gap-2">
                    <Badge variant="secondary" className="shrink-0 whitespace-nowrap">
                      Padrão
                    </Badge>
                    {canEdit && (
                      <>
                        <Switch
                          aria-label={`Ativar ${rule.name}`}
                          checked={rule.data.enabled}
                          disabled={savingId !== null}
                          onCheckedChange={async (enabled) => {
                            setSavingId(rule.id)
                            try {
                              await fleetWrite("patch", `config/alerts/${rule.id}`, {
                                data: { ...rule.data, enabled },
                                revision: rule.revision,
                              })
                              await onSaved()
                            } catch (error) {
                              toast.error(getApiErrorMessage(error, "Não foi possível atualizar a regra."))
                            } finally {
                              setSavingId(null)
                            }
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar notificação ${rule.name}`}
                          onClick={() => onEdit(rule)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-3 text-sm">
                <div className="text-sm text-muted-foreground">{summaries[rule.id]?.(rule) ?? rule.name}</div>
                <div className="mt-auto space-y-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {rule.data.channels.map((channel: string) => (
                      <Badge key={channel} variant="outline">
                        {(
                          { system: "Aplicação", push: "Push", whatsapp: "WhatsApp", email: "E-mail" } as Record<
                            string,
                            string
                          >
                        )[channel] ?? channel}
                      </Badge>
                    ))}
                  </div>
                  {automaticRecipients.has(rule.id) ? (
                    <span className="text-xs text-muted-foreground">
                      Destinatário automático: motorista responsável pelo uso.
                    </span>
                  ) : rule.data.recipientIds.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {recipients.data ? (
                        rule.data.recipientIds.map((id: string) => (
                          <Badge key={id} variant="outline" className="px-3 py-1 text-xs">
                            {recipients.data.find((user) => user.id === id)?.name ?? "Usuário indisponível"}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {rule.data.recipientIds.length} destinatário(s) configurado(s).
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">Nenhum destinatário vinculado.</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
      <DataPagination
        className="[&>div:last-child]:max-w-full [&>div:last-child]:flex-wrap sm:[&>div:last-child]:flex-nowrap"
        currentPage={currentPage}
        totalPages={pages}
        pageSize={pageSize}
        totalItems={rules.length}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size)
          setPage(1)
        }}
      />
    </div>
  )
}
