"use client"

import type { FormEvent, ReactNode } from "react"
import { FormDialog } from "@/components/ui/form-dialog"

export function SettingsUserDialog({ open, onClose, title, onSubmit, children, footer, saving = false }: { open: boolean; onClose: () => void; title: string; onSubmit: (event: FormEvent<HTMLFormElement>) => void; children: ReactNode; footer: ReactNode; saving?: boolean }) {
  return <FormDialog open={open} onClose={onClose} title={title} onSubmit={onSubmit} busy={saving} footer={footer} footerClassName="sm:items-center sm:justify-between"><div className="space-y-4">{children}</div></FormDialog>
}
