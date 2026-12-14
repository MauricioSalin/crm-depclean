"use client"

import type { LucideIcon } from "lucide-react"
import type { CSSProperties } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

type SettingsSection = { id: string; label: string; description: string; icon: LucideIcon }

export function SettingsNavigation({ sections, activeSection, onChange, singleRow = false }: {
  sections: SettingsSection[]
  activeSection: string
  onChange: (section: string) => void
  singleRow?: boolean
}) {
  return (
    <>
      <div role="tablist" aria-label="Configurações" className="flex gap-2 overflow-x-auto pb-2 sm:hidden [@media(max-height:719px)]:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((section) => (
          <button key={section.id} type="button" role="tab" aria-selected={activeSection === section.id}
            className={cn("flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors", activeSection === section.id ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-muted/80")}
            onClick={() => onChange(section.id)}>
            <section.icon className="h-4 w-4" />{section.label}
          </button>
        ))}
      </div>
      <div role="tablist" aria-label="Configurações" style={singleRow ? { "--settings-columns": sections.length } as CSSProperties : undefined} className={cn("hidden gap-4 sm:mb-6 sm:grid [@media(max-height:719px)]:hidden", singleRow ? "grid-cols-[repeat(var(--settings-columns),minmax(160px,1fr))] overflow-x-auto p-0.5 pb-2 lg:grid-cols-[repeat(var(--settings-columns),minmax(0,1fr))]" : "sm:grid-cols-2 lg:grid-cols-5")}>
        {sections.map((section) => (
          <Card key={section.id} role="tab" tabIndex={0} aria-label={section.label} aria-selected={activeSection === section.id}
            className={cn("min-w-0 min-h-[132px] cursor-pointer gap-2 py-4 transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", activeSection === section.id && "ring-2 ring-primary bg-primary/5")}
            onClick={() => onChange(section.id)}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onChange(section.id) } }}>
            <CardHeader className="px-4 pb-1">
              <div className={singleRow ? "flex min-w-0 flex-col items-start gap-2 xl:flex-row xl:items-center xl:gap-3" : "flex items-center gap-3"}>
                <div className={cn("rounded-lg p-2", activeSection === section.id ? "bg-primary/20" : "bg-primary/10")}><section.icon className="h-5 w-5 text-primary" /></div>
                <CardTitle className={singleRow ? "min-w-0 break-words text-sm xl:text-base" : "text-base"}>{section.label}</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="px-4"><p className="text-xs leading-relaxed text-muted-foreground">{section.description}</p></CardContent>
          </Card>
        ))}
      </div>
    </>
  )
}
