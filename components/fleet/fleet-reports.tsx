"use client"
import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api/client"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { Download, UserRound, Truck } from "lucide-react"
import { type FleetData, fleetMoney, fleetKm, fleetCan } from "@/lib/api/fleet"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DateRangePicker } from "@/components/ui/date-range-picker"
import { Label } from "@/components/ui/label"
import { parseCivilDate, toCivilDateKey } from "@/lib/date-utils"
import { Button } from "@/components/ui/button"
import { FleetField, FleetSelect, FleetTable } from "./fleet-ui"

import { FleetVehicleImage } from "./fleet-vehicle-image"
import { FleetMetric } from "./fleet-metric"
import { FleetSkeleton } from "./fleet-loading"
export function FleetReports({ data, compact = false }: { data: FleetData; compact?: boolean }) {
  const [vehicleId, setVehicle] = useState(""),
    [driverId, setDriver] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("")
  const selectedPeriod = useMemo(() => from || to ? { from: parseCivilDate(from) ?? undefined, to: parseCivilDate(to) ?? undefined } : undefined, [from, to])
  const facts = useQuery({
    queryKey: ["fleet-report", vehicleId, driverId, from, to],
    queryFn: async () =>
      (
        await api.get<{
          data: {
            records: FleetData["records"]
            trips: Array<Omit<FleetData["trips"][number], "incidents"> & { incidentCount: number }>
            vehicles: Array<{ id: string; plate: string }>
          }
        }>("/fleet/reports", {
          params: {
            vehicleId: vehicleId || undefined,
            driverId: driverId || undefined,
            from: from || undefined,
            to: to || undefined,
          },
        })
      ).data.data,
  })
  const vehicleLabels = facts.data?.vehicles ?? data.vehicles
  const report = useMemo(() => {
    const records = facts.data?.records ?? []
    const trips = facts.data?.trips ?? []
    const km = trips.reduce(
      (s, t) =>
        s +
        (t.endOdometer != null && t.startOdometer != null ? Math.max(0, t.endOdometer - t.startOdometer) : 0),
      0,
    )
    const total = (kind: string, vid?: string) =>
      records
        .filter((r) => r.kind === kind && (!vid || r.vehicleId === vid))
        .reduce((s, r) => s + (r.data.amount ?? 0), 0)
    const byVehicle = vehicleLabels
      .filter((v) => !vehicleId || v.id === vehicleId)
      .map((v) => ({
        name: v.plate,
        Abastecimento: total("fuels", v.id),
        Manutenção: total("maintenance", v.id),
        km: trips
          .filter((t) => t.vehicleId === v.id)
          .reduce(
            (s, t) =>
              s +
              (t.endOdometer != null && t.startOdometer != null
                ? Math.max(0, t.endOdometer - t.startOdometer)
                : 0),
            0,
          ),
        usos: trips.filter((t) => t.vehicleId === v.id).length,
      }))
    const days = new Map<string, { name: string; Abastecimento: number; Manutenção: number }>()
    for (const r of records.filter((r) => ["fuels", "maintenance"].includes(r.kind))) {
      const day =
        r.data.executedAt ??
        new Date(r.createdAt).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" })
      const item = days.get(day) ?? { name: day, Abastecimento: 0, Manutenção: 0 }
      item[r.kind === "fuels" ? "Abastecimento" : "Manutenção"] += r.data.amount ?? 0
      days.set(day, item)
    }
    return {
      records,
      trips,
      km,
      fuel: total("fuels"),
      maintenance: total("maintenance"),
      byVehicle,
      byDay: [...days.values()].sort((a, b) => a.name.localeCompare(b.name)),
      hours: trips.reduce(
        (s, t) =>
          s + (t.endedAt ? (new Date(t.endedAt).getTime() - new Date(t.startedAt).getTime()) / 3600000 : 0),
        0,
      ),
    }
  }, [vehicleLabels, facts.data, vehicleId, driverId, from, to])
  const exportCsv = () => {
    const escape = (v: unknown) =>
      `"${String(v ?? "")
        .replace(/"/g, '""')
        .replace(/^[=+@-]/, "'$&")}"`
    const lines = [
      ["Tipo", "Veículo", "Motorista", "Data", "Valor", "Quilometragem"],
      ...report.records
        .filter((r) => ["fuels", "maintenance"].includes(r.kind))
        .map((r) => [
          r.kind === "fuels" ? "Abastecimento" : "Manutenção",
          vehicleLabels.find((v) => v.id === r.vehicleId)?.plate,
          report.trips.find((t) => t.driverId === r.driverId)?.driverName ?? "",
          r.data.executedAt ?? r.createdAt,
          r.data.amount,
          r.data.odometer,
        ]),
    ]
    const url = URL.createObjectURL(
      new Blob(["\uFEFF", lines.map((row) => row.map(escape).join(";")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
    )
    const a = document.createElement("a")
    a.href = url
    a.download = "relatorio-frotas.csv"
    a.click()
    URL.revokeObjectURL(url)
  }
  const chart = (kind: "bar" | "area") =>
    kind === "bar" ? (
      <BarChart data={report.byVehicle}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip formatter={(v) => fleetMoney(Number(v))} />
        <Legend />
        <Bar dataKey="Abastecimento" fill="var(--primary)" radius={[4, 4, 0, 0]} />
        <Bar dataKey="Manutenção" fill="#94a3b8" radius={[4, 4, 0, 0]} />
      </BarChart>
    ) : (
      <AreaChart data={report.byDay}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
        <YAxis tick={{ fontSize: 11 }} />
        <Tooltip formatter={(v) => fleetMoney(Number(v))} />
        <Legend />
        <Area dataKey="Abastecimento" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.12} />
        <Area dataKey="Manutenção" stroke="#64748b" fill="#64748b" fillOpacity={0.1} />
      </AreaChart>
    )
  if (facts.isLoading)
    return <FleetSkeleton name="relatórios" variant={compact ? "report-summary" : "reports"} />
  if (facts.isError && !facts.data)
    return (
      <div className="rounded-xl border p-6 text-sm text-destructive">
        Não foi possível carregar o relatório. Verifique o período e tente novamente.
        <Button className="mt-3" variant="outline" onClick={() => void facts.refetch()}>Tentar novamente</Button>
      </div>
    )
  return (
    <div className="min-w-0 space-y-5" aria-busy={facts.isFetching}>
      {facts.isError && <div role="status" className="text-sm text-muted-foreground">Não foi possível atualizar os relatórios. Exibindo a última consulta.<Button variant="ghost" onClick={() => void facts.refetch()}>Tentar novamente</Button></div>}
      {!compact && (
        <div data-testid="fleet-report-filters" className="grid min-w-0 items-end gap-3 overflow-visible p-1 sm:grid-cols-2 xl:grid-cols-5">
          <FleetField label="Veículo">
            <FleetSelect
              value={vehicleId}
              onChange={setVehicle}
              placeholder="Todos os veículos"
              options={vehicleLabels.map((v) => ({ value: v.id, label: v.plate }))}
            />
          </FleetField>
          <FleetField label="Motorista">
            <FleetSelect
              value={driverId}
              onChange={setDriver}
              placeholder="Todos os motoristas"
              options={[
                ...new Map(
                  report.trips.map((t) => [t.driverId, { value: t.driverId, label: t.driverName }]),
                ).values(),
              ]}
            />
          </FleetField>
          <div className="min-w-0 space-y-2 sm:col-span-2">
            <Label>Período</Label>
            <DateRangePicker
              value={selectedPeriod}
              onChange={(range) => { setFrom(range?.from ? toCivilDateKey(range.from) : ""); setTo(range?.to ? toCivilDateKey(range.to) : "") }}
            />
          </div>
          {fleetCan(data, "reports.export") && (
            <Button onClick={exportCsv}>
              <Download className="mr-2 h-4 w-4" />
              Exportar CSV
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FleetMetric
          title="Abastecimentos"
          value={fleetMoney(report.fuel)}
          detail="Valor registrado no período"
        />
        <FleetMetric title="Manutenções" value={fleetMoney(report.maintenance)} detail="Custo de execução" />
        <FleetMetric
          title="Distância percorrida"
          value={fleetKm(report.km)}
          detail={`${report.trips.filter((t) => t.status === "completed").length} usos encerrados`}
        />
        <FleetMetric
          title="Custo por quilômetro"
          value={report.km > 0 ? fleetMoney((report.fuel + report.maintenance) / report.km) : "—"}
          detail={`${report.hours.toFixed(1)} horas de uso encerrado`}
        />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {["Custos por veículo", "Evolução dos custos"].map((title, i) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle className="text-base">{title}</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <div className="-mx-1 h-full overflow-x-auto px-1 pb-2">
              {i === 0 || report.byDay.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  {chart(i === 0 ? "bar" : "area")}
                </ResponsiveContainer>
              ) : (
                <div className="grid h-full place-items-center text-sm text-muted-foreground">
                  Os custos aparecerão após os primeiros registros.
                </div>
              )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      {!compact && (
        <>
          <h3 className="text-base font-semibold">Uso e custos por veículo</h3>
          <FleetTable
            icon={Truck}
            headers={["Veículo", "Usos", "Distância", "Abastecimento", "Manutenção", "Total"]}
            rows={report.byVehicle.map((v) => ({
              id: v.name,
              icon: <FleetVehicleImage vehicle={data.vehicles.find((vehicle) => vehicle.plate === v.name)} typeName={data.types.find((type) => type.id === data.vehicles.find((vehicle) => vehicle.plate === v.name)?.typeId)?.name} />,
              cells: [
                v.name,
                v.usos,
                fleetKm(v.km),
                fleetMoney(v.Abastecimento),
                fleetMoney(v.Manutenção),
                fleetMoney(v.Abastecimento + v.Manutenção),
              ],
            }))}
          />
          <h3 className="text-base font-semibold">Por motorista</h3>
          <FleetTable
            icon={UserRound}
            headers={["Motorista", "Usos encerrados", "Distância", "Ocorrências"]}
            rows={[...new Map(report.trips.map((t) => [t.driverId, t.driverName])).entries()].map(
              ([id, name]) => {
                const trips = report.trips.filter((t) => t.driverId === id)
                return {
                  id,
                  cells: [
                    name,
                    trips.filter((t) => t.status === "completed").length,
                    fleetKm(
                      trips.reduce(
                        (s, t) =>
                          s +
                          (t.endOdometer != null && t.startOdometer != null
                            ? Math.max(0, t.endOdometer - t.startOdometer)
                            : 0),
                        0,
                      ),
                    ),
                    trips.reduce((s, t) => s + t.incidentCount, 0),
                  ],
                }
              },
            )}
          />
        </>
      )}
    </div>
  )
}
