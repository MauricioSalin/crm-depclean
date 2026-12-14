import { api } from "@/lib/api/client"
import type { AuthenticatedUser } from "@/lib/auth/types"
import type { DisposalType } from "@/lib/schedule-disposal"

export type ClientTypeRecord = {
  id: string
  name: string
  description: string
  color: string
  contractSignerRole: "owner" | "assessor" | "syndic"
  createdAt: string
  updatedAt: string
}

export type PermissionProfileRecord = {
  id: string
  name: string
  description: string
  permissions: string[]
  createdAt: string
  updatedAt: string
}

export type UserRecord = {
  fleetAccess?: boolean
  fleetProfileId?: string
  id: string
  name: string
  email: string
  phone: string
  cpf: string
  role: string
  avatar: string
  temporaryPassword?: string | null
  permissionProfileId: string
  permissionProfileName: string
  permissions: string[]
  isActive: boolean
  isSystemUser: boolean
  mustChangePassword: boolean
  employeeId: string
  employeeStatus: "active" | "inactive"
  createdAt: string
  updatedAt: string
}

export type NotificationRuleRecord = {
  id: string
  name: string
  description: string
  type: string
  daysBefore: number
  contractExpirationAlertDays: number[]
  time: string
  channels: string[]
  targetTeamIds: string[]
  targetEmployeeIds: string[]
  hideTimeServiceTypeIds: string[]
  hideTimeForAllServices: boolean
  isActive: boolean
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export type OrganizationSettingsRecord = {
  disposalTypes: DisposalType[]
  id: string
  legalName: string
  cnpj: string
  address: {
    street: string
    number: string
    complement: string
    neighborhood: string
    city: string
    state: string
    zipCode: string
  }
  phone: string
  email: string
  financialSettings: {
    installmentOverdueGraceDays: number
    firstInstallmentOverdueGraceDays: number
  }
  createdAt: string | null
  updatedAt: string | null
}

export async function getSettings() {
  const response = await api.get<{
    success: true
    data: {
      clientTypes: ClientTypeRecord[]
      permissionProfiles: PermissionProfileRecord[]
      users: UserRecord[]
      notificationRules: NotificationRuleRecord[]
      permissions: Array<{ key: string; label: string; description: string }>
      notificationTypes: Array<{ value: string; label: string }>
      notificationChannels: Array<{ value: string; label: string }>
    }
  }>("/settings")
  return response.data
}

export async function listClientTypes(search = "") {
  const response = await api.get<{ success: true; data: { items: ClientTypeRecord[]; total: number; page: number; limit: number; totalPages: number } }>("/settings/client-types", {
    params: { search },
  })
  return response.data
}

export async function createClientType(payload: Pick<ClientTypeRecord, "name" | "description" | "color" | "contractSignerRole">) {
  const response = await api.post<{ success: true; data: ClientTypeRecord }>("/settings/client-types", payload)
  return response.data
}

export async function updateClientType(id: string, payload: Partial<Pick<ClientTypeRecord, "name" | "description" | "color" | "contractSignerRole">>) {
  const response = await api.patch<{ success: true; data: ClientTypeRecord }>(`/settings/client-types/${id}`, payload)
  return response.data
}

export async function deleteClientType(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/settings/client-types/${id}`)
  return response.data
}

export async function listPermissionProfiles(search = "") {
  const response = await api.get<{ success: true; data: { items: PermissionProfileRecord[]; total: number; page: number; limit: number; totalPages: number } }>("/settings/permission-profiles", {
    params: { search },
  })
  return response.data
}

export async function createPermissionProfile(payload: Pick<PermissionProfileRecord, "name" | "description" | "permissions">) {
  const response = await api.post<{ success: true; data: PermissionProfileRecord }>("/settings/permission-profiles", payload)
  return response.data
}

export async function updatePermissionProfile(id: string, payload: Partial<Pick<PermissionProfileRecord, "name" | "description" | "permissions">>) {
  const response = await api.patch<{ success: true; data: PermissionProfileRecord }>(`/settings/permission-profiles/${id}`, payload)
  return response.data
}

export async function deletePermissionProfile(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/settings/permission-profiles/${id}`)
  return response.data
}

export async function listUsers(search = "") {
  const response = await api.get<{ success: true; data: { items: UserRecord[]; total: number; page: number; limit: number; totalPages: number } }>("/settings/users", {
    params: { search },
  })
  return response.data
}

export async function createUser(payload: {
  fleetAccess?: boolean
  name: string
  email?: string
  phone?: string
  cpf: string
  role?: string
  password: string
  permissionProfileId: string
  isActive?: boolean
}) {
  const response = await api.post<{ success: true; data: UserRecord }>("/settings/users", payload)
  return response.data
}

export async function updateUser(id: string, payload: Partial<{
  fleetAccess: boolean
  name: string
  email?: string
  phone?: string
  cpf: string
  role: string
  password: string
  permissionProfileId: string
  isActive: boolean
}>) {
  const response = await api.patch<{ success: true; data: UserRecord }>(`/settings/users/${id}`, payload)
  return response.data
}

export async function deleteUser(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/settings/users/${id}`)
  return response.data
}

export async function resetUserPassword(id: string) {
  const response = await api.post<{ success: true; message: string; data: UserRecord }>(`/settings/users/${id}/reset-password`)
  return response.data
}

export async function sendFirstAccessEmail(id: string) {
  const response = await api.post<{ success: true; message: string; data: UserRecord }>(`/settings/users/${id}/send-first-access-email`)
  return response.data
}

export async function listNotificationRules(search = "") {
  const response = await api.get<{ success: true; data: { items: NotificationRuleRecord[]; total: number; page: number; limit: number; totalPages: number } }>("/settings/notification-rules", {
    params: { search },
  })
  return response.data
}

export async function createNotificationRule(payload: Partial<NotificationRuleRecord> & {
  name: string
  type: string
}) {
  const response = await api.post<{ success: true; data: NotificationRuleRecord }>("/settings/notification-rules", payload)
  return response.data
}

export async function updateNotificationRule(id: string, payload: Partial<NotificationRuleRecord>) {
  const response = await api.patch<{ success: true; data: NotificationRuleRecord }>(`/settings/notification-rules/${id}`, payload)
  return response.data
}

export async function deleteNotificationRule(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/settings/notification-rules/${id}`)
  return response.data
}

export async function getOrganizationSettings() {
  const response = await api.get<{ success: true; data: OrganizationSettingsRecord }>("/settings/organization")
  return response.data
}

export async function updateOrganizationSettings(payload: Partial<Pick<OrganizationSettingsRecord, "legalName" | "cnpj" | "address" | "phone" | "email" | "financialSettings" | "disposalTypes">>) {
  const response = await api.patch<{ success: true; data: OrganizationSettingsRecord }>("/settings/organization", payload)
  return response.data
}
