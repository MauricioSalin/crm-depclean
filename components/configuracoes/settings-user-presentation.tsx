"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { resolveAvatarUrl } from "@/lib/avatar"
import { getInitials } from "@/lib/utils"

export function SettingsUserName({ name, avatar, mustChangePassword }: { name: string; avatar?: string; mustChangePassword?: boolean }) {
  return <div className="flex items-center gap-3 font-medium"><Avatar className="h-9 w-9 shrink-0 ring-2 ring-primary/10"><AvatarImage src={resolveAvatarUrl(avatar)} alt={name} /><AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{getInitials(name)}</AvatarFallback></Avatar><div className="min-w-0"><div className="flex items-center gap-2"><span className="truncate">{name}</span>{mustChangePassword && <Badge variant="outline">Primeiro acesso</Badge>}</div></div></div>
}

export function SettingsUserStatus({ active }: { active: boolean }) {
  return <Badge className={active ? "bg-green-100 text-green-700 hover:bg-green-100" : "bg-gray-100 text-gray-700 hover:bg-gray-100"}>{active ? "Ativo" : "Inativo"}</Badge>
}
