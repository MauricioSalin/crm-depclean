"use client"

import type { FormEvent, ReactNode } from "react"
import { FormDialog } from "@/components/ui/form-dialog"
import { FormField } from "@/components/ui/form-field"
import { CheckboxField } from "@/components/ui/checkbox-field"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export type PermissionGroup = { key: string; title: string; description: string; permissions: Array<{ key: string; label: string; description: string; ariaLabel?: string }> }
type Selection = { allSelected: boolean; partialSelected: boolean; selectedCount: number; totalCount: number }

export function PermissionProfileDialog({ open, title, name, description, permissions, groups, saving, editing, readOnly = false, extraFields, onClose, onNameChange, onDescriptionChange, onSubmit, getModuleState, onToggleModule, onTogglePermission }: {
  open: boolean; title: string; name: string; description: string; permissions: string[]; groups: PermissionGroup[]; saving: boolean; editing: boolean; readOnly?: boolean; extraFields?: ReactNode
  onClose: () => void; onNameChange: (value: string) => void; onDescriptionChange: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void
  getModuleState: (key: string) => Selection; onToggleModule: (key: string) => void; onTogglePermission: (key: string) => void
}) {
  return <FormDialog open={open} title={title} onClose={onClose} onSubmit={onSubmit} busy={saving} footer={<><Button type="button" variant="outline" disabled={saving} onClick={onClose}>{readOnly ? "Fechar" : "Cancelar"}</Button>{!readOnly && <Button type="submit" disabled={saving}>{editing ? "Salvar" : "Criar"}</Button>}</>}>
    <div className="space-y-4">
          <FormField label="Nome" id="profile-name"><Input id="profile-name" value={name} onChange={(event) => onNameChange(event.target.value)} disabled={saving || readOnly} required /></FormField>
          <FormField label="Descrição" id="profile-description"><Textarea id="profile-description" value={description} onChange={(event) => onDescriptionChange(event.target.value)} disabled={saving || readOnly} /></FormField>
          {extraFields}
          <div className="space-y-3"><Label>Permissões</Label>
            <Accordion type="multiple" className="rounded-xl border">
              {groups.filter((group) => group.permissions.length > 0).map((group) => {
                const state = getModuleState(group.key)
                return <AccordionItem key={group.key} value={group.key} className="px-4">
                  <div className="flex items-center gap-3 py-4">
                    <Checkbox aria-label={`Selecionar todas as permissões de ${group.title}`} className="cursor-pointer" checked={state.allSelected ? true : state.partialSelected ? "indeterminate" : false} disabled={saving || readOnly} onCheckedChange={() => onToggleModule(group.key)} />
                    <AccordionTrigger headerClassName="min-w-0 flex-1" className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_3rem_1rem] items-center gap-3 py-0 no-underline hover:no-underline [&>svg]:col-start-3 [&>svg]:self-center [&>svg]:justify-self-center [&>svg]:translate-y-0">
                      <div className="min-w-0 space-y-1 text-left"><div className="truncate font-medium">{group.title}</div><div className="truncate text-xs text-muted-foreground">{group.description}</div></div>
                      <Badge variant="secondary" className="w-10 justify-center justify-self-center self-center px-0">{state.selectedCount}/{state.totalCount}</Badge>
                    </AccordionTrigger>
                  </div>
                  <AccordionContent><div className="grid gap-3 sm:grid-cols-2">{group.permissions.map((permission) => <CheckboxField key={permission.key} card label={permission.label} description={permission.description} aria-label={permission.ariaLabel} checked={permissions.includes(permission.key)} disabled={saving || readOnly} onCheckedChange={() => onTogglePermission(permission.key)} />)}</div></AccordionContent>
                </AccordionItem>
              })}
            </Accordion>
          </div>
</div>
  </FormDialog>
}
