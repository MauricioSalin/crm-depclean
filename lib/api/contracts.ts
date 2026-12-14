import { api } from "@/lib/api/client"
import type { ScheduleRecord } from "@/lib/api/schedules"
import type { ServiceRecurrenceRuleRecord } from "@/lib/api/services"

export type ContractServicePayload = {
  id?: string
  serviceTypeId: string
  value?: number
  teamIds?: string[]
  additionalEmployeeIds?: string[]
  unitIds: string[]
  clauses?: string[]
  informativeTemplateId?: string
  certificateTemplateId?: string
  autoSendInformative?: boolean
  generateCertificateRequest?: boolean
  recurrence?: string
  duration?: number
  durationType?: "minutes" | "hours" | "shift" | "days"
  isActive?: boolean
  isRecurrenceService?: boolean
}

export type ContractPayload = {
  emergencyLimit?: number
  emergencyUnlimited?: boolean
  clientId: string
  templateId: string
  automationCreateSchedules?: boolean
  automationCreateInformatives?: boolean
  automationInformativeTemplateId?: string
  automationCreateCertificates?: boolean
  automationCertificateTemplateId?: string
  contractNumber?: string
  unitIds?: string[]
  totalValue?: number
  downPaymentValue?: number
  downPayments?: Array<{
    value: number
    dueDate?: string
  }>
  duration: number
  startDate: string
  firstDueDate?: string
  endDate?: string
  firstVisitDate?: string
  firstVisitTime?: string
  paymentDay: number
  installmentsCount: number
  recurrence?: string
  recurrenceRules?: ServiceRecurrenceRuleRecord[]
  recurrenceServiceTypeId?: string
  services: ContractServicePayload[]
  status?: string
  renderedHtml?: string
  signatureUrl?: string
  notes?: string
  renewedFromContractId?: string
}

export type ContractInstallmentRecord = {
  id: string
  number: number
  value: number
  dueDate: string
  awaitingSignature?: boolean
  paidDate?: string
  paidValue?: number
  status: "pending" | "paid" | "late" | "overdue" | "cancelled"
  overdueMarkedAt?: string
  lastOverdueReminderAt?: string
  paymentMethod?: string
  notes?: string
  createdAt: string
}

export type ContractDownPaymentRecord = {
  id: string
  number: number
  value: number
  dueDate: string
}

export type ContractRecord = {
  documentTemplateId?: string
  emergencyLimit?: number
  emergencyUnlimited?: boolean
  id: string
  downPaymentDueDateMode?: "signature_plus_7"
  contractNumber: string
  financialCode?: string
  clientId: string
  clientCompanyName?: string | null
  templateId: string
  templateName?: string | null
  internalStatus: "filling" | "ready"
  formDraft: Record<string, unknown>
  automationCreateSchedules?: boolean
  automationCreateInformatives?: boolean
  automationInformativeTemplateId?: string
  automationCreateCertificates?: boolean
  automationCertificateTemplateId?: string
  automationSchedulePlanCount?: number
  automationSchedulePlanSavedAt?: string
  automationSchedulePlanPublishedAt?: string
  isAwaitingSchedules: boolean
  isClientDelinquent: boolean
  unitIds: string[]
  totalValue: number
  downPaymentValue: number
  downPayments: ContractDownPaymentRecord[]
  duration: number
  creationDate: string
  firstDueDate?: string
  startDate?: string
  endDate?: string
  firstVisitDate: string
  firstVisitTime: string
  paymentDay: number
  installmentsCount: number
  recurrence: string
  recurrenceRules: ServiceRecurrenceRuleRecord[]
  recurrenceServiceTypeId: string
  services: Array<{
    id: string
    serviceTypeId: string
    value: number
    teamIds: string[]
    additionalEmployeeIds: string[]
    unitIds: string[]
    clauses: string[]
    informativeTemplateId: string
    certificateTemplateId: string
    autoSendInformative: boolean
    generateCertificateRequest: boolean
    recurrence: string
    duration: number
    durationType: "minutes" | "hours" | "shift" | "days"
    isActive: boolean
    isRecurrenceService: boolean
  }>
  installments: ContractInstallmentRecord[]
  status: string
  signatureUrl?: string
  signedAt?: string
  renewalStatus?: "renewed" | "not_renewed" | "judicial"
  renewedAt?: string
  renewedContractId?: string
  renewedFromContractId?: string
  documentUrl?: string
  documentFileName?: string
  clicksign?: {
    envelopeId: string
    documentKey: string
    documentId: string
    folderId?: string
    webhookId: string
    status: string
    signatureFlow?: string
    managementUrl?: string
    signers: Array<{
      signerId: string
      requestId: string
      name: string
      email: string
      phone?: string
      role: string
      status: string
      signUrl: string
      signedAt?: string
    }>
    lastSyncedAt?: string
  }
  renderedHtml: string
  notes?: string
  generatedAt?: string
  createdAt: string
  updatedAt: string
}

export type ContractPreviewRecord = {
  contractNumber: string
  renderedHtml: string
  totalValue: number
  downPaymentValue: number
  downPayments: ContractDownPaymentRecord[]
  recurrence: string
  endDate: string
  firstDueDate: string
}

export type ContractSchedulePlanRecord = {
  unavailableExecutionIds?: string[]
  items: ScheduleRecord[]
  generatedItems: ScheduleRecord[]
  anchorDate: string
  endDate: string
  isSaved: boolean
  savedAt?: string
  isPublished: boolean
  publishedAt?: string
}

export type PublishedContractSchedulePlanRecord = {
  count: number
  publishedAt: string
  alreadyPublished: boolean
}

export type ContractSchedulePlanPayload = {
  items: Array<{
    executionEndTime?: string
    executionEndDate?: string
    existingExecutionId?: string
    multiDayDates?: string[]
    multiDayTimes?: string[]
    id: string
    contractServiceId: string
    contractServiceIds: string[]
    date: string
    time: string
    durationValue: number
    durationType: "minutes" | "hours" | "shift" | "days"
    teamIds: string[]
    additionalEmployeeIds: string[]
  }>
}

export type ContractImportRow = {
  contractNumber: string
  clientId: string
  templateId: string
  unitIds?: string
  serviceTypeIds: string
  serviceValues?: string
  totalValue: string
  downPaymentValue?: string
  duration: string
  startDate: string
  firstDueDate: string
  endDate?: string
  firstVisitDate?: string
  firstVisitTime?: string
  paymentDay: string
  installmentsCount: string
  recurrence?: string
  status?: string
  signedAt?: string
  paidInstallmentsThroughDate?: string
  signatureUrl?: string
  documentUrl?: string
  documentFileName?: string
  clicksignEnvelopeId?: string
  clicksignDocumentKey?: string
  clicksignDocumentId?: string
  clicksignWebhookId?: string
  clicksignStatus?: string
  clicksignLastSyncedAt?: string
  clicksignSigners?: string
  notes?: string
}

export type ContractUpdatePayload = Partial<ContractPayload> & {
  deferClicksignReplacement?: boolean
}

export type ContractFillingDraftPayload = {
  clientId: string
  formData: Record<string, unknown>
  baseClientId?: string
  baseFormData?: Record<string, unknown>
}

export type ContractImportResult = {
  importedCount: number
  contracts: ContractRecord[]
}

const legacyContractIds: Record<string, string> = {
  contract1: "contract-dep-2026-001",
  contract2: "contract-dep-2026-002",
  contract3: "contract-dep-2026-003",
}

export function resolveContractId(id: string) {
  return legacyContractIds[id] ?? id
}

export async function listContracts(search = "") {
  const response = await api.get<{ success: true; data: ContractRecord[] }>("/contracts", { params: { search } })
  return response.data
}

export async function getContractById(id: string) {
  const response = await api.get<{ success: true; data: ContractRecord }>(`/contracts/${resolveContractId(id)}`)
  return response.data
}

export async function previewContract(payload: ContractPayload) {
  const response = await api.post<{ success: true; data: ContractPreviewRecord }>("/contracts/preview", payload)
  return response.data
}

export async function previewContractUpdate(id: string, payload: ContractPayload) {
  const response = await api.post<{ success: true; data: ContractPreviewRecord }>(
    `/contracts/${resolveContractId(id)}/preview`,
    payload,
  )
  return response.data
}

export async function createContract(payload: ContractPayload) {
  const response = await api.post<{ success: true; data: ContractRecord }>("/contracts", payload)
  return response.data
}

export async function createContractFillingDraft(payload: ContractFillingDraftPayload) {
  const response = await api.post<{ success: true; data: ContractRecord }>("/contracts/filling-draft", payload)
  return response.data
}

export async function updateContractFillingDraft(id: string, payload: ContractFillingDraftPayload) {
  const response = await api.patch<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(id)}/filling-draft`,
    payload,
  )
  return response.data
}

export async function importSignedContracts(contracts: ContractImportRow[]) {
  const response = await api.post<{ success: true; data: ContractImportResult }>("/contracts/import", { contracts })
  return response.data
}

export async function updateContract(
  id: string,
  payload: ContractUpdatePayload,
  editorDocument?: { file: File; sourceContractNumber?: string },
) {
  const path = `/contracts/${resolveContractId(id)}`
  if (editorDocument) {
    const form = new FormData()
    form.append("payload", JSON.stringify(payload))
    form.append("file", editorDocument.file)
    if (editorDocument.sourceContractNumber) form.append("sourceContractNumber", editorDocument.sourceContractNumber)
    const response = await api.patch<{ success: true; data: ContractRecord }>(`${path}/editor`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    return response.data
  }
  const response = await api.patch<{ success: true; data: ContractRecord }>(path, payload)
  return response.data
}

export type ContractScheduleSettingsPayload = {
  confirmed: boolean
  services: Array<{
    id: string
    recurrence: string
    duration: number
    durationType: "minutes" | "hours" | "shift" | "days"
    teamIds: string[]
    additionalEmployeeIds: string[]
  }>
}

export async function updateContractScheduleSettings(id: string, payload: ContractScheduleSettingsPayload) {
  const response = await api.patch<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(id)}/schedule-settings`,
    payload,
  )
  return response.data
}

export async function updateContractEmergencyLimit(id: string, emergencyLimit: number, emergencyUnlimited?: boolean) {
  const response = await api.patch<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(id)}/emergency-limit`,
    { emergencyLimit, emergencyUnlimited },
  )
  return response.data
}

export async function markContractAsRenewed(id: string, status: "renewed" | "not_renewed" | "judicial" = "renewed") {
  const response = await api.patch<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(id)}/${status === "renewed" ? "mark-renewed" : status === "not_renewed" ? "mark-not-renewed" : "mark-judicial"}`,
  )
  return response.data
}

export async function uploadContractDocument(
  id: string,
  file: File,
  sourceContractNumber?: string,
) {
  const formData = new FormData()
  formData.append("file", file)

  const response = await api.post<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(id)}/document`,
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      params: sourceContractNumber ? { sourceContractNumber } : undefined,
    },
  )
  return response.data
}

export async function getContractSchedulePlan(id: string) {
  const response = await api.get<{ success: true; data: ContractSchedulePlanRecord }>(
    `/contracts/${resolveContractId(id)}/schedule-plan`,
  )
  return response.data
}

export async function saveContractSchedulePlan(id: string, payload: ContractSchedulePlanPayload) {
  const response = await api.patch<{ success: true; data: ContractSchedulePlanRecord }>(
    `/contracts/${resolveContractId(id)}/schedule-plan`,
    payload,
  )
  return response.data
}

export async function exportContractSchedulePlan(id: string, payload: ContractSchedulePlanPayload) {
  const response = await api.post<Blob>(
    `/contracts/${resolveContractId(id)}/schedule-plan/export`,
    payload,
    { responseType: "blob" },
  )
  return response.data
}

export async function publishContractSchedulePlan(id: string) {
  const response = await api.post<{ success: true; data: PublishedContractSchedulePlanRecord }>(
    `/contracts/${resolveContractId(id)}/schedule-plan/publish`,
  )
  return response.data
}

export async function sendContractToClicksign(id: string) {
  const response = await api.post<{ success: true; data: unknown }>(`/clicksign/contracts/${resolveContractId(id)}/send`)
  return response.data
}

export async function replaceContractInClicksign(id: string) {
  const response = await api.post<{ success: true; data: unknown }>(
    `/clicksign/contracts/${resolveContractId(id)}/replace`,
  )
  return response.data
}

export async function syncContractClicksign(id: string) {
  const response = await api.post<{ success: true; data: unknown }>(`/clicksign/contracts/${resolveContractId(id)}/sync`)
  return response.data
}

export async function remindContractSigner(contractId: string, signerId: string) {
  const response = await api.post<{ success: true; data: unknown }>(
    `/clicksign/contracts/${resolveContractId(contractId)}/signers/${encodeURIComponent(signerId)}/reminder`,
  )
  return response.data
}

export async function deleteContract(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/contracts/${resolveContractId(id)}`)
  return response.data
}

export type UpdateContractInstallmentPayload = {
  dueDate?: string
  status: "pending" | "paid" | "late" | "overdue" | "cancelled"
  paidDate?: string
}

export async function updateInstallment(
  contractId: string,
  installmentId: string,
  payload: UpdateContractInstallmentPayload,
) {
  const response = await api.patch<{ success: true; data: ContractRecord }>(
    `/contracts/${resolveContractId(contractId)}/installments/${installmentId}`,
    payload,
  )
  return response.data
}
