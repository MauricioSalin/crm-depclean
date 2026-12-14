"use client"

import { Input } from "@/components/ui/input"
import { NumericInput } from "@/components/ui/numeric-input"
import { DatePicker } from "@/components/ui/date-picker"
import { parseCivilDate, toCivilDateKey } from "@/lib/date-utils"
import { FleetField } from "./fleet-ui"

export type MaintenanceField = { id: string; name: string; type: "text" | "number" | "mileage" | "date"; required: boolean }
type Values = Record<string, string | number>

export function MaintenanceDataFields({ fields, values, onChange, readOnly = false }: { fields: MaintenanceField[]; values: Values; onChange: (values: Values) => void; readOnly?: boolean }) {
  return <>{fields.map((field) => {
    const value = values[field.id] ?? ""
    const change = (next: string | number) => onChange({ ...values, [field.id]: next })
    const label = `${field.name}${field.required ? " *" : ""}`
    return <FleetField key={field.id} label={label}>
      {field.type === "date" ? <DatePicker readOnly={readOnly} ariaLabel={label} disabledDates={field.id === "executedAt" ? { after: new Date() } : undefined} value={parseCivilDate(String(value))} onChange={(date) => change(date ? toCivilDateKey(date) : "")} />
        : field.type === "text" ? <Input readOnly={readOnly} required={field.required} value={value} onChange={(event) => change(event.target.value)} />
        : <NumericInput readOnly={readOnly} required={field.required} allowDecimal={field.type === "number"} allowNegative={field.type === "number"} min={field.type === "mileage" ? 0 : undefined} value={value} allowEmpty onEmpty={() => change("")} onValueChange={change} />}
    </FleetField>
  })}</>
}
