"use client"

import { MoreHorizontal, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export function SettingsRowActions({ label = "Ações", items }: { label?: string; items: Array<{ label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean }> }) {
  if (!items.length) return null
  return <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={label}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">{items.map((item) => <DropdownMenuItem key={item.label} className="cursor-pointer" disabled={item.disabled} onSelect={item.onClick}><item.icon className="mr-2 h-4 w-4" />{item.label}</DropdownMenuItem>)}</DropdownMenuContent>
  </DropdownMenu>
}
