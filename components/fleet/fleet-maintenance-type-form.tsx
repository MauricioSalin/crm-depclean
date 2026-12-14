"use client"

import { useId, useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { fleetWrite, type FleetRecord } from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { CheckboxField } from "@/components/ui/checkbox-field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Footer, useSave } from "./fleet-forms"
import { FleetDialog, FleetField, FleetSelect } from "./fleet-ui"
import type { MaintenanceField } from "./fleet-maintenance-data"

export function FleetMaintenanceTypeForm({ record, onClose, onSaved }: {
  record?: FleetRecord
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const activeId = useId()
  const [form, setForm] = useState(() => ({
    name: record?.data.name ?? record?.name ?? "",
    fields: structuredClone(record?.data.fields ?? []) as MaintenanceField[],
    recurrence: structuredClone(record?.data.recurrence ?? { km: null, count: null, unit: "months" }),
    active: record?.data.active ?? true,
  }))
  const { busy, submit } = useSave(onSaved, onClose)
  const invalid = !form.name.trim() || form.fields.some((field) => !field.name.trim())
  const changeField = (id: string, values: Partial<MaintenanceField>) => setForm((current) => ({
    ...current, fields: current.fields.map((field) => field.id === id ? { ...field, ...values } : field),
  }))
  return <FleetDialog open busy={busy} onClose={onClose}
    title={record ? "Editar tipo de manutenção" : "Novo tipo de manutenção"}
    className="sm:max-w-2xl"
    onSubmit={(event) => {
      if (busy || invalid || !event.currentTarget.reportValidity()) { event.preventDefault(); return }
      submit(() => fleetWrite(record ? "patch" : "post", `config/maintenance_types${record ? `/${record.id}` : ""}`, {
        data: { ...form, name: form.name.trim(), fields: form.fields.map((field) => ({ ...field, name: field.name.trim() })) },
        ...(record ? { revision: record.revision } : {}),
      }))(event)
    }}
    footer={<Footer busy={busy} disabled={invalid} onClose={onClose} />}
  >
    <div className="space-y-6">
      <FleetField label="Nome"><Input required maxLength={120} disabled={busy} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></FleetField>
      <section aria-label="Campos da manutenção" className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold">Campos</h3>
          <Button type="button" size="sm" variant="outline" disabled={busy || form.fields.length >= 30}
            onClick={() => setForm((current) => ({ ...current, fields: [...current.fields, { id: crypto.randomUUID(), name: "", type: "text", required: false }] }))}>
            <Plus className="mr-2 h-4 w-4" />Adicionar campo
          </Button>
        </div>
        {!form.fields.length && <div className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Nenhum campo adicionado.</div>}
        {form.fields.map((field, index) => <div key={field.id} role="group" aria-label={`Campo ${index + 1}`} data-slot="maintenance-type-field"
          className="grid min-w-0 grid-cols-[minmax(0,1fr)_2rem] gap-3 rounded-xl border bg-card p-4 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_2rem]">
          <div className="col-span-2 min-w-0 sm:col-span-1"><FleetField label="Nome do campo">
            <Input required maxLength={100} disabled={busy} value={field.name} onChange={(event) => changeField(field.id, { name: event.target.value })} />
          </FleetField></div>
          <div className="min-w-0"><FleetField label="Tipo de dado">
            <FleetSelect disabled={busy} value={field.type} onChange={(type) => changeField(field.id, { type: type as MaintenanceField["type"] })}
              options={[{ value: "text", label: "Texto" }, { value: "number", label: "Número" }, { value: "mileage", label: "Quilometragem" }, { value: "date", label: "Data / prazo" }]} />
          </FleetField></div>
          <Button type="button" size="icon-sm" variant="ghost" className="self-end text-muted-foreground hover:text-destructive"
            aria-label={`Remover campo ${index + 1}`} disabled={busy}
            onClick={() => setForm((current) => ({ ...current, fields: current.fields.filter((item) => item.id !== field.id) }))}>
            <Trash2 className="h-4 w-4" />
          </Button>
          <div className="col-span-2 border-t pt-3 sm:col-span-3">
            <CheckboxField label="Obrigatório" aria-label={`Campo ${index + 1} obrigatório`} checked={field.required} disabled={busy}
              onCheckedChange={(required) => changeField(field.id, { required: required === true })} />
          </div>
        </div>)}
      </section>
      <div className="flex items-center justify-between gap-3 rounded-xl border p-4">
        <Label htmlFor={activeId}>Ativo</Label>
        <Switch id={activeId} checked={form.active} disabled={busy} onCheckedChange={(active) => setForm({ ...form, active })} />
      </div>
    </div>
  </FleetDialog>
}
