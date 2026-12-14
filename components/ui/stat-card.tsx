"use client"

import { useState, type ReactNode } from "react"
import { Activity, type LucideIcon } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

export function StatCard({ title, value, icon: Icon = Activity, badge, children, loading = false, hovered, onMouseEnter, onMouseLeave, className }: { title: string; value: ReactNode; icon?: LucideIcon; badge?: ReactNode; children?: ReactNode; loading?: boolean; hovered?: boolean; onMouseEnter?: () => void; onMouseLeave?: () => void; className?: string }) {
  const [localHover, setLocalHover] = useState(false)
  const active = hovered ?? localHover
  return <Card aria-busy={loading} onMouseEnter={() => { setLocalHover(true); onMouseEnter?.() }} onMouseLeave={() => { setLocalHover(false); onMouseLeave?.() }} className={cn("h-full p-4 transition-all duration-500 ease-out", active ? "sm:scale-105 shadow-2xl" : "shadow-lg", className)}>
    <div className="mb-3 flex items-center justify-between"><div className="flex min-w-0 items-center gap-2"><h3 className="truncate text-xs font-medium opacity-90">{title}</h3>{badge}</div><div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 transition-transform duration-300", active && "scale-110")}><Icon className="h-3.5 w-3.5 text-primary" /></div></div>
    {loading ? <><Skeleton className="mb-2 h-7 w-24" /><Skeleton className="h-3 w-14" /></> : <><p className="mb-2 text-2xl font-bold">{value}</p>{children}</>}
  </Card>
}
