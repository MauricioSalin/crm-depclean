"use client"

import { useState, type FormEvent } from "react"
import { useQuery } from "@tanstack/react-query"
import { Edit, Eye, Trash2, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetCan, fleetLabel, fleetWrite, type FleetData, type FleetRecord } from "@/lib/api/fleet"
import { formatCPF, formatPhone } from "@/lib/masks"
import { useMobileFiltersOpen } from "@/lib/hooks/use-mobile-filters"
import { PermissionProfileDialog, type PermissionGroup } from "@/components/configuracoes/permission-profile-dialog"
import { SettingsRowActions } from "@/components/configuracoes/settings-row-actions"
import { SettingsUserDialog } from "@/components/configuracoes/settings-user-dialog"
import { SettingsUserName, SettingsUserStatus } from "@/components/configuracoes/settings-user-presentation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FilterSearchInput } from "@/components/ui/filter-search-input"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchableSelect } from "@/components/ui/searchable-select"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FleetTable } from "./fleet-ui"
import { FleetSkeleton } from "./fleet-loading"

const resourceActions: Record<string, string[]> = { tracking: ["view"], reports: ["view", "export"], users: ["view", "edit"], alerts: ["view", "edit"], incidents: ["view", "edit"], trips: ["view", "create", "edit"], fuels: ["view", "create", "delete", "create_from_profile"] }
const resources = ["vehicles", "tracking", "trips", "incidents", "checklists", "maintenance_types", "maintenance", "requests", "fuels", "alerts", "reports", "users", "profiles", "terms", "stations"]
const groups: PermissionGroup[] = resources.map((resource) => ({ key: resource, title: fleetLabel[resource], description: `Configure o acesso a ${fleetLabel[resource].toLocaleLowerCase("pt-BR")}`, permissions: (resourceActions[resource] ?? ["view", "create", "edit", "delete"]).map((action) => action === "create_from_profile" ? {
  key: "fuels.create_from_profile", label: "Registrar abastecimento pelo perfil do veículo", ariaLabel: "Registrar abastecimento pelo perfil do veículo", description: "Permite ao administrador registrar abastecimentos pelo veículo, inclusive sem check-in ativo.",
} : resource === "fuels" && action === "create" ? {
  key: "fuels.create", label: "Registrar abastecimento no check-in", ariaLabel: "Registrar abastecimento no check-in", description: "Permite registrar abastecimentos durante o próprio check-in ativo.",
} : ({ key: `${resource}.${action}`, label: `${fleetLabel[action]} ${fleetLabel[resource]}`, ariaLabel: `${fleetLabel[action]} ${fleetLabel[resource]}`, description: `Permite ${fleetLabel[action].toLocaleLowerCase("pt-BR")} ${fleetLabel[resource].toLocaleLowerCase("pt-BR")}.` })) }))

function SettingsSearch({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  const mobileFiltersOpen = useMobileFiltersOpen()
  return <div className={`${mobileFiltersOpen ? "flex" : "hidden"} flex-col gap-3 overflow-visible p-1 sm:flex sm:flex-row sm:items-center`}><FilterSearchInput wrapperClassName="w-full sm:max-w-md" placeholder={placeholder} value={value} onValueChange={onChange} /></div>
}

export function FleetProfiles({ data, onEdit, onView, onDelete }: { data: FleetData; onEdit: (record: FleetRecord) => void; onView: (record: FleetRecord) => void; onDelete: (record: FleetRecord) => void }) {
  const [search, setSearch] = useState("")
  return <div className="space-y-4"><SettingsSearch value={search} onChange={setSearch} placeholder="Buscar perfis..." />
    <FleetTable icon={ShieldCheck} search={search} headers={["Nome", "Descrição", "Permissões", "Ações"]} rows={data.configs.filter((record) => record.kind === "profiles").map((record) => ({ id: record.id, search: `${record.name} ${record.data.description ?? ""}`, cells: [
      <span key="name" className="font-medium">{record.name}</span>, record.data.description || "Sem descrição",
      <div key="permissions" className="flex flex-wrap gap-1"><Badge variant="secondary">{record.data.permissions.length} permissões</Badge>{["fleet-admin", "fleet-driver"].includes(record.id) && <Badge className="bg-primary/10 text-primary hover:bg-primary/10">Padrão</Badge>}</div>,
      <SettingsRowActions key="actions" label="Ações do perfil" items={[
        fleetCan(data, "profiles.edit") && record.id !== data.me.profileId ? { label: "Editar", icon: Edit, onClick: () => onEdit(record) } : { label: "Visualizar", icon: Eye, onClick: () => onView(record) },
        ...(fleetCan(data, "profiles.delete") ? [{ label: "Excluir", icon: Trash2, disabled: ["fleet-admin", "fleet-driver", data.me.profileId].includes(record.id), onClick: () => onDelete(record) }] : []),
      ]} />,
    ] }))} />
  </div>
}

export function FleetProfileForm({ record, readOnly = false, onClose, onSaved }: { record?: FleetRecord; readOnly?: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(record?.name ?? ""), [description, setDescription] = useState(record?.data.description ?? ""), [permissions, setPermissions] = useState<string[]>(record?.data.permissions ?? []), [dashboard, setDashboard] = useState(record?.data.dashboard ?? "driver"), [busy, setBusy] = useState(false)
  const visibleGroups = dashboard === "admin" ? groups : groups.map((group) => ({ ...group, permissions: group.permissions.filter((permission) => permission.key !== "fuels.create_from_profile") }))
  const moduleState = (key: string) => { const keys = visibleGroups.find((group) => group.key === key)!.permissions.map((permission) => permission.key); const selectedCount = keys.filter((permission) => permissions.includes(permission)).length; return { selectedCount, totalCount: keys.length, allSelected: selectedCount === keys.length, partialSelected: selectedCount > 0 && selectedCount < keys.length } }
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (readOnly || busy) return
    if (!name.trim()) { toast.error("Informe o nome do perfil."); return }
    if (!permissions.length) { toast.error("Selecione pelo menos uma permissão."); return }
    setBusy(true)
    try { await fleetWrite(record ? "patch" : "post", `config/profiles${record ? `/${record.id}` : ""}`, { data: { name: name.trim(), description, permissions, dashboard }, ...(record ? { revision: record.revision } : {}) }); await onSaved(); toast.success(record ? "Perfil atualizado." : "Perfil criado."); onClose() }
    catch (error) { toast.error(getApiErrorMessage(error, "Não foi possível salvar o perfil.")) }
    finally { setBusy(false) }
  }
  return <PermissionProfileDialog open title={readOnly ? "Visualizar Permissão" : record ? "Editar Permissão" : "Nova Permissão"} editing={Boolean(record)} readOnly={readOnly} saving={busy} name={name} description={description} permissions={permissions} groups={visibleGroups} onNameChange={setName} onDescriptionChange={setDescription} onClose={onClose} onSubmit={submit}
    extraFields={<div className="space-y-2"><Label>Dashboard</Label><SearchableSelect ariaLabel="Dashboard" value={dashboard} onValueChange={(value) => { setDashboard(value); if (value !== "admin") setPermissions((current) => current.filter((permission) => permission !== "fuels.create_from_profile")) }} includeAll={false} disabled={busy || readOnly} className="w-full" options={[{ value: "driver", label: "Motorista" }, { value: "admin", label: "Administrador" }]} /></div>}
    getModuleState={moduleState} onTogglePermission={(key) => setPermissions((current) => current.includes(key) ? current.filter((permission) => permission !== key) : [...current, key])}
    onToggleModule={(key) => { const keys = visibleGroups.find((group) => group.key === key)!.permissions.map((permission) => permission.key); const selected = moduleState(key).allSelected; setPermissions((current) => selected ? current.filter((permission) => !keys.includes(permission)) : [...new Set([...current, ...keys])]) }} />
}

type FleetUser = { id: string; name: string; email: string; profileId: string; cpf: string; phone: string; role: string; avatar: string; isActive: boolean; mustChangePassword: boolean }
export function FleetUsers({ data, onSaved }: { data: FleetData; onSaved: () => Promise<void> }) {
  const users = useQuery({ queryKey: ["fleet-users"], queryFn: async () => (await api.get<{ data: FleetUser[] }>("/fleet/users")).data.data })
  const [search, setSearch] = useState(""), [editing, setEditing] = useState<FleetUser | null>(null), [profileId, setProfileId] = useState(""), [busy, setBusy] = useState(false)
  const profiles = data.configs.filter((record) => record.kind === "profiles")
  const canEdit = Boolean(editing && editing.id !== data.me.id && fleetCan(data, "users.edit"))
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editing || !canEdit || busy || !profileId) return
    setBusy(true)
    try { await fleetWrite("patch", `users/${editing.id}/profile`, { profileId }); await users.refetch(); await onSaved(); toast.success("Perfil atualizado."); setEditing(null) }
    catch (error) { toast.error(getApiErrorMessage(error, "Não foi possível alterar o perfil.")) }
    finally { setBusy(false) }
  }
  return <div className="space-y-4"><SettingsSearch value={search} onChange={setSearch} placeholder="Buscar usuários..." />
    {users.isLoading ? <FleetSkeleton name="usuários" columns={6} toolbar={false} /> : users.isError && !users.data ? <div role="alert"><p>Não foi possível carregar os usuários.</p><Button variant="outline" onClick={() => void users.refetch()}>Tentar novamente</Button></div> : <FleetTable icon={false} search={search} headers={["Nome", "E-mail", "CPF", "Perfil", "Status", "Ações"]} rows={(users.data ?? []).map((user) => ({ id: user.id, search: `${user.name} ${user.email} ${user.cpf} ${profiles.find((profile) => profile.id === user.profileId)?.name ?? ""}`, cells: [
      <SettingsUserName key="name" name={user.name} avatar={user.avatar} mustChangePassword={user.mustChangePassword} />, user.email || "-", <span key="cpf" className="font-mono text-sm">{user.cpf ? formatCPF(user.cpf) : "-"}</span>, <Badge key="profile" variant="secondary">{profiles.find((profile) => profile.id === user.profileId)?.name ?? "Perfil não encontrado"}</Badge>, <SettingsUserStatus key="status" active={user.isActive} />,
      <SettingsRowActions key="actions" label="Ações do usuário" items={[{ label: fleetCan(data, "users.edit") && user.id !== data.me.id ? "Editar" : "Visualizar", icon: fleetCan(data, "users.edit") && user.id !== data.me.id ? Edit : Eye, onClick: () => { setEditing(user); setProfileId(user.profileId) } }]} />,
    ] }))} />}
    {editing && <SettingsUserDialog open title={canEdit ? "Editar Usuário do Sistema" : "Visualizar Usuário do Sistema"} saving={busy} onClose={() => setEditing(null)} onSubmit={submit} footer={<><div /><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(null)}>{canEdit ? "Cancelar" : "Fechar"}</Button>{canEdit && <Button type="submit" disabled={busy || !profileId}>Salvar</Button>}</div></>}>
      <div className="space-y-2"><Label htmlFor="user-name">Nome *</Label><Input id="user-name" value={editing.name} readOnly /></div>
      <div className="space-y-2"><Label htmlFor="user-email">E-mail</Label><Input id="user-email" value={editing.email} readOnly /></div>
      <div className="space-y-2"><Label htmlFor="user-phone">Telefone</Label><Input id="user-phone" value={formatPhone(editing.phone || "")} readOnly /></div>
      <div className="space-y-2"><Label htmlFor="user-cpf">CPF *</Label><Input id="user-cpf" value={editing.cpf ? formatCPF(editing.cpf) : ""} readOnly /></div>
      <div className="space-y-2"><Label htmlFor="user-role">Cargo</Label><Input id="user-role" value={editing.role} readOnly /></div>
      <div className="space-y-2"><Label>Perfil de permissão</Label><SearchableSelect ariaLabel="Perfil de permissão" value={profileId} onValueChange={setProfileId} options={profiles.map((profile) => ({ value: profile.id, label: profile.name }))} placeholder="Selecione um perfil" searchPlaceholder="Buscar perfil..." emptyMessage="Nenhum perfil encontrado." includeAll={false} className="w-full" disabled={busy || !canEdit} /></div>
      <div className="space-y-2"><Label>Status</Label><Select value={editing.isActive ? "active" : "inactive"} disabled><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="active">Ativo</SelectItem><SelectItem value="inactive">Inativo</SelectItem></SelectContent></Select></div>
      <p className="text-xs text-muted-foreground">Os dados de login são gerenciados no CRM. O perfil acima controla o acesso no Frotas.</p>
    </SettingsUserDialog>}
  </div>
}
