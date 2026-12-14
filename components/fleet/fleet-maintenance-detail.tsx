"use client"

import { Truck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { fleetDate, fleetKm, fleetMoney, type FleetAttachment, type FleetData, type FleetRecord } from "@/lib/api/fleet"
import { FleetDialog, FleetFile } from "./fleet-ui"

type MaintenanceField = { id: string; name: string; type: "text" | "number" | "mileage" | "date" }

function hasValue(value: unknown): value is string | number {
  return typeof value === "number" ? Number.isFinite(value) : typeof value === "string" && value.trim() !== ""
}

function fieldValue(field: MaintenanceField, value: string | number) {
  if (field.type === "date") return fleetDate(String(value))
  if (field.type === "number" || field.type === "mileage") {
    const number = Number(value)
    if (Number.isFinite(number)) {
      const formatted = number.toLocaleString("pt-BR", { maximumFractionDigits: 20 })
      return field.type === "mileage" ? `${formatted} km` : formatted
    }
  }
  return String(value)
}

export function MaintenanceDetail({ record, data, onClose }: { record: FleetRecord; data: FleetData; onClose: () => void }) {
  const vehicle = data.vehicles.find((entry) => entry.id === record.vehicleId)
  const type = data.configs.find((entry) => entry.kind === "maintenance_types" && entry.id === record.data.typeId)
  // Saved definitions preserve the meaning of historical values after a type is edited or removed.
  const definitions: MaintenanceField[] = record.data.fieldDefinitions ?? type?.data.fields ?? []
  const fields = definitions.filter((field) => field.id !== "executedAt" && field.id !== "maintenance-date" && hasValue(record.data.values?.[field.id]))
  const notes = typeof record.data.notes === "string" ? record.data.notes.trim() : ""
  const attachments: FleetAttachment[] = record.data.attachments ?? []
  const invoice: FleetAttachment | undefined = record.data.invoice ?? undefined
  const hasForecast = record.data.nextDate || record.data.nextOdometer != null

  return (
    <FleetDialog open onClose={onClose} title="Detalhes da manutenção" description={record.data.typeName || record.name}
      footer={<Button type="button" variant="outline" onClick={onClose}>Fechar</Button>}>
      <div className="space-y-6 text-sm">
        <div className="flex min-w-0 items-center gap-3 rounded-lg bg-muted/50 p-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-background text-muted-foreground"><Truck className="size-5" aria-hidden="true" /></div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Veículo</p>
            <p className="break-words font-semibold">{vehicle?.plate || "Veículo indisponível"}</p>
            {vehicle?.model && <p className="break-words text-xs text-muted-foreground">{vehicle.model}</p>}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-4">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Data de execução</dt><dd className="mt-1 font-medium">{fleetDate(record.data.executedAt)}</dd></div>
          {hasValue(record.data.amount) && <div className="min-w-0"><dt className="text-xs text-muted-foreground">Valor</dt><dd className="mt-1 break-words font-medium">{fleetMoney(Number(record.data.amount))}</dd></div>}
        </dl>

        {fields.length > 0 && <section className="space-y-4 border-t pt-5" aria-label="Dados da manutenção">
          <h3 className="font-semibold">Dados da manutenção</h3>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {fields.map((field) => <div key={field.id} className="min-w-0">
              <dt className="break-words text-xs text-muted-foreground">{field.name}</dt>
              <dd className="mt-1 whitespace-pre-wrap break-words font-medium">{fieldValue(field, record.data.values[field.id])}</dd>
            </div>)}
          </dl>
        </section>}

        {hasForecast && <section className="space-y-2 border-t pt-5" aria-label="Próxima previsão">
          <h3 className="font-semibold">Próxima previsão</h3>
          <p>{[record.data.nextOdometer != null ? fleetKm(record.data.nextOdometer) : null, record.data.nextDate ? fleetDate(record.data.nextDate) : null].filter(Boolean).join(" · ")}</p>
        </section>}

        {notes && <section className="space-y-2 border-t pt-5" aria-label="Observações">
          <h3 className="font-semibold">Observações</h3>
          <p className="whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">{notes}</p>
        </section>}

        {(invoice || attachments.length > 0) && <section className="space-y-4 border-t pt-5" aria-label="Documentos e fotos">
          <h3 className="font-semibold">Documentos e fotos</h3>
          {invoice && <div className="space-y-2"><p className="text-xs text-muted-foreground">Nota fiscal</p><FleetFile file={invoice} /></div>}
          {attachments.length > 0 && <div className="flex flex-wrap gap-2">{attachments.map((file) => <FleetFile key={file.id} file={file} />)}</div>}
        </section>}

        {record.updatedAt && <p className="border-t pt-4 text-xs text-muted-foreground">Atualizado em {fleetDate(record.updatedAt)}</p>}
      </div>
    </FleetDialog>
  )
}
