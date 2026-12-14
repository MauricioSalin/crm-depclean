import Image from "next/image"
import { Truck } from "lucide-react"
import type { FleetVehicle } from "@/lib/api/fleet"
import { vehicleVisualUrl } from "@/lib/fleet-vehicle-visuals"

export function FleetVehicleImage({ vehicle, typeName, className = "size-10" }: { vehicle?: Pick<FleetVehicle, "model">; typeName?: string; className?: string }) {
  const src = vehicleVisualUrl(vehicle, typeName)
  return <span data-vehicle-visual={src ? "3d" : "fallback"} className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
    {src ? <Image src={src} alt="" fill sizes="(max-width: 640px) 160px, 240px" className="object-contain" /> : <Truck aria-hidden="true" className="h-3/5 w-3/5 text-primary" />}
  </span>
}
