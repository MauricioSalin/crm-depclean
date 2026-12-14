"use client"

import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react"
import { Label } from "@/components/ui/label"

export function FormField({ label, children, id }: { label: ReactNode; children: ReactNode; id?: string }) {
  const generatedId = useId()
  const child = isValidElement<{ id?: string }>(children) ? children : null
  const fieldId = id ?? child?.props.id ?? generatedId
  return <div className="min-w-0 space-y-2"><Label htmlFor={fieldId}>{label}</Label>{child ? cloneElement(child as ReactElement<{ id?: string }>, { id: fieldId }) : children}</div>
}
