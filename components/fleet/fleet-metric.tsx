"use client"
import { StatCard } from "@/components/ui/stat-card"
import { Truck, Wrench, Fuel, Gauge, MapPin, ClipboardCheck, DollarSign } from "lucide-react"
export function FleetMetric({
  title,
  value,
  detail,
  loading = false,
}: {
  title: string
  value: string | number
  detail?: string
  loading?: boolean
}) {
  const icon = title.includes("Solicita") ? ClipboardCheck : title.includes("Sinais") ? MapPin : title.includes("Abastec") ? Fuel : title.includes("Manuten") ? Wrench : title.includes("Distância") ? Gauge : title.includes("Custo") ? DollarSign : Truck
  return <StatCard title={title} value={value} icon={icon} loading={loading}>{detail && <p className="text-xs opacity-80">{detail}</p>}</StatCard>
}
