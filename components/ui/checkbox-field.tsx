"use client"

import type { ComponentProps, ReactNode } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"

export function CheckboxField({ label, description, card = false, ...props }: ComponentProps<typeof Checkbox> & { label: ReactNode; description?: ReactNode; card?: boolean }) {
  return <Label className={cn("flex cursor-pointer items-start gap-3 text-sm leading-normal", card && "rounded-lg border bg-card p-3")}><Checkbox {...props} className={cn("mt-0.5", props.className)} /><span className="min-w-0"><span className="block font-medium">{label}</span>{description && <span className="block text-xs text-muted-foreground">{description}</span>}</span></Label>
}
