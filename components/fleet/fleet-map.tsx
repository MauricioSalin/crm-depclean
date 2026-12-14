"use client"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { mapMarkerContent, mapPopupContent, type TrackPoint } from "./fleet-map-content"
import { createFloatingMapPopup } from "./fleet-map-popup"
import "leaflet/dist/leaflet.css"
import "./fleet-map.css"

export type { TrackPoint } from "./fleet-map-content"
type Runtime = { draw: (points: TrackPoint[], route: boolean, fit: boolean) => void; focus: (point: TrackPoint) => void; follow: (point: TrackPoint) => void; destroy: () => void }
const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY
let googleLoader: Promise<void> | undefined
function loadGoogle() {
  if (!googleLoader) googleLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key!)}&libraries=marker&loading=async&language=pt-BR&callback=depcleanGoogleMapsReady`
    Object.assign(window, { depcleanGoogleMapsReady: resolve, gm_authFailure: () => window.dispatchEvent(new Event("depclean:maps-auth-error")) })
    script.onerror = () => { script.remove(); googleLoader = undefined; reject(new Error("Não foi possível carregar o Google Maps.")) }
    document.head.appendChild(script)
  })
  return googleLoader
}
function segments(points: TrackPoint[]) {
  const result: TrackPoint[][] = [[]]
  points.forEach((point, index) => {
    const previous = points[index - 1]
    if (point.at && previous?.at && Date.parse(point.at) - Date.parse(previous.at) > 15 * 60000) result.push([])
    result[result.length - 1]!.push(point)
  })
  return result
}

export function FleetMap({ points, route = false, title, compact = false, fill = false, focusPoint, follow = false }: { points: TrackPoint[]; route?: boolean; title: string; compact?: boolean; fill?: boolean; focusPoint?: TrackPoint; follow?: boolean }) {
  const container = useRef<HTMLDivElement>(null)
  const runtime = useRef<Runtime | null>(null)
  const fitted = useRef(false)
  const hadFocus = useRef(false)
  const [ready, setReady] = useState(false), [error, setError] = useState(""), [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let disposed = false
    setError(""); setReady(false); fitted.current = false; hadFocus.current = false
    const authError = () => setError("Google Maps recusou a configuração. Verifique a chave e os domínios permitidos.")
    window.addEventListener("depclean:maps-auth-error", authError)
    const start = async () => {
      if (key) {
        await loadGoogle()
        if (disposed || !container.current) return
        const map = new google.maps.Map(container.current, { center: { lat: -29.9, lng: -51.1 }, zoom: 12, mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID", streetViewControl: false, mapTypeControl: false, gestureHandling: "greedy", scrollwheel: true })
        let paths: google.maps.Polyline[] = [], markers: google.maps.marker.AdvancedMarkerElement[] = []
        let activeId: string | undefined, pinned = false, closeTimer: ReturnType<typeof setTimeout> | undefined
        const entries = new Map<string, { point: TrackPoint; element: HTMLElement }>()
        const info = createFloatingMapPopup(container.current)
        const cancelClose = () => clearTimeout(closeTimer)
        const close = () => { cancelClose(); activeId = undefined; pinned = false; info.close() }
        const scheduleClose = () => { cancelClose(); closeTimer = setTimeout(() => { if (!pinned) close() }, 180) }
        const show = (point: TrackPoint, anchor: HTMLElement, pin = false) => {
          cancelClose()
          if (pinned && !pin) return
          activeId = point.id; pinned = pin
          const content = mapPopupContent(point, close)
          content.addEventListener("mouseenter", cancelClose)
          content.addEventListener("mouseleave", scheduleClose)
          info.open(content, anchor)
        }
        map.addListener("click", close)
        map.addListener("bounds_changed", info.update)
        map.addListener("idle", info.update)
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close() }
        const host = container.current
        host.addEventListener("keydown", escape)
        runtime.current = {
          draw: (data, isRoute, fit) => {
            paths.forEach((path) => path.setMap(null)); markers.forEach((marker) => { marker.map = null })
            paths = []; markers = []; entries.clear()
            if (isRoute) paths = segments(data).filter((segment) => segment.length > 1).map((segment) => new google.maps.Polyline({ map, path: segment.map((point) => ({ lat: point.latitude, lng: point.longitude })), strokeColor: "#88bb00", strokeWeight: 5 }))
            const endpoints = isRoute && data.length > 1 ? [data[0]!, data[data.length - 1]!] : data
            markers = endpoints.map((point, index) => {
              const label = isRoute ? point.markerLabel ?? (index === 0 ? "Saída" : "Retorno") : point.title ?? "Veículo"
              const element = mapMarkerContent(isRoute ? { ...point, markerLabel: label } : point, label)
              const marker = new google.maps.marker.AdvancedMarkerElement({ map, position: { lat: point.latitude, lng: point.longitude }, title: label, gmpClickable: Boolean(point.details) })
              marker.append(element)
              if (point.id) entries.set(point.id, { point, element })
              if (point.details) {
                marker.addEventListener("gmp-click", () => show(point, element, true))
                element.addEventListener("mouseenter", () => show(point, element))
                element.addEventListener("mouseleave", scheduleClose)
              }
              return marker
            })
            if (fit && data.length) { const bounds = new google.maps.LatLngBounds(); data.forEach((point) => bounds.extend({ lat: point.latitude, lng: point.longitude })); map.fitBounds(bounds, 45); if (data.length === 1) google.maps.event.addListenerOnce(map, "idle", () => map.setZoom(15)) }
            if (fit) close()
            const active = activeId ? entries.get(activeId) : undefined
            if (active) show(active.point, active.element, pinned)
            else close()
          },
          focus: (point) => { const entry = point.id ? entries.get(point.id) : undefined; if (entry) { map.panTo({ lat: entry.point.latitude, lng: entry.point.longitude }); map.setZoom(15); show(entry.point, entry.element, true) } },
          follow: (point) => map.panTo({ lat: point.latitude, lng: point.longitude }),
          destroy: () => { close(); info.destroy(); host.removeEventListener("keydown", escape); paths.forEach((path) => path.setMap(null)); markers.forEach((marker) => { marker.map = null }); google.maps.event.clearInstanceListeners(map) },
        }
      } else {
        const L = await import("leaflet")
        if (disposed || !container.current) return
        const map = L.map(container.current, { scrollWheelZoom: true }).setView([-29.9, -51.1], 12)
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19 }).addTo(map)
        const layers = L.layerGroup().addTo(map)
        const observer = new ResizeObserver(() => map.invalidateSize()); observer.observe(container.current)
        let activeId: string | undefined, pinned = false, closeTimer: ReturnType<typeof setTimeout> | undefined
        const entries = new Map<string, { point: TrackPoint; marker: import("leaflet").Marker }>()
        const popup = createFloatingMapPopup(container.current)
        const cancelClose = () => clearTimeout(closeTimer)
        const close = () => { cancelClose(); activeId = undefined; pinned = false; popup.close() }
        const scheduleClose = () => { cancelClose(); closeTimer = setTimeout(() => { if (!pinned) close() }, 180) }
        const show = (point: TrackPoint, pin = false) => {
          cancelClose()
          if (pinned && !pin) return
          activeId = point.id; pinned = pin
          const content = mapPopupContent(point, close)
          content.addEventListener("mouseenter", cancelClose)
          content.addEventListener("mouseleave", scheduleClose)
          const anchor = point.id ? entries.get(point.id)?.marker.getElement() : undefined
          if (anchor) popup.open(content, anchor)
        }
        map.on("click", close)
        map.on("move zoom", popup.update)
        const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close() }
        const host = container.current
        host.addEventListener("keydown", escape)
        runtime.current = {
          draw: (data, isRoute, fit) => {
            layers.clearLayers(); entries.clear()
            if (isRoute) segments(data).filter((segment) => segment.length > 1).forEach((segment) => L.polyline(segment.map((point) => [point.latitude, point.longitude]), { color: "#88bb00", weight: 5 }).addTo(layers))
            const endpoints = isRoute && data.length > 1 ? [data[0]!, data[data.length - 1]!] : data
            endpoints.forEach((point, index) => {
              const label = isRoute ? point.markerLabel ?? (index === 0 ? "Saída" : "Retorno") : point.title ?? "Veículo"
              if (!point.details && !point.iconUrl) { L.circleMarker([point.latitude, point.longitude], { radius: 7, color: index === 0 ? "#456600" : "#2563eb", fillOpacity: 1 }).bindTooltip(label).addTo(layers); return }
              const element = mapMarkerContent(isRoute ? { ...point, markerLabel: label } : point, label)
              const marker = L.marker([point.latitude, point.longitude], { title: label, icon: L.divIcon({ html: element, className: "", iconSize: point.iconUrl ? [44, 44] : [90, 32], iconAnchor: point.iconUrl ? [22, 22] : [45, 16] }) }).addTo(layers)
              if (point.id) entries.set(point.id, { point, marker })
              marker.on("click", () => show(point, true))
              element.addEventListener("mouseenter", () => show(point))
              element.addEventListener("mouseleave", scheduleClose)
            })
            if (fit && data.length) map.fitBounds(L.latLngBounds(data.map((point) => [point.latitude, point.longitude])), { padding: [30, 30], maxZoom: 15 })
            if (fit) close()
            const active = activeId ? entries.get(activeId) : undefined
            if (active) show(active.point, pinned)
            else close()
          },
          focus: (point) => { const entry = point.id ? entries.get(point.id) : undefined; if (entry) { map.setView([entry.point.latitude, entry.point.longitude], 15); show(entry.point, true) } },
          follow: (point) => { map.panTo([point.latitude, point.longitude]) },
          destroy: () => { close(); popup.destroy(); host.removeEventListener("keydown", escape); observer.disconnect(); map.remove() },
        }
      }
      if (!disposed) setReady(true)
    }
    void start().catch(() => { if (!disposed) setError("Não foi possível carregar o mapa.") })
    return () => { disposed = true; window.removeEventListener("depclean:maps-auth-error", authError); runtime.current?.destroy(); runtime.current = null }
  }, [attempt])
  useEffect(() => { if (ready) { runtime.current?.draw(points, route, !fitted.current || hadFocus.current && !focusPoint || route && follow); if (points.length) fitted.current = true; hadFocus.current = Boolean(focusPoint) } }, [points, ready, route, focusPoint, follow])
  useEffect(() => { if (ready && focusPoint) runtime.current?.focus(focusPoint) }, [focusPoint, ready])
  const followedPoint = follow && !route && points.length === 1 ? points[0] : undefined
  const followLatitude = followedPoint?.latitude, followLongitude = followedPoint?.longitude
  useEffect(() => {
    if (ready && followLatitude != null && followLongitude != null) runtime.current?.follow({ latitude: followLatitude, longitude: followLongitude })
  }, [ready, followLatitude, followLongitude])
  return <div className={`relative isolate z-0 overflow-hidden rounded-xl border [&_.gm-style-iw-c]:!bg-background [&_.leaflet-popup-content-wrapper]:!bg-background [&_.leaflet-popup-tip]:!bg-background ${fill ? "h-full min-h-80" : ""}`} data-map-provider={key ? "google" : "openstreetmap"}>
    <div ref={container} role="region" aria-label={title} className={fill ? "absolute inset-0" : compact ? "h-52 w-full" : "h-80 w-full"} />
    {!ready && !error && <div role="status" aria-busy="true" aria-label="Carregando mapa" className="absolute inset-0"><Skeleton className="h-full w-full" /><span className="sr-only">Aguarde o carregamento do mapa.</span></div>}
    {error && <div role="alert" className="absolute inset-0 grid place-content-center gap-3 bg-background p-4 text-center text-sm"><p>{error}</p><Button variant="outline" onClick={() => setAttempt((value) => value + 1)}>Tentar novamente</Button></div>}
  </div>
}
