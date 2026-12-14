"use client"
import { useId } from "react"
import type { LucideIcon } from "lucide-react"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

export function NotificationChannels({ options, selected, onToggle }: { options: readonly { value: string; label: string; icon: LucideIcon }[]; selected: string[]; onToggle: (value: string) => void }) {
  return <div className="space-y-2"><Label>Canais</Label><div className="flex flex-wrap gap-2">
    {options.map((channel) => <button key={channel.value} type="button" aria-pressed={selected.includes(channel.value)} onClick={() => onToggle(channel.value)} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", selected.includes(channel.value) ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground")}><channel.icon className="h-3.5 w-3.5" />{channel.label}</button>)}
  </div></div>
}
export function NotificationRuleStatus({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  const id = useId()
  return <div className="flex items-center gap-2"><Switch id={id} checked={checked} onCheckedChange={onChange} /><Label htmlFor={id}>Regra ativa</Label></div>
}
