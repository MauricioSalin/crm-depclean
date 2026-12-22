"use client"
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { getVehicles } from "@/lib/api/vehicles"
import { getDisposalCatalog } from "@/lib/api/schedules"

import { Button } from "@/components/ui/button"
import { Plus, X } from "lucide-react"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { MultiSelect } from "@/components/ui/multi-select"
import { NumericInput } from "@/components/ui/numeric-input"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Textarea } from "@/components/ui/textarea"
import { TimeInput } from "@/components/ui/time-input"
import type { ScheduleCompletionEmployee } from "@/lib/api/schedules"
import { parseCivilDate, toCivilDateKey } from "@/lib/date-utils"
import {
  formatScheduleDisposalCurrency,
  scheduleDisposalTotal,
  type ScheduleDisposalType,
  type ScheduleDisposalRecord,
} from "@/lib/schedule-disposal"

type AttendanceCompletionFieldsProps = {
  disposalSnapshot?: ScheduleDisposalRecord | null
  idPrefix: string
  startDate: string
  startTime: string
  endDate: string
  endTime: string
  canEditStart: boolean
  driverEmployeeId: string
  helperEmployeeIds: string[]
  serviceReport: string
  vehiclePlate: string
  disposalMtrNumber: string
  disposalType: ScheduleDisposalType | ""
  disposalStationId: string
  disposalQuantityM3: number | null
  employees: ScheduleCompletionEmployee[]
  disabled?: boolean
  onStartDateChange: (value: string) => void
  onStartTimeChange: (value: string) => void
  onEndDateChange: (value: string) => void
  onEndTimeChange: (value: string) => void
  onDriverEmployeeIdChange: (value: string) => void
  onHelperEmployeeIdsChange: (value: string[]) => void
  onServiceReportChange: (value: string) => void
  onVehiclePlateChange: (value: string) => void
  onDisposalMtrNumberChange: (value: string) => void
  onDisposalTypeChange: (value: ScheduleDisposalType | "") => void
  onDisposalStationIdChange: (value: string) => void
  onDisposalQuantityM3Change: (value: number | null) => void
}

export function AttendanceCompletionFields({
  disposalSnapshot,
  idPrefix,
  startDate,
  startTime,
  endDate,
  endTime,
  canEditStart,
  driverEmployeeId,
  helperEmployeeIds,
  serviceReport,
  vehiclePlate,
  disposalMtrNumber,
  disposalType,
  disposalStationId,
  disposalQuantityM3,
  employees,
  disabled = false,
  onStartDateChange,
  onStartTimeChange,
  onEndDateChange,
  onEndTimeChange,
  onDriverEmployeeIdChange,
  onHelperEmployeeIdsChange,
  onServiceReportChange,
  onVehiclePlateChange,
  onDisposalMtrNumberChange,
  onDisposalTypeChange,
  onDisposalStationIdChange,
  onDisposalQuantityM3Change,
}: AttendanceCompletionFieldsProps) {
  const fleet = useQuery({ queryKey: ["vehicles"], queryFn: getVehicles })
  const disposals = useQuery({ queryKey: ["disposal-catalog"], queryFn: getDisposalCatalog })
  const [selectedVehicleTypes, setSelectedVehicleTypes] = useState<Record<number, string>>({})
  const catalog = fleet.data?.data
  const plates = vehiclePlate.split(/[\n,;]/).map((plate) => plate.replace(/[^a-z0-9]/gi, "").toUpperCase())
  const driverOptions = [
    { value: "none", label: "Sem motorista" },
    ...employees.map((employee) => ({
      value: employee.id,
      label: employee.name,
    })),
  ]
  const helperOptions = employees
    .filter((employee) => employee.id !== driverEmployeeId)
    .map((employee) => ({
      id: employee.id,
      name: employee.name,
    }))
  const disposalTypes = (disposals.data?.data.types ?? []).map((type) => ({ ...type, items: [...type.items] }))
  if (disposalSnapshot) {
    let storedType = disposalTypes.find((type) => type.id === disposalSnapshot.type)
    if (!storedType) {
      storedType = { id: disposalSnapshot.type, name: disposalSnapshot.typeName ?? disposalSnapshot.type, items: [] }
      disposalTypes.push(storedType)
    }
    if (!storedType.items.some((item) => item.id === disposalSnapshot.stationId)) storedType.items.push({ id: disposalSnapshot.stationId, name: disposalSnapshot.stationName, unitPrice: disposalSnapshot.unitPrice })
  }
  const keepsRecordedDisposal = disposalSnapshot?.type === disposalType && disposalSnapshot.stationId === disposalStationId && disposalSnapshot.quantityM3 === disposalQuantityM3
  const disposalStations = (disposalTypes.find((type) => type.id === disposalType)?.items ?? []).map((item) => keepsRecordedDisposal && item.id === disposalSnapshot.stationId ? { ...item, unitPrice: disposalSnapshot.unitPrice } : item)
  const disposalTotal = keepsRecordedDisposal ? disposalSnapshot.totalValue : scheduleDisposalTotal(disposalType, disposalStationId, disposalQuantityM3, disposalTypes)

  return (
    <fieldset className="min-w-0 space-y-5" disabled={disabled}>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Data de início *</Label>
          <DatePicker
            value={parseCivilDate(startDate)}
            onChange={(date) => onStartDateChange(date ? toCivilDateKey(date) : "")}
            placeholder="Selecionar data"
            disabled={disabled}
            readOnly={!canEditStart}
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${idPrefix}-start-time`}>Horário de início *</Label>
          <TimeInput
            id={`${idPrefix}-start-time`}
            value={startTime}
            readOnly={!canEditStart}
            aria-readonly={!canEditStart}
            className="read-only:bg-muted/40 read-only:text-muted-foreground"
            onChange={(event) => onStartTimeChange(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label>Data de fim *</Label>
          <DatePicker
            value={parseCivilDate(endDate)}
            onChange={(date) => onEndDateChange(date ? toCivilDateKey(date) : "")}
            placeholder="Selecionar data"
          />
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor={`${idPrefix}-end-time`}>Horário de fim *</Label>
          <TimeInput
            id={`${idPrefix}-end-time`}
            value={endTime}
            onChange={(event) => onEndTimeChange(event.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-driver`}>Motorista</Label>
        <SearchableSelect
          id={`${idPrefix}-driver`}
          value={driverEmployeeId}
          onValueChange={(value) => {
            const nextDriverEmployeeId = value === "none" ? "" : value
            onDriverEmployeeIdChange(nextDriverEmployeeId)
            if (nextDriverEmployeeId && helperEmployeeIds.includes(nextDriverEmployeeId)) {
              onHelperEmployeeIdsChange(helperEmployeeIds.filter((employeeId) => employeeId !== nextDriverEmployeeId))
            }
          }}
          options={driverOptions}
          includeAll={false}
          placeholder="Selecione o motorista"
          searchPlaceholder="Buscar funcionário..."
          emptyMessage="Nenhum funcionário encontrado."
          className="w-full"
          disabled={disabled}
        />
      </div>

      <div className="space-y-2">
        <Label>Ajudantes</Label>
        <MultiSelect
          options={helperOptions}
          selected={helperEmployeeIds.filter((employeeId) => employeeId !== driverEmployeeId)}
          onChange={onHelperEmployeeIdsChange}
          placeholder="Selecionar ajudantes"
          searchPlaceholder="Buscar funcionário..."
          emptyMessage="Nenhum funcionário encontrado."
          ariaLabel="Selecionar ajudantes"
          selectedBadgeVariant="secondary"
          selectedBadgeClassName="text-secondary-foreground"
        />
      </div>

      <div className="space-y-3">
        {plates.map((plate, index) => {
          const vehicleTypeId = selectedVehicleTypes[index] ?? catalog?.vehicles.find((vehicle) => vehicle.plate === plate)?.typeId ?? ""
          const updatePlate = (value: string) => onVehiclePlateChange(plates.map((current, position) => position === index ? value : current).join("\n"))
          return <div key={index} className="flex items-end gap-2">
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-3">
              <div className="min-w-0 space-y-2">
                <Label htmlFor={index === 0 ? idPrefix + "-vehicle-type" : idPrefix + "-vehicle-type-" + index}>Tipo de veículo{plates.length > 1 ? " " + (index + 1) : ""}</Label>
                <SearchableSelect id={index === 0 ? idPrefix + "-vehicle-type" : idPrefix + "-vehicle-type-" + index} value={vehicleTypeId || "none"}
                  options={[{ value: "none", label: "Sem veículo" }, ...(catalog?.types ?? []).map((type) => ({ value: type.id, label: type.name }))]}
                  onValueChange={(value) => { setSelectedVehicleTypes((current) => ({ ...current, [index]: value === "none" ? "" : value })); updatePlate("") }}
                  includeAll={false} placeholder="Selecione o tipo" className="w-full" disabled={disabled || fleet.isLoading} />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor={index === 0 ? idPrefix + "-vehicle-plate" : idPrefix + "-vehicle-plate-" + index}>Placa{plates.length > 1 ? " " + (index + 1) : " do veículo"}</Label>
                <SearchableSelect id={index === 0 ? idPrefix + "-vehicle-plate" : idPrefix + "-vehicle-plate-" + index} value={plate}
                  options={(catalog?.vehicles ?? []).filter((vehicle) => vehicle.typeId === vehicleTypeId && (!plates.includes(vehicle.plate) || vehicle.plate === plate)).map((vehicle) => ({ value: vehicle.plate, label: vehicle.plate }))}
                  onValueChange={updatePlate} includeAll={false} placeholder="Selecione a placa" searchPlaceholder="Buscar placa..." className="w-full" disabled={disabled || !vehicleTypeId || fleet.isLoading} />
              </div>
            </div>
            {index === 0 ? <Button type="button" variant="outline" size="icon" aria-label="Adicionar veículo" disabled={disabled}
              onClick={() => onVehiclePlateChange(plates.join("\n") + "\n")}><Plus className="h-4 w-4" /></Button>
              : <Button type="button" variant="ghost" size="icon" aria-label={"Remover veículo " + (index + 1)} disabled={disabled}
                onClick={() => { setSelectedVehicleTypes({}); onVehiclePlateChange(plates.filter((_, position) => position !== index).join("\n")) }}><X className="h-4 w-4" /></Button>}
          </div>
        })}
        {fleet.isError ? <p className="text-sm text-destructive">Não foi possível carregar os veículos cadastrados.</p> : null}
      </div>

      <div className="space-y-2">
        <fieldset className="space-y-2" disabled={disabled || disposals.isLoading || disposals.isError}>
          <legend className="text-sm font-medium">Descarte</legend>
          <div className="flex flex-wrap gap-2">
            {[{ id: "", name: "Sem descarte" }, ...disposalTypes].map((type) => (
              <label key={type.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm">
                <input
                  type="radio"
                  name={`${idPrefix}-disposal-type`}
                  checked={disposalType === type.id}
                  onChange={() => {
                    onDisposalTypeChange(type.id)
                    onDisposalStationIdChange("")
                    onDisposalQuantityM3Change(null)
                    if (!type.id) onDisposalMtrNumberChange("")
                  }}
                />
                {type.name}
              </label>
            ))}
          </div>
        </fieldset>
        {disposals.isError ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar os descartes. <button type="button" className="underline" onClick={() => void disposals.refetch()}>Tentar novamente</button></p> : null}
      </div>

      <div className="space-y-2">
        {disposalMtrNumber.split("\n").map((number, index, numbers) => (
          <div key={index} className="space-y-2">
            <Label htmlFor={`${idPrefix}-disposal-mtr-number-${index}`}>{numbers.length > 1 ? `MTR ${index + 1}` : "MTR"}{disposalType ? " *" : ""}</Label>
            <div className="flex items-center gap-2">
              <Input id={`${idPrefix}-disposal-mtr-number-${index}`} type="tel" inputMode="numeric" pattern="[0-9]*"
                value={number} required={Boolean(disposalType) && index === 0} aria-required={Boolean(disposalType) && index === 0} maxLength={30} placeholder="001234567890" disabled={disabled}
                onChange={(event) => onDisposalMtrNumberChange(numbers.map((value, position) => position === index ? event.target.value.replace(/\D/g, "") : value).join("\n"))} />
              {index === 0 ? (
                <Button type="button" variant="outline" size="icon" aria-label="Adicionar MTR" disabled={disabled}
                  onClick={() => onDisposalMtrNumberChange(`${disposalMtrNumber}\n`)}><Plus className="h-4 w-4" /></Button>
              ) : (
                <Button type="button" variant="ghost" size="icon" aria-label={`Remover MTR ${index + 1}`} disabled={disabled}
                  onClick={() => onDisposalMtrNumberChange(numbers.filter((_, position) => position !== index).join("\n"))}><X className="h-4 w-4" /></Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {disposalType ? (
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-disposal-station`}>Estação *</Label>
            <SearchableSelect
              id={`${idPrefix}-disposal-station`}
              value={disposalStationId}
              onValueChange={onDisposalStationIdChange}
              options={disposalStations.map((station) => ({
                value: station.id,
                label: `${station.name} (${formatScheduleDisposalCurrency(station.unitPrice)})`,
              }))}
              includeAll={false}
              placeholder="Selecione a estação"
              searchPlaceholder="Buscar estação..."
              emptyMessage="Nenhuma estação encontrada."
              className="w-full"
              disabled={disabled}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`${idPrefix}-disposal-quantity`}>Quantidade (M³) *</Label>
            <NumericInput
              id={`${idPrefix}-disposal-quantity`}
              value={disposalQuantityM3 === null ? null : String(disposalQuantityM3).replace(".", ",")}
              min={0.001}
              allowDecimal
              allowEmpty
              placeholder="2,5"
              onEmpty={() => onDisposalQuantityM3Change(null)}
              onValueChange={onDisposalQuantityM3Change}
            />
          </div>
          <div className="rounded-2xl bg-primary/[0.05] p-4 text-sm">
            <span className="text-muted-foreground">Valor: </span>
            <span className="font-semibold text-foreground">{formatScheduleDisposalCurrency(disposalTotal)}</span>
          </div>
        </div>
      ) : null}

      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-observations`}>Observações</Label>
        <Textarea
          id={`${idPrefix}-observations`}
          value={serviceReport}
          maxLength={4000}
          rows={4}
          placeholder="Registre ocorrências, condições do local ou informações relevantes do atendimento."
          onChange={(event) => onServiceReportChange(event.target.value)}
        />
        <p className="text-right text-xs text-muted-foreground">{serviceReport.length}/4000</p>
      </div>
    </fieldset>
  )
}
