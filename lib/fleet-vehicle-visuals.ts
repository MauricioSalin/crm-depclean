import type { FleetVehicle } from "./api/fleet"

export type VehicleVisualKind = "car" | "van" | "pickup" | "truck"

const modelVisuals: Record<string, string> = {
  cargo2431l: "ford-cargo-2431-l.webp",
  fiorinohdwke: "fiat-fiorino-hd-wk-e.webp",
  fiorinoendurance: "fiat-fiorino-endurance.webp",
  mobilike: "fiat-mobi-like.webp",
  onix10mthb: "chevrolet-onix-10mt-hb.webp",
  vm290: "volvo-vm-290.webp",
  "24280crm6x2": "volkswagen-24280-crm-6x2.webp",
  uk2500hdsc: "kia-uk2500-hd-sc.webp",
  k2500hdsc: "kia-uk2500-hd-sc.webp",
  polotrackma: "volkswagen-polo-track-ma.webp",
  vm2906x2r: "volvo-vm-290-6x2-r.webp",
}
const categoryVisuals: Record<VehicleVisualKind, string> = {
  car: "volkswagen-polo-track-ma.webp",
  van: "fiat-fiorino-endurance.webp",
  pickup: "kia-uk2500-hd-sc.webp",
  truck: "volkswagen-24280-crm-6x2.webp",
}
export function vehicleVisualKind(vehicle?: Pick<FleetVehicle, "model">, typeName = ""): VehicleVisualKind | null {
  const model = vehicle?.model.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase() ?? ""
  const type = typeName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  if (/fiorino/.test(model)) return "van"
  if (/\b(?:u?k\s*2500|bongo)\b/.test(model)) return "pickup"
  if (/\b(?:onix|polo|mobi)\b/.test(model)) return "car"
  if (/furgao|\bvan\b/.test(type)) return "van"
  if (/caminhonet|camionet|pickup|picape/.test(type)) return "pickup"
  if (/caminhao|caminhoes|truck|pesad/.test(type)) return "truck"
  if (/carro|automovel|passeio|leve/.test(type)) return "car"
  return null
}

export function vehicleVisualUrl(vehicle?: Pick<FleetVehicle, "model">, typeName = "", view: "3d" | "top" | "profile" = "3d") {
  const kind = vehicleVisualKind(vehicle, typeName)
  const model = (vehicle?.model ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]/g, "").replace(/^(?:ford|fiat|chevrolet|volvo|volkswagen|vw|kia)/, "")
  const file = (Object.hasOwn(modelVisuals, model) ? modelVisuals[model] : undefined) ?? (kind ? categoryVisuals[kind] : undefined)
  if (!file) return undefined
  if (view === "profile") return `/frotas/official-v2/profiles/perfil-depclean-${file}`
  return view === "top"
    ? `/frotas/official-v2/map/${file.replace(/\.webp$/, ".png")}`
    : `/frotas/official-v2/vehicles/${file}`
}
