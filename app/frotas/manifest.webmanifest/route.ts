import fleetManifest from "@/lib/fleet-manifest"
export function GET() {
  return Response.json(fleetManifest(), { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" } })
}
