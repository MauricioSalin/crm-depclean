import { isAxiosError } from "axios"
import { api } from "@/lib/api/client"
import type { ScheduleDisposalRecord, ScheduleDisposalType } from "@/lib/schedule-disposal"
import type { DisposalType } from "@/lib/schedule-disposal"

export async function getDisposalCatalog() {
  const response = await api.get<{ success: true; data: { types: DisposalType[] } }>("/schedules/disposal-catalog")
  return response.data
}

export async function getScheduleHistory(id: string) {
  const response = await api.get<{ success: true; data: ScheduleRecord[] }>(`/schedules/${encodeURIComponent(id)}/history`)
  return response.data
}

export async function correctScheduleExecutionServices(id: string, serviceTypeIds: string[]) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${encodeURIComponent(id)}/execution-services`, { serviceTypeIds })
  return response.data
}

export type ScheduleNaAttachmentRecord = {
  type?: string
  title?: string
  fileName: string
  mimeType?: string
  fileSize?: number
  documentUrl: string
  uploadedAt?: string
}

export type ScheduleDocumentSetting = {
  serviceTypeId: string
  informativeTemplateId: string
  certificateTemplateId: string
}

export type ScheduleServiceItem = {
  contractServiceId: string
  serviceTypeId: string
  durationMinutes: number
  durationValue: number
  durationType: "minutes" | "hours" | "shift" | "days"
  countsTowardPackageDuration: boolean
}

export type ScheduleCompletionEmployee = {
  id: string
  name: string
  role: string
  status: "active" | "inactive"
}

export type ScheduleRecord = {
  sourceScheduleId?: string
  isHistoricalExecution?: boolean
  isExecutionResolved?: boolean
  executionServiceOptions?: Array<{ id: string; name: string }>
  routineContractServiceNames?: string[]
  executionEndTime?: string
  executionEndDate?: string
  existingExecutionId?: string
  id: string
  contractId: string | null
  contractNumber?: string
  emergencyContractId?: string | null
  emergencyContractNumber?: string
  contractServiceId: string | null
  contractServiceIds: string[]
  multiDayGroupId?: string
  multiDayIndex?: number
  multiDayTotal?: number
  remainingRecurringVisits?: Array<{ date: string; time: string; duration: number }>
  legacyPlannedDates?: string[]
  visits?: ScheduleRecord[]
  individualVisit?: boolean
  canExtendLastVisit?: boolean
  isManual: boolean
  isClientDelinquent: boolean
  clientId: string
  clientName: string
  unitId: string
  unitName: string
  address: string
  serviceTypeId: string
  serviceTypeIds: string[]
  serviceItems?: ScheduleServiceItem[]
  serviceTypeName: string
  serviceDocumentSettings: ScheduleDocumentSetting[]
  informativeTemplateId: string
  certificateTemplateId: string
  autoSendInformative: boolean
  generateCertificateRequest: boolean
  teamId?: string
  teamName?: string
  teams: Array<{ id: string; name: string; color: string }>
  additionalEmployees: Array<{ id: string; name: string }>
  date: string
  time: string
  originalScheduledDate?: string
  originalScheduledTime?: string
  statusHistory?: Array<{ status: string; reason: string; rescheduleReason?: string; rescheduleNotes?: string; changedAt: string; changedById: string; changedByName: string }>
  rescheduleHistory?: Array<{
    fromDate: string; fromTime: string; toDate: string; toTime: string
    reason: string; reasonLabel: string; notes: string; changedAt: string
    changedById: string; changedByName: string
  }>
  duration: number
  durationValue?: number
  multiDayDates?: string[]
  multiDayTimes?: string[]
  multiDayDurations?: number[]
  durationType?: "minutes" | "hours" | "shift" | "days"
  status: "draft" | "scheduled" | "in_progress" | "completed" | "cancelled" | "rescheduled" | "awaiting_schedule" | "not_completed" | "partially_completed"
  recurrence: { type: "none"; daysOfWeek: number[]; interval: number }
  billable: boolean
  value: number
  billingDueDate?: string
  billingInstallmentsCount?: number
  billingDownPaymentValue?: number
  billingInstallments?: Array<{
    id: string; number: number; value: number; dueDate: string
    status: ScheduleRecord["billingStatus"]; effectiveStatus: ScheduleRecord["billingStatus"]
    paidDate?: string; paidValue?: number; paymentMethod?: string; billingNotes?: string
  }>
  billingStatus: "pending" | "paid" | "late" | "overdue" | "cancelled"
  effectiveBillingStatus: "pending" | "paid" | "late" | "overdue" | "cancelled"
  paidDate?: string
  paidValue?: number
  paymentMethod?: string
  billingNotes?: string
  notes: string
  isEmergency: boolean
  cancellationReason?: string
  completionStartDate?: string
  completionStartTime?: string
  completionEndDate?: string
  completionEndTime?: string
  serviceReport?: string
  attendanceDriver?: { id: string; name: string } | null
  attendanceHelpers?: Array<{ id: string; name: string }>
  attendanceVehiclePlates?: string[]
  executionDurationMinutes?: number
  executionPeriods?: Array<{ startDate: string; startTime: string; endDate: string; endTime: string }>
  attendanceVehiclePlate?: string
  attendanceDisposal?: ScheduleDisposalRecord | null
  naFileName?: string
  naDocumentUrl?: string
  naAttachments: ScheduleNaAttachmentRecord[]
  canStartAttendance?: boolean
  canAttachNa?: boolean
  createdAt: string
  updatedAt: string
}

export type SchedulePayload = {
  rescheduleReason?: string
  rescheduleNotes?: string
  clientId: string
  unitId: string
  contractId?: string
  emergencyContractId?: string
  contractServiceId?: string
  contractServiceIds?: string[]
  serviceTypeId: string
  serviceTypeIds?: string[]
  serviceDocumentSettings?: ScheduleDocumentSetting[]
  informativeTemplateId?: string
  certificateTemplateId?: string
  autoSendInformative?: boolean
  generateCertificateRequest?: boolean
  teamIds?: string[]
  additionalEmployeeIds?: string[]
  scheduledDate: string
  scheduledTime?: string
  estimatedDuration: number
  durationValue?: number
  multiDayDates?: string[]
  multiDayTimes?: string[]
  multiDayDurations?: number[]
  durationType?: "minutes" | "hours" | "shift" | "days"
  isEmergency?: boolean
  isLegacyImport?: boolean
  allowConflict?: boolean
  billable?: boolean
  value?: number
  billingInstallmentsCount?: number
  billingDownPaymentValue?: number
  billingDueDate?: string
  billingStatus?: "pending" | "paid" | "late" | "overdue" | "cancelled"
  paidDate?: string
  paidValue?: number
  paymentMethod?: string
  billingNotes?: string
  notes?: string
}

export type ScheduleRescheduleOption = {
  date: string
  time: string
}

export async function listSchedules(params?: {
  clientId?: string
  search?: string
  status?: string
  dateFrom?: string
  dateTo?: string
  month?: string | number
  year?: string | number
}) {
  const response = await api.get<{ success: true; data: ScheduleRecord[] }>("/schedules", { params })
  return response.data
}

export async function exportSchedules(params?: {
  search?: string
  status?: string
  dateFrom?: string
  dateTo?: string
}) {
  const response = await api.get<Blob>("/schedules/export", {
    params,
    responseType: "blob",
  })
  return response.data
}

export async function getScheduleById(id: string, options?: { timeout: number }) {
  const response = await api.get<{ success: true; data: ScheduleRecord }>(`/schedules/${id}`, options)
  return response.data
}

export function getScheduleVisitContext(schedule: ScheduleRecord): ScheduleRecord {
  return {
    ...schedule,
    individualVisit: true,
    canExtendLastVisit: schedule.canExtendLastVisit ?? (Number(schedule.multiDayIndex) === Number(schedule.multiDayTotal) && ["partially_completed", "rescheduled"].includes(schedule.status)),
    visits: undefined,
    remainingRecurringVisits: undefined,
    multiDayGroupId: undefined,
    multiDayIndex: undefined,
    multiDayTotal: undefined,
    multiDayDates: undefined,
    multiDayTimes: undefined,
    multiDayDurations: undefined,
    durationType: "hours",
    durationValue: schedule.duration / 60,
  }
}

export async function getScheduleForEditing(schedule: ScheduleRecord) {
  if (!schedule.multiDayGroupId || Number(schedule.multiDayTotal) <= 1) return schedule
  const { data } = await getScheduleById(schedule.id)
  const visits = data.visits?.filter((visit) => visit.status !== "cancelled")
    .sort((left, right) => Number(left.multiDayIndex) - Number(right.multiDayIndex))
  const first = visits?.[0]
  if (first?.id === data.id && data.legacyPlannedDates?.length === Number(data.multiDayTotal)) {
    return { ...data, multiDayDates: data.legacyPlannedDates, remainingRecurringVisits: undefined }
  }
  if (!first || Number(first.multiDayIndex) !== 1 || visits.length !== Number(first.multiDayTotal)) {
    throw new Error("Não foi possível carregar todos os dias do atendimento. Atualize a agenda e tente novamente.")
  }
  return {
    ...first,
    visits,
    remainingRecurringVisits: undefined,
    multiDayTotal: visits.length,
    multiDayDates: visits.map((visit) => visit.date),
    multiDayTimes: visits.map((visit) => visit.time || "08:00"),
    multiDayDurations: visits.map((visit) => visit.duration),
  }
}

export async function listScheduleCompletionEmployees() {
  const response = await api.get<{ success: true; data: ScheduleCompletionEmployee[] }>("/schedules/completion-employees")
  return response.data
}

export async function exportScheduleSummaryPdf(id: string) {
  const response = await api.get<Blob>(`/schedules/${id}/summary-pdf`, {
    responseType: "blob",
  })
  const disposition = String(response.headers["content-disposition"] ?? "")
  const fileName = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `resumo-agendamento-${id}.pdf`
  return { blob: response.data, fileName }
}

export type EmergencyContractOptions = {
  requiresContract: boolean
  contracts: Array<{ id: string; contractNumber: string; startDate: string; endDate: string; isActive: boolean }>
}

export async function listEmergencyContracts(clientId: string) {
  return (await api.get<{ success: true; data: EmergencyContractOptions }>("/schedules/emergency-contracts", { params: { clientId } })).data.data
}

export async function createSchedule(payload: SchedulePayload) {
  const response = await api.post<{ success: true; data: ScheduleRecord }>("/schedules", payload)
  return response.data
}

export async function updateSchedule(id: string, payload: Partial<SchedulePayload>) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}`, payload)
  return response.data
}

export async function updateScheduleStatus(id: string, status: ScheduleRecord["status"], reason?: string) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/status`, { status, reason })
  return response.data
}

export async function updateScheduleBilling(
  id: string,
  payload: Pick<SchedulePayload, "value" | "billingDueDate" | "billingStatus" | "paidDate" | "paidValue" | "paymentMethod" | "billingNotes"> & { installmentId?: string },
) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/billing`, payload)
  return response.data
}

export async function getScheduleRescheduleOptions(id: string) {
  const response = await api.get<{ success: true; data: ScheduleRescheduleOption[] }>(`/schedules/${id}/reschedule-options`)
  return response.data
}

export async function rescheduleSchedule(
  id: string,
  payload: { scheduledDate: string; scheduledTime?: string; allowConflict?: boolean; rescheduleReason: string; rescheduleNotes?: string },
) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/reschedule`, payload)
  return response.data
}

export async function startSchedule(id: string, payload?: { startTime?: string }) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/start`, payload ?? {})
  return response.data
}

export async function cancelScheduleAttendance(id: string) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/cancel-attendance`)
  return response.data
}

export async function completeSchedule(
  id: string,
  payload: {
    startDate?: string
    startTime: string
    endDate?: string
    endTime: string
    serviceReport?: string
    driverEmployeeId?: string
    helperEmployeeIds?: string[]
    partialReason?: string
    rescheduleReason?: string
    rescheduleNotes?: string
    vehiclePlates?: string[]
    vehiclePlate?: string
    disposalType?: ScheduleDisposalType | null
    disposalMtrNumber?: string
    disposalMtrNumbers?: string[]
    disposalStationId?: string
    disposalQuantityM3?: number
  },
) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/complete`, payload)
  return response.data
}

export async function cancelSchedule(id: string, payload: { cancellationReason: string }) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/cancel`, payload)
  return response.data
}

export async function reactivateSchedule(id: string) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/reactivate`)
  return response.data
}

export async function deleteSchedule(id: string) {
  const response = await api.delete<{ success: true; data: null }>(`/schedules/${id}`)
  return response.data
}

const videoChunkSize = 1024 * 1024
const videoUploads = new WeakMap<File, { scheduleId: string; uploadId: string; next: number }>()

async function uploadVideoParts(id: string, file: File) {
  let upload = videoUploads.get(file)
  if (!upload || upload.scheduleId !== id) {
    upload = { scheduleId: id, uploadId: crypto.randomUUID(), next: 0 }
    videoUploads.set(file, upload)
  }
  const path = `/schedules/${id}/na-parts/${upload.uploadId}`
  while (upload.next * videoChunkSize < file.size) {
    const start = upload.next * videoChunkSize
    const form = new FormData()
    form.append("file", file.slice(start, start + videoChunkSize, file.type), file.name)
    for (let attempt = 0; ; attempt++) {
      try {
        await api.post(`${path}/${upload.next}`, form, { headers: { "Content-Type": "multipart/form-data" }, timeout: 120_000 })
        break
      } catch (error) {
        if (!isAxiosError(error) || error.response) throw error
        if (attempt >= 2) throw new Error("A conexão foi interrompida. Toque em Reenviar pendentes para continuar o vídeo.")
        await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)))
      }
    }
    upload.next++
  }
  try {
    const response = await api.post<{ success: true; data: ScheduleRecord }>(path, { size: file.size }, { timeout: 120_000 })
    return response.data
  } finally {
    videoUploads.delete(file)
  }
}

export async function uploadScheduleNa(id: string, file: File) {
  if (file.size > videoChunkSize && (file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name))) return uploadVideoParts(id, file)
  const formData = new FormData()
  formData.append("file", file)

  const controller = new AbortController()
  const startInactivityTimer = () => setTimeout(() => controller.abort(), 60_000)
  let timer: ReturnType<typeof setTimeout> | undefined = startInactivityTimer()
  let uploadedBytes = 0

  try {
    const response = await api.post<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/na`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
      signal: controller.signal,
      onUploadProgress: ({ loaded }) => {
        if (timer === undefined || controller.signal.aborted || loaded <= uploadedBytes) return
        uploadedBytes = loaded
        clearTimeout(timer)
        timer = startInactivityTimer()
      },
    })
    return response.data
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error("O envio ficou sem resposta. Confira sua conexão e tente enviar novamente.")
    }
    throw error
  } finally {
    clearTimeout(timer)
    timer = undefined
  }
}

export async function renameScheduleNa(id: string, documentUrl: string, fileName: string) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/na`, {
    documentUrl,
    fileName,
  })
  return response.data
}

export async function deleteScheduleNa(id: string, documentUrl: string) {
  const response = await api.delete<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/na`, {
    params: { documentUrl },
  })
  return response.data
}

export async function requestScheduleReschedule(id: string, payload: { rescheduleReason: string; rescheduleNotes?: string }) {
  const response = await api.patch<{ success: true; data: ScheduleRecord }>(`/schedules/${id}/request-reschedule`, payload)
  return response.data
}
