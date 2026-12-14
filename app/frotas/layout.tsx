import type { Metadata } from "next"
import { FleetShell } from "@/components/fleet/fleet-shell"
export const metadata: Metadata = {
  title: "Depclean Frotas",
  applicationName: "Depclean Frotas",
  description: "Gestão de veículos, motoristas, manutenção e rastreamento da Depclean.",
  appleWebApp: { capable: true, statusBarStyle: "default" },
}
export default function FleetLayout({ children }: { children: React.ReactNode }) {
  return <FleetShell>{children}</FleetShell>
}
