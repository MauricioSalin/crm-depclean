export type TrackPoint = {
  id?: string
  latitude: number
  longitude: number
  at?: string
  title?: string
  subtitle?: string
  details?: Array<{ label: string; value: string }>
  href?: string
  iconUrl?: string
  markerLabel?: string
  heading?: number | null
}

export function mapMarkerContent(point: TrackPoint, label: string) {
  const element = document.createElement("div")
  element.dataset.fleetMarker = point.id ?? ""
  if (point.iconUrl) {
    // Google Maps hosts markers in a shadow root, outside the app's Tailwind styles.
    Object.assign(element.style, { width: "44px", height: "44px", cursor: "pointer" })
    const icon = document.createElement("img")
    icon.src = point.iconUrl
    icon.alt = ""
    icon.width = 44
    icon.height = 44
    Object.assign(icon.style, {
      display: "block", width: "44px", height: "44px", maxWidth: "none", maxHeight: "none",
      objectFit: "contain", filter: "none",
      transformOrigin: "center",
      transform: typeof point.heading === "number" && Number.isFinite(point.heading) ? `rotate(${((point.heading % 360) + 360) % 360}deg)` : "none",
    })
    element.append(icon)
    if (point.markerLabel) {
      const caption = document.createElement("span")
      caption.textContent = point.markerLabel
      Object.assign(caption.style, { position: "absolute", top: "46px", left: "50%", transform: "translateX(-50%)", borderRadius: "999px", background: "#fff", color: "#334155", padding: "3px 8px", fontSize: "11px", fontWeight: "500", whiteSpace: "nowrap", boxShadow: "0 1px 4px rgb(0 0 0 / 0.18)" })
      element.style.position = "relative"
      element.append(caption)
    }
  } else {
    element.textContent = label
    element.className = "cursor-pointer whitespace-nowrap rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow"
  }
  return element
}

export function mapPopupContent(point: TrackPoint, close: () => void) {
  const content = document.createElement("section")
  content.setAttribute("aria-label", `Informações de ${point.title ?? "veículo"}`)
  content.className = "m-0 w-full min-w-0 bg-background font-sans text-sm text-foreground"
  const header = document.createElement("div")
  header.className = "mb-3 flex items-start justify-between gap-3"
  const heading = document.createElement("div")
  heading.className = "min-w-0"
  const title = document.createElement("h3")
  title.className = "break-words text-base font-semibold"
  if (point.href) {
    const link = document.createElement("a")
    link.href = point.href
    link.textContent = point.title ?? "Veículo"
    link.className = "text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
    title.append(link)
  } else title.textContent = point.title ?? "Veículo"
  heading.append(title)
  if (point.subtitle) {
    const subtitle = document.createElement("p")
    subtitle.textContent = point.subtitle
    subtitle.className = "mt-0.5 break-words text-xs text-muted-foreground"
    heading.append(subtitle)
  }
  const closeButton = document.createElement("button")
  closeButton.type = "button"
  closeButton.setAttribute("aria-label", "Fechar informações do veículo")
  closeButton.className = "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-lg text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
  closeButton.textContent = "×"
  closeButton.addEventListener("click", close)
  header.append(heading, closeButton)
  const details = document.createElement("dl")
  details.className = "space-y-2"
  for (const item of point.details ?? []) {
    const row = document.createElement("div")
    row.className = "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-4 text-xs"
    const label = document.createElement("dt")
    label.textContent = item.label
    label.className = "m-0 text-muted-foreground"
    const value = document.createElement("dd")
    value.textContent = item.value
    value.className = "m-0 min-w-0 break-words text-right font-medium"
    row.append(label, value)
    details.append(row)
  }
  content.append(header, details)
  return content
}
