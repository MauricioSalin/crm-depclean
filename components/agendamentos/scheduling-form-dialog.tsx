"use client"
import { MultiDayDateFields, ScheduleDayRow, multiDayDateValues, multiDayTimeValues, multiDayDurationValues, type VisitDurationType } from "@/components/agendamentos/multi-day-date-fields"
import { expandMultiDayEntries, multiDayEntrySpan, multiDayEntrySpans } from "@/lib/schedule-multi-day"
import { ScheduleDurationInput } from "@/components/agendamentos/schedule-duration-input"

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { getRequestedRescheduleDetails, getRescheduleReasonError, RescheduleReasonFields } from "@/components/agendamentos/reschedule-reason-fields"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { NumericInput } from "@/components/ui/numeric-input"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { Check, ChevronsUpDown, X } from "lucide-react"
import { CurrencyInput } from "@/components/ui/currency-input"
import { SearchableSelect } from "@/components/ui/searchable-select"
import {
  SCHEDULE_DURATION_TYPE_OPTIONS,
  scheduleDurationForEditing,
  type ScheduleDurationType,
} from "@/lib/schedule-duration"
import {
  isEmployeeCoveredBySelectedTeams,
  normalizeTeamEmployeeSelection,
  removeEmployeesCoveredByTeams,
} from "@/lib/team-member-selection"
import type { ClientRecord } from "@/lib/api/clients"
import type { EmployeeRecord } from "@/lib/api/employees"
import type { ServiceRecord } from "@/lib/api/services"
import type { TeamRecord } from "@/lib/api/teams"
import type { ScheduleDocumentSetting, ScheduleRecord } from "@/lib/api/schedules"
import { listEmergencyContracts } from "@/lib/api/schedules"
import { listTemplates } from "@/lib/api/templates"
import { toast } from "sonner"
import { addCivilDaysKey, formatCivilDate, parseCivilDate, toCivilDateKey } from "@/lib/date-utils"

type ScheduleManualStatus = "draft" | "scheduled" | "in_progress" | "completed" | "cancelled" | "rescheduled" | "awaiting_schedule" | "not_completed" | "partially_completed"

function isValidDateKey(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day
}

export interface SchedulingFormData {
  multiDayDates?: string[]
  multiDayTimes?: string[]
  multiDayDurations?: number[]
  nonCompletionReason?: string
  rescheduleReason?: string
  rescheduleNotes?: string
  clientId: string
  serviceTypeId: string
  serviceTypeIds: string[]
  serviceDocumentSettings: ScheduleDocumentSetting[]
  teamIds: string[]
  employeeIds: string[]
  date: string
  time: string
  durationType: ScheduleDurationType
  duration: number
  informativeTemplateId: string
  certificateTemplateId: string
  autoSendInformative: boolean
  generateCertificateRequest: boolean
  value: number
  billingDueDate: string
  billingInstallmentsCount: number
  billingDownPaymentValue: number
  createContract: boolean
  isEmergency: boolean
  emergencyContractId: string
  status: ScheduleManualStatus
  notes: string
}

interface EditingSchedule {
  individualVisit?: boolean
  canExtendLastVisit?: boolean
  multiDayGroupId?: string
  multiDayDates?: string[]
  multiDayTimes?: string[]
  multiDayDurations?: number[]
  multiDayTotal?: number
  multiDayIndex?: number
  remainingRecurringVisits?: ScheduleRecord["remainingRecurringVisits"]
  visits?: ScheduleRecord[]
  statusHistory?: ScheduleRecord["statusHistory"]
  id: string
  contractId?: string | null
  emergencyContractId?: string | null
  isManual?: boolean
  clientId: string
  serviceTypeId: string
  serviceTypeIds?: string[]
  serviceDocumentSettings?: ScheduleDocumentSetting[]
  informativeTemplateId?: string
  certificateTemplateId?: string
  autoSendInformative?: boolean
  generateCertificateRequest?: boolean
  teamId?: string
  teamIds?: string[]
  teams?: { id: string }[]
  additionalEmployees?: { id: string }[]
  date: string
  time?: string
  duration: number
  durationValue?: number
  durationType?: ScheduleDurationType
  billable?: boolean
  value?: number
  billingDueDate?: string
  billingInstallmentsCount?: number
  billingDownPaymentValue?: number
  isEmergency?: boolean
  status: ScheduleManualStatus
  notes?: string
}

interface SchedulingFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingSchedule?: EditingSchedule | null
  initialFormData?: Partial<SchedulingFormData> | null
  onSubmit: (formData: SchedulingFormData, isEditing: boolean) => void
  onCancel?: () => void
  clients?: ClientRecord[]
  serviceTypes?: ServiceRecord[]
  teams?: TeamRecord[]
  employees?: EmployeeRecord[]
  canManageStatus?: boolean
  canEditDetails?: boolean
  canEditLocked?: boolean
  isSubmitting?: boolean
}

const DEFAULT_FORM_DATA: SchedulingFormData = {
  clientId: "",
  serviceTypeId: "",
  serviceTypeIds: [],
  serviceDocumentSettings: [],
  teamIds: [],
  employeeIds: [],
  date: "",
  time: "",
  durationType: "hours",
  duration: 1,
  informativeTemplateId: "",
  certificateTemplateId: "",
  autoSendInformative: false,
  generateCertificateRequest: false,
  value: 0,
  billingDueDate: "",
  billingInstallmentsCount: 1,
  billingDownPaymentValue: 0,
  createContract: false,
  isEmergency: false,
  emergencyContractId: "",
  status: "scheduled",
  notes: "",
}

const NO_INFORMATIVE_TEMPLATE_VALUE = "__none__"
const NO_CERTIFICATE_TEMPLATE_VALUE = "__none__"
const SCHEDULE_DURATION_UNITS = {
  minutes: { singular: "minuto", plural: "minutos" },
  hours: { singular: "hora", plural: "horas" },
  shift: { singular: "turno", plural: "turnos" },
  days: { singular: "dia", plural: "dias" },
} satisfies Record<ScheduleDurationType, { singular: string; plural: string }>

const SCHEDULE_STATUS_OPTIONS: Array<{ value: ScheduleManualStatus; label: string }> = [
  { value: "draft", label: "Rascunho" },
  { value: "scheduled", label: "Agendado" },
  { value: "in_progress", label: "Em andamento" },
  { value: "completed", label: "Concluído" },
  { value: "partially_completed", label: "Concluído Parcial" },
  { value: "cancelled", label: "Cancelado" },
  { value: "rescheduled", label: "Reagendado" },
  { value: "not_completed", label: "Não concluído" },
  { value: "awaiting_schedule", label: "Aguardando reagendamento" },
]

export function SchedulingFormDialog({
  open,
  onOpenChange,
  editingSchedule,
  initialFormData,
  onSubmit,
  clients = [],
  serviceTypes = [],
  teams = [],
  employees = [],
  canManageStatus = false,
  canEditDetails = true,
  canEditLocked = false,
  isSubmitting = false,
}: SchedulingFormDialogProps) {
  const [formData, setFormData] = useState<SchedulingFormData>(DEFAULT_FORM_DATA)
  const totalDays = formData.durationType === "days" ? formData.duration : 1
  const [entriesInDays, setEntriesInDays] = useState<ReadonlySet<number>>(() => new Set())
  const entrySpans = multiDayEntrySpans(totalDays, formData.multiDayDurations, entriesInDays)
  const entryDates = multiDayDateValues(formData.date, entrySpans.length, formData.multiDayDates, entrySpans)
  const durationUnit = SCHEDULE_DURATION_UNITS[formData.durationType][formData.duration === 1 ? "singular" : "plural"]
  const initializedFormKeyRef = useRef("")

  const [clientPopoverOpen, setClientPopoverOpen] = useState(false)
  const [pendingReschedule, setPendingReschedule] = useState<SchedulingFormData | null>(null)
  const [servicesPopoverOpen, setServicesPopoverOpen] = useState(false)
  const [teamsPopoverOpen, setTeamsPopoverOpen] = useState(false)
  const [employeesPopoverOpen, setEmployeesPopoverOpen] = useState(false)
  const [clientSearchTerm, setClientSearchTerm] = useState("")
  const [serviceSearchTerm, setServiceSearchTerm] = useState("")
  const [teamSearchTerm, setTeamSearchTerm] = useState("")
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState("")
  const deferredClientSearchTerm = useDeferredValue(clientSearchTerm)
  const deferredServiceSearchTerm = useDeferredValue(serviceSearchTerm)
  const deferredTeamSearchTerm = useDeferredValue(teamSearchTerm)
  const deferredEmployeeSearchTerm = useDeferredValue(employeeSearchTerm)

  const informativeTemplatesQuery = useQuery({
    queryKey: ["templates", "schedule-form", "informative"],
    queryFn: () => listTemplates("", "informative"),
    staleTime: 60_000,
  })
  const certificateTemplatesQuery = useQuery({
    queryKey: ["templates", "schedule-form", "certificate"],
    queryFn: () => listTemplates("", "certificate"),
    staleTime: 60_000,
  })

  const emergencyContractsQuery = useQuery({
    queryKey: ["emergency-contract-options", formData.clientId],
    queryFn: () => listEmergencyContracts(formData.clientId),
    enabled: open && formData.isEmergency && Boolean(formData.clientId) && canEditDetails,
  })

  const filteredClients = useMemo(() => {
    const term = deferredClientSearchTerm.trim().toLowerCase()
    if (!term) return clients
    return clients.filter(c =>
      c.companyName.toLowerCase().includes(term) ||
      c.cnpj.includes(term)
    )
  }, [clients, deferredClientSearchTerm])

  const filteredTeams = useMemo(() => {
    const term = deferredTeamSearchTerm.trim().toLowerCase()
    if (!term) return teams
    return teams.filter(t => t.name.toLowerCase().includes(term))
  }, [teams, deferredTeamSearchTerm])

  const filteredServices = useMemo(() => {
    const term = deferredServiceSearchTerm.trim().toLowerCase()
    if (!term) return serviceTypes
    return serviceTypes.filter((service) =>
      service.name.toLowerCase().includes(term) ||
      service.description.toLowerCase().includes(term),
    )
  }, [deferredServiceSearchTerm, serviceTypes])

  const filteredEmployees = useMemo(() => {
    const term = deferredEmployeeSearchTerm.trim().toLowerCase()
    const availableEmployees = employees.filter((employee) =>
      !isEmployeeCoveredBySelectedTeams(employee.id, formData.teamIds, teams),
    )
    if (!term) return availableEmployees
    return availableEmployees.filter(e =>
      e.name.toLowerCase().includes(term) ||
      e.role.toLowerCase().includes(term)
    )
  }, [employees, deferredEmployeeSearchTerm, formData.teamIds, teams])

  const clientById = useMemo(() => new Map(clients.map((client) => [client.id, client])), [clients])
  const serviceById = useMemo(() => new Map(serviceTypes.map((service) => [service.id, service])), [serviceTypes])
  const teamById = useMemo(() => new Map(teams.map((team) => [team.id, team])), [teams])
  const employeeById = useMemo(() => new Map(employees.map((employee) => [employee.id, employee])), [employees])
  const activeInformativeTemplates = useMemo(
    () => (informativeTemplatesQuery.data?.data ?? []).filter((template) => template.isActive && template.format === "docx"),
    [informativeTemplatesQuery.data?.data],
  )
  const activeCertificateTemplates = useMemo(
    () => (certificateTemplatesQuery.data?.data ?? []).filter((template) => template.isActive && template.format === "docx"),
    [certificateTemplatesQuery.data?.data],
  )
  const selectedClient = clientById.get(formData.clientId)
  const isEditing = Boolean(editingSchedule)
  const rescheduleDateChanged = Boolean(editingSchedule &&
    !(editingSchedule.multiDayGroupId && Number(editingSchedule.multiDayIndex) > 1) &&
    (formData.date !== editingSchedule.date || formData.time !== (editingSchedule.time || "")))
  const needsRescheduleReason = Boolean(editingSchedule && (
    (["scheduled", "rescheduled", "awaiting_schedule", "not_completed", "partially_completed"].includes(editingSchedule.status) && rescheduleDateChanged) ||
    (formData.status === "rescheduled" && editingSchedule.status !== "rescheduled")
  ))
  const updateDayDuration = (index: number, minutes: number, type: VisitDurationType) => {
    const durations = multiDayDurationValues(entrySpans.length, formData.multiDayDurations)
    const inDays = type === "days"
    if (durations[index] === minutes && entriesInDays.has(index) === inDays) return
    durations[index] = minutes
    const dates = entryDates
    const times = multiDayTimeValues(formData.time, entrySpans.length, formData.multiDayTimes)
    const span = inDays ? multiDayEntrySpan(minutes) : 1
    const end = span > 1 && dates[index] ? addCivilDaysKey(dates[index], span - 1) : dates[index]
    const retained = dates.map((_, position) => position).filter((position) => position <= index || dates[position] > end)
    setEntriesInDays(new Set(retained.flatMap((position, next) => (position === index ? inDays : entriesInDays.has(position)) ? [next] : [])))
    setFormData((current) => ({ ...current,
      multiDayDates: retained.map((position) => dates[position]),
      multiDayTimes: retained.map((position) => times[position]),
      multiDayDurations: retained.map((position) => durations[position]),
    }))
  }
  const visitDuration = (index: number, minutes: number) => {
    const visit = editingSchedule?.visits?.find((record) => record.date === entryDates[index])
    return {
      type: entriesInDays.has(index) ? "days" as const : "hours" as const,
      minutes,
      maxDays: totalDays,
      readOnly: !canEditLocked && visit?.status === "completed",
      onChange: (value: number, type: VisitDurationType) => updateDayDuration(index, value, type),
    }
  }
  const isRecurringSchedule = Boolean(editingSchedule?.contractId && !editingSchedule?.isManual)
  const isGroupEditing = Boolean(editingSchedule?.visits && editingSchedule.visits.length > 1 && canEditDetails)
  const scheduleTypeLabel = isRecurringSchedule ? "Atendimento recorrente" : "Atendimento avulso"
  const dialogTitle = isEditing
    ? `Editar ${isRecurringSchedule ? "atendimento recorrente" : "atendimento avulso"}`
    : "Novo atendimento avulso"

  const getInitialFormData = (schedule: EditingSchedule): SchedulingFormData => {
    const serviceTypeIds = schedule.serviceTypeIds?.length
      ? [...new Set(schedule.serviceTypeIds)]
      : [schedule.serviceTypeId].filter(Boolean)
    const serviceType = serviceTypes.find((item) => item.id === serviceTypeIds[0])
    const existingSettings = new Map(
      (schedule.serviceDocumentSettings ?? []).map((setting) => [setting.serviceTypeId, setting] as const),
    )
    const serviceDocumentSettings = serviceTypeIds.map((serviceTypeId, index) => {
      const setting = existingSettings.get(serviceTypeId)
      return {
        serviceTypeId,
        informativeTemplateId: setting?.informativeTemplateId
          ?? (index === 0 ? schedule.informativeTemplateId ?? "" : ""),
        certificateTemplateId: setting?.certificateTemplateId
          ?? (index === 0 ? schedule.certificateTemplateId ?? "" : ""),
      }
    })
    const durationFields = scheduleDurationForEditing(schedule, serviceType)

    const selection = normalizeTeamEmployeeSelection({
      teamIds: schedule.teamIds ?? schedule.teams?.map((team) => team.id) ?? (schedule.teamId ? [schedule.teamId] : []),
      employeeIds: schedule.additionalEmployees?.map((employee) => employee.id) ?? [],
      teams,
    })

    return {
      clientId: schedule.clientId,
      serviceTypeId: serviceTypeIds[0] ?? "",
      serviceTypeIds,
      serviceDocumentSettings,
      teamIds: selection.teamIds,
      employeeIds: selection.employeeIds,
      date: schedule.date,
      time: schedule.time ?? "",
      multiDayDates: schedule.remainingRecurringVisits?.map((visit) => visit.date) ?? (schedule.multiDayDates?.length
        ? schedule.multiDayDates
        : !schedule.multiDayGroupId && durationFields.durationType === "days" && durationFields.duration > 1
          ? multiDayDateValues(schedule.date, durationFields.duration, undefined, undefined, true)
          : undefined),
      multiDayTimes: schedule.remainingRecurringVisits?.map((visit) => visit.time) ?? schedule.multiDayTimes,
      multiDayDurations: schedule.remainingRecurringVisits?.map((visit) => visit.duration) ?? schedule.multiDayDurations,
      durationType: Number(schedule.multiDayIndex) === 1 && Number(schedule.multiDayTotal) > 1 ? "days" : durationFields.durationType,
      duration: Number(schedule.multiDayIndex) === 1 && Number(schedule.multiDayTotal) > 1 ? Number(schedule.multiDayTotal) : durationFields.duration,
      informativeTemplateId: serviceDocumentSettings[0]?.informativeTemplateId ?? "",
      certificateTemplateId: serviceDocumentSettings[0]?.certificateTemplateId ?? "",
      autoSendInformative: serviceDocumentSettings.some((setting) => Boolean(setting.informativeTemplateId)),
      generateCertificateRequest: serviceDocumentSettings.some((setting) => Boolean(setting.certificateTemplateId)),
      value: schedule.billable ? Number(schedule.value ?? 0) : 0,
      billingDueDate: schedule.billable ? schedule.billingDueDate ?? schedule.date : "",
      billingInstallmentsCount: schedule.billingInstallmentsCount ?? 1,
      billingDownPaymentValue: schedule.billingDownPaymentValue ?? 0,
      createContract: Boolean(schedule.billable),
      isEmergency: schedule.isEmergency ?? false,
      emergencyContractId: schedule.emergencyContractId ?? "",
      status: schedule.status,
      rescheduleReason: getRequestedRescheduleDetails(schedule).reason,
      rescheduleNotes: getRequestedRescheduleDetails(schedule).notes,
      notes: schedule.notes || "",
    }
  }

  useEffect(() => {
    if (!open) {
      initializedFormKeyRef.current = ""
      setPendingReschedule(null)
      return
    }

    const formKey = editingSchedule ? `edit:${editingSchedule.id}` : "create"
    if (initializedFormKeyRef.current === formKey) return
    initializedFormKeyRef.current = formKey
    setEntriesInDays(new Set())

    if (editingSchedule) {
      setFormData(getInitialFormData(editingSchedule))
      return
    }

    const initial = { ...DEFAULT_FORM_DATA, ...(initialFormData ?? {}) }
    const serviceTypeIds = initial.serviceTypeIds?.length
      ? initial.serviceTypeIds
      : [initial.serviceTypeId].filter(Boolean)
    const serviceDocumentSettings = initial.serviceDocumentSettings?.length
      ? initial.serviceDocumentSettings
      : serviceTypeIds.map((serviceTypeId, index) => ({
          serviceTypeId,
          informativeTemplateId: index === 0 ? initial.informativeTemplateId : "",
          certificateTemplateId: index === 0 ? initial.certificateTemplateId : "",
        }))
    setFormData({
      ...initial,
      serviceTypeId: serviceTypeIds[0] ?? "",
      serviceTypeIds,
      serviceDocumentSettings,
      billingDueDate: initial.createContract ? initial.billingDueDate ?? initial.date ?? "" : "",
    })
  }, [open, editingSchedule, initialFormData, serviceTypes, teams])

  const toggleTeam = (teamId: string) => {
    setFormData((current) => {
      const teamIds = current.teamIds.includes(teamId)
        ? current.teamIds.filter(id => id !== teamId)
        : [...current.teamIds, teamId]
      return {
        ...current,
        teamIds,
        employeeIds: removeEmployeesCoveredByTeams(current.employeeIds, teamIds, teams),
      }
    })
  }

  const toggleEmployee = (employeeId: string) => {
    setFormData((current) => {
      if (!current.employeeIds.includes(employeeId) && isEmployeeCoveredBySelectedTeams(employeeId, current.teamIds, teams)) {
        return current
      }

      return {
        ...current,
        employeeIds: current.employeeIds.includes(employeeId)
          ? current.employeeIds.filter(id => id !== employeeId)
          : [...current.employeeIds, employeeId],
      }
    })
  }

  const toggleService = (serviceTypeId: string) => {
    setFormData((current) => {
      const isSelected = current.serviceTypeIds.includes(serviceTypeId)
      const serviceTypeIds = isSelected
        ? current.serviceTypeIds.filter((id) => id !== serviceTypeId)
        : [...current.serviceTypeIds, serviceTypeId]
      const selectedService = serviceById.get(serviceTypeId)
      const serviceDocumentSettings = isSelected
        ? current.serviceDocumentSettings.filter((setting) => setting.serviceTypeId !== serviceTypeId)
        : [
            ...current.serviceDocumentSettings,
            {
              serviceTypeId,
              informativeTemplateId: selectedService?.defaultInformativeTemplateId ?? "",
              certificateTemplateId: selectedService?.defaultCertificateTemplateId ?? "",
            },
          ]
      const primarySetting = serviceDocumentSettings.find((setting) => setting.serviceTypeId === serviceTypeIds[0])
      const isFirstService = !isSelected && current.serviceTypeIds.length === 0
      const selection = !isSelected
        ? normalizeTeamEmployeeSelection({
            teamIds: [...current.teamIds, ...(selectedService?.teamIds || [])],
            employeeIds: [...current.employeeIds, ...(selectedService?.employeeIds || [])],
            teams,
          })
        : { teamIds: current.teamIds, employeeIds: current.employeeIds }

      if (!isFirstService) {
        return {
          ...current,
          serviceTypeId: serviceTypeIds[0] ?? "",
          serviceTypeIds,
          serviceDocumentSettings,
          informativeTemplateId: primarySetting?.informativeTemplateId ?? "",
          certificateTemplateId: primarySetting?.certificateTemplateId ?? "",
          autoSendInformative: serviceDocumentSettings.some((setting) => Boolean(setting.informativeTemplateId)),
          generateCertificateRequest: serviceDocumentSettings.some((setting) => Boolean(setting.certificateTemplateId)),
          teamIds: selection.teamIds,
          employeeIds: selection.employeeIds,
        }
      }

      return {
        ...current,
        serviceTypeId,
        serviceTypeIds,
        serviceDocumentSettings,
        teamIds: selection.teamIds,
        employeeIds: selection.employeeIds,
        durationType: selectedService?.durationType ?? current.durationType,
        duration: selectedService?.defaultDuration ?? current.duration,
        informativeTemplateId: primarySetting?.informativeTemplateId ?? "",
        certificateTemplateId: primarySetting?.certificateTemplateId ?? "",
        autoSendInformative: serviceDocumentSettings.some((setting) => Boolean(setting.informativeTemplateId)),
        generateCertificateRequest: serviceDocumentSettings.some((setting) => Boolean(setting.certificateTemplateId)),
        value: current.createContract ? selectedService?.baseValue ?? current.value : 0,
      }
    })
  }

  const updateDocumentSetting = (
    serviceTypeId: string,
    field: "informativeTemplateId" | "certificateTemplateId",
    value: string,
  ) => {
    setFormData((current) => {
      const serviceDocumentSettings = current.serviceDocumentSettings.map((setting) =>
        setting.serviceTypeId === serviceTypeId ? { ...setting, [field]: value } : setting,
      )
      const primarySetting = serviceDocumentSettings.find((setting) => setting.serviceTypeId === current.serviceTypeIds[0])
      return {
        ...current,
        serviceDocumentSettings,
        informativeTemplateId: primarySetting?.informativeTemplateId ?? "",
        certificateTemplateId: primarySetting?.certificateTemplateId ?? "",
        autoSendInformative: serviceDocumentSettings.some((setting) => Boolean(setting.informativeTemplateId)),
        generateCertificateRequest: serviceDocumentSettings.some((setting) => Boolean(setting.certificateTemplateId)),
      }
    })
  }

  const resetForm = () => {
    if (isSubmitting) return
    onOpenChange(false)
  }

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && isSubmitting) return
    onOpenChange(newOpen)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    if (editingSchedule?.individualVisit && !editingSchedule.canExtendLastVisit && formData.durationType === "days" && formData.duration > 1) {
      toast.error("Para alterar vários dias, volte ao atendimento completo.")
      return
    }
    if (!isGroupEditing && formData.status === "not_completed" && !formData.nonCompletionReason?.trim()) { toast.error("Informe o motivo da não conclusão."); return }
    if (needsRescheduleReason && !rescheduleDateChanged) {
      toast.error("Escolha uma nova data ou horário para reagendar.")
      return
    }

    if (!formData.clientId || !clientById.has(formData.clientId)) {
      toast.error("Selecione um cliente válido para o agendamento.")
      return
    }
    if (formData.isEmergency && canEditDetails && !isRecurringSchedule) {
      if (!emergencyContractsQuery.data || emergencyContractsQuery.isError || emergencyContractsQuery.isFetching) {
        toast.error("Aguarde o carregamento dos contratos do cliente. Se necessário, tente novamente.")
        return
      }
      if (emergencyContractsQuery.data.requiresContract && !formData.emergencyContractId) {
        toast.error("Selecione o contrato vinculado ao agendamento emergencial.")
        return
      }
      if (formData.emergencyContractId && !emergencyContractsQuery.data.contracts.some(contract => contract.id === formData.emergencyContractId)) {
        toast.error("Selecione um contrato válido deste cliente para o emergencial.")
        return
      }
    }
    if (
      formData.serviceTypeIds.length === 0 ||
      formData.serviceTypeIds.some((serviceTypeId) => !serviceById.has(serviceTypeId))
    ) {
      toast.error("Selecione ao menos um serviço válido para o agendamento.")
      return
    }
    if (!isValidDateKey(formData.date)) {
      toast.error("Informe uma data válida para o agendamento.")
      return
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(formData.time)) {
      toast.error("Informe um horário válido entre 00:00 e 23:59.")
      return
    }
    let dailyVisits: Pick<SchedulingFormData, "multiDayDates" | "multiDayTimes" | "multiDayDurations"> = {}
    if (formData.durationType === "days" && formData.duration > 1) {
      const expanded = expandMultiDayEntries(
        multiDayDateValues(formData.date, entrySpans.length, formData.multiDayDates, entrySpans),
        multiDayTimeValues(formData.time, entrySpans.length, formData.multiDayTimes),
        multiDayDurationValues(entrySpans.length, formData.multiDayDurations),
        entrySpans,
      )
      const { multiDayDates: dates, multiDayTimes: times, multiDayDurations: durations } = expanded
      if (dates.length !== Math.ceil(formData.duration)) {
        toast.error("A duração de cada visita deve caber no total de dias do agendamento.")
        return
      }
      if (dates.some((date, index) => !isValidDateKey(date) || index > 0 && date <= dates[index - 1]!)) {
        toast.error("Selecione as datas dos demais dias em ordem crescente, sem repetição.")
        return
      }
      if (durations.some((minutes, index) => {
        const [hours, minute] = times[index].split(":").map(Number)
        return !Number.isInteger(minutes) || minutes <= 0 || hours * 60 + minute + minutes > 1440
      })) {
        toast.error("Revise a duração de cada dia. O atendimento deve terminar dentro da data selecionada.")
        return
      }
      dailyVisits = expanded
    }
    if (!Number.isFinite(formData.duration) || formData.duration <= 0) {
      toast.error("Informe uma duração maior que zero para o agendamento.")
      return
    }
    if (formData.createContract && (!Number.isFinite(formData.value) || formData.value <= 0)) {
      toast.error("Informe um valor maior que zero para gerar a cobrança no financeiro.")
      return
    }
    if (formData.createContract) {
      const total = Math.round(formData.value * 100)
      const entry = Math.round(formData.billingDownPaymentValue * 100)
      const count = formData.billingInstallmentsCount
      if (!Number.isSafeInteger(count) || count < 1) {
        toast.error("Informe uma quantidade inteira de parcelas maior que zero.")
        return
      }
      if (!Number.isFinite(entry) || entry < 0 || entry > total || (count === 1 && entry > 0 && entry !== total)) {
        toast.error("A entrada deve caber no valor total. Para uma única parcela, informe zero ou o valor total como entrada.")
        return
      }
      if (count - (entry > 0 ? 1 : 0) > total - entry) {
        toast.error("O saldo deve permitir ao menos R$ 0,01 por parcela restante.")
        return
      }
    }
    if (formData.createContract && !isValidDateKey(formData.billingDueDate)) {
      toast.error("Informe uma data de vencimento válida para gerar a cobrança no financeiro.")
      return
    }

    const serviceDocumentSettings = formData.serviceTypeIds.map((serviceTypeId) => {
      const setting = formData.serviceDocumentSettings.find((item) => item.serviceTypeId === serviceTypeId)
      return {
        serviceTypeId,
        informativeTemplateId: setting?.informativeTemplateId ?? "",
        certificateTemplateId: setting?.certificateTemplateId ?? "",
      }
    })
    const primarySetting = serviceDocumentSettings[0]

    const payload: SchedulingFormData = {
      ...formData,
      ...dailyVisits,
      status: needsRescheduleReason ? "rescheduled" : formData.status,
      serviceTypeId: formData.serviceTypeIds[0],
      serviceDocumentSettings,
      informativeTemplateId: primarySetting?.informativeTemplateId ?? "",
      certificateTemplateId: primarySetting?.certificateTemplateId ?? "",
      autoSendInformative: serviceDocumentSettings.some((setting) => Boolean(setting.informativeTemplateId)),
      generateCertificateRequest: serviceDocumentSettings.some((setting) => Boolean(setting.certificateTemplateId)),
    }
    if (needsRescheduleReason) {
      setPendingReschedule(payload)
      return
    }
    onSubmit(payload, !!editingSchedule)
  }

  const confirmReschedule = (event: React.FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (!pendingReschedule || isSubmitting) return
    const reasonError = getRescheduleReasonError(formData.rescheduleReason, formData.rescheduleNotes)
    if (reasonError) {
      toast.error(reasonError)
      return
    }
    onSubmit({
      ...pendingReschedule,
      rescheduleReason: formData.rescheduleReason,
      rescheduleNotes: formData.rescheduleNotes?.trim() ?? "",
    }, true)
    setPendingReschedule(null)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger className="hidden" />
      <DialogContent className="flex min-w-0 max-h-[90dvh] max-w-2xl flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl max-sm:left-0 max-sm:top-4 max-sm:h-[calc(100dvh-2rem)] max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0">
        <DialogHeader className="shrink-0 px-6 pb-3 pt-6 pr-12 text-left sm:text-left">
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>
        <form id="schedule-form" autoComplete="off" noValidate onSubmit={handleSubmit} className="min-h-0 min-w-0 w-full max-w-full flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-6 py-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <Badge variant={isRecurringSchedule ? "secondary" : "outline"} className="w-fit justify-center">
              {scheduleTypeLabel}
            </Badge>
            {isRecurringSchedule ? (
              <p className="max-w-md text-sm text-muted-foreground">
                Data, horário, duração, observações, equipes e funcionários avulsos podem ser alterados neste atendimento.
              </p>
            ) : null}
          </div>

          {isEditing && !isGroupEditing && (canManageStatus || canEditDetails) ? (
            <div className="space-y-2">
              <Label>Status manual</Label>
              <Select
                value={formData.status}
                onValueChange={(status) => setFormData((current) => ({ ...current, status: status as ScheduleManualStatus }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecione o status" />
                </SelectTrigger>
                <SelectContent>
                  {SCHEDULE_STATUS_OPTIONS.filter((option) => canManageStatus || option.value === "not_completed" || option.value === formData.status).map((option) => (
                    <SelectItem key={option.value} value={option.value} disabled={option.value === "partially_completed" || option.value === "awaiting_schedule" || (option.value === "not_completed" && !canEditDetails) || (option.value === "rescheduled" && (!canEditDetails || !["scheduled", "rescheduled", "awaiting_schedule", "not_completed", "partially_completed"].includes(editingSchedule?.status ?? "")))}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formData.status === "not_completed" ? <div className="space-y-2">
                <Label htmlFor="non-completion-reason">Motivo *</Label>
                <Textarea id="non-completion-reason" value={formData.nonCompletionReason ?? ""} maxLength={2000} onChange={(event) => setFormData((current) => ({ ...current, nonCompletionReason: event.target.value }))} />
              </div> : null}
            </div>
          ) : null}

          <fieldset disabled={!canEditDetails || isSubmitting} className="m-0 grid min-w-0 w-full max-w-full grid-cols-1 gap-5 border-0 p-0">
          {/* Client Selection */}
          <div className="space-y-2">
            <Label>Cliente *</Label>
            <Popover
              open={isRecurringSchedule ? false : clientPopoverOpen}
              onOpenChange={isRecurringSchedule ? undefined : setClientPopoverOpen}
            >
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  disabled={isRecurringSchedule}
                  className="w-full justify-between font-normal"
                >
                  {selectedClient ? selectedClient.companyName : (
                    <span className="text-muted-foreground">Buscar cliente...</span>
                  )}
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Buscar cliente..."
                    value={clientSearchTerm}
                    onValueChange={setClientSearchTerm}
                  />
                  <CommandList>
                    <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                    <CommandGroup>
                      {filteredClients.map((client) => (
                        <CommandItem
                          key={client.id}
                          value={client.companyName}
                          onSelect={() => {
                            setFormData((current) => ({ ...current, clientId: client.id, emergencyContractId: current.clientId === client.id ? current.emergencyContractId : "" }))
                            setClientPopoverOpen(false)
                          }}
                          className="cursor-pointer"
                        >
                          <span>{client.companyName}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {/* Service Type */}
          <div className="space-y-2">
            <Label>Serviços *</Label>
            <Popover open={servicesPopoverOpen} onOpenChange={setServicesPopoverOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="w-full justify-between font-normal">
                  <span className="text-muted-foreground">Buscar e adicionar serviços...</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Buscar serviço..."
                    value={serviceSearchTerm}
                    onValueChange={setServiceSearchTerm}
                  />
                  <CommandList>
                    <CommandEmpty>Nenhum serviço encontrado.</CommandEmpty>
                    <CommandGroup>
                      {filteredServices.map((service) => {
                        const selected = formData.serviceTypeIds.includes(service.id)
                        return (
                          <CommandItem
                            key={service.id}
                            value={service.id}
                            onSelect={() => toggleService(service.id)}
                            className="cursor-pointer"
                          >
                            <Check className={cn("mr-2 h-4 w-4", selected ? "opacity-100" : "opacity-0")} />
                            {service.name}
                          </CommandItem>
                        )
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {formData.serviceTypeIds.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {formData.serviceTypeIds.map((serviceTypeId) => (
                  <Badge key={serviceTypeId} variant="secondary" className="gap-1 pr-1">
                    {serviceById.get(serviceTypeId)?.name ?? serviceTypeId}
                    <button
                      type="button"
                      onClick={() => toggleService(serviceTypeId)}
                      className="rounded-sm p-0.5 hover:bg-muted-foreground/10"
                      aria-label={`Remover ${serviceById.get(serviceTypeId)?.name ?? "serviço"}`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          {/* Teams */}
          <div className="space-y-2">
            <Label>Equipes</Label>
            <Popover open={teamsPopoverOpen} onOpenChange={setTeamsPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-label="Buscar e adicionar equipes"
                  className="w-full justify-between font-normal"
                >
                  <span className="text-muted-foreground">Buscar e adicionar equipes...</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Buscar equipe..."
                    value={teamSearchTerm}
                    onValueChange={setTeamSearchTerm}
                  />
                  <CommandList>
                    <CommandEmpty>Nenhuma equipe encontrada.</CommandEmpty>
                    <CommandGroup>
                      {filteredTeams.map((team) => (
                        <CommandItem
                          key={team.id}
                          value={team.name}
                          onSelect={() => toggleTeam(team.id)}
                          className="cursor-pointer"
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              formData.teamIds.includes(team.id) ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <span
                            className="mr-2 h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: team.color }}
                            aria-hidden="true"
                          />
                          <span>{team.name}</span>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {formData.teamIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.teamIds.map(teamId => {
                  const team = teamById.get(teamId)
                  return team ? (
                    <Badge
                      key={teamId}
                      variant="secondary"
                      className="px-3 py-1 flex items-center gap-2 text-foreground/80"
                      style={{ backgroundColor: `${team.color}1A` }}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: team.color }}
                      />
                      <span>{team.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 shrink-0 rounded-full p-0 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        onClick={() => toggleTeam(teamId)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </Badge>
                  ) : null
                })}
              </div>
            )}
          </div>

          {/* Employees */}
          <div className="space-y-2">
            <Label>Funcionários Avulsos</Label>
            <Popover open={employeesPopoverOpen} onOpenChange={setEmployeesPopoverOpen}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  aria-label="Buscar e adicionar funcionários"
                  className="w-full justify-between font-normal"
                >
                  <span className="text-muted-foreground">Buscar e adicionar funcionários...</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] p-0" align="start">
                <Command>
                  <CommandInput
                    placeholder="Buscar funcionário..."
                    value={employeeSearchTerm}
                    onValueChange={setEmployeeSearchTerm}
                  />
                  <CommandList>
                    <CommandEmpty>Nenhum funcionário encontrado.</CommandEmpty>
                    <CommandGroup>
                      {filteredEmployees.map((emp) => (
                        <CommandItem
                          key={emp.id}
                          value={emp.name}
                          onSelect={() => toggleEmployee(emp.id)}
                          className="cursor-pointer"
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              formData.employeeIds.includes(emp.id) ? "opacity-100" : "opacity-0"
                            )}
                          />
                          <div className="flex flex-col">
                            <span>{emp.name}</span>
                            <span className="text-sm text-muted-foreground">{emp.role}</span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {formData.employeeIds.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.employeeIds.map(empId => {
                  const emp = employeeById.get(empId)
                  return emp ? (
                    <Badge key={empId} variant="outline" className="px-3 py-1 flex items-center gap-2">
                      <span>{emp.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 shrink-0 rounded-full p-0 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                        onClick={() => toggleEmployee(empId)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </Badge>
                  ) : null
                })}
              </div>
            )}
          </div>

          <section aria-label="Duração e datas do agendamento" className="space-y-6">
            <div className="grid min-w-0 grid-cols-2 items-end gap-3 sm:gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="schedule-duration-type" className="min-h-7 items-start sm:min-h-0">Tipo de Duração</Label>
                <Select
                  value={formData.durationType}
                  onValueChange={(value) => setFormData((current) => ({ ...current, durationType: value as ScheduleDurationType,
                    duration: editingSchedule?.individualVisit && !editingSchedule.canExtendLastVisit && value === "days" ? 1 : current.duration }))}
                >
                  <SelectTrigger id="schedule-duration-type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SCHEDULE_DURATION_TYPE_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex min-w-0 flex-col gap-2">
                <Label htmlFor="schedule-duration" className="min-h-7 items-start sm:min-h-0">Duração do agendamento</Label>
                <ScheduleDurationInput
                  id="schedule-duration"
                  unit={durationUnit}
                  value={formData.duration}
                  onValueChange={(duration) => setFormData((current) => ({ ...current, duration }))}
                  min={1}
                  max={editingSchedule?.individualVisit && !editingSchedule.canExtendLastVisit && formData.durationType === "days" ? 1 : undefined}
                  step={1}
                />
              </div>
            </div>
            <div className="space-y-6">
              <ScheduleDayRow day={1} date={formData.date} time={formData.time}
                duration={totalDays > 1 ? visitDuration(0, multiDayDurationValues(1, formData.multiDayDurations)[0]) : undefined}
                disabledDates={isEditing ? undefined : { dayOfWeek: [0, 6] }}
                onDateChange={(date) => setFormData((current) => ({ ...current, date: date ? toCivilDateKey(date) : "" }))}
                onTimeChange={(time) => setFormData((current) => ({ ...current, time }))} />
              <MultiDayDateFields
                firstDate={formData.date}
                firstTime={formData.time}
                totalDays={entrySpans.length}
                spans={entrySpans}
                dates={formData.multiDayDates}
                times={formData.multiDayTimes}
                durations={formData.multiDayDurations}
                onChange={(multiDayDates) => setFormData((current) => ({ ...current, multiDayDates }))}
                onTimesChange={(multiDayTimes) => setFormData((current) => ({ ...current, multiDayTimes }))}
                onDurationsChange={(multiDayDurations) => setFormData((current) => ({ ...current, multiDayDurations }))}
                visitDuration={visitDuration}
              />
            </div>
          </section>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea
              value={formData.notes}
              onChange={(e) => setFormData((current) => ({ ...current, notes: e.target.value }))}
              placeholder="Observações sobre o agendamento"
            />
          </div>

          {/* Create Contract Option */}
          {!(editingSchedule && editingSchedule.contractId && !editingSchedule.isManual) && (
            <div className="space-y-5">
              <div className="flex items-center space-x-2 p-3 bg-muted rounded-lg">
                <Checkbox
                  id="createContract"
                  checked={formData.createContract}
                  onCheckedChange={(checked) => {
                    setFormData((current) => {
                      const serviceType = serviceTypes.find((item) => item.id === current.serviceTypeId)
                      return {
                        ...current,
                        createContract: !!checked,
                        value: checked ? current.value || serviceType?.baseValue || 0 : 0,
                        billingDueDate: checked ? current.billingDueDate || current.date : "",
                        billingInstallmentsCount: checked ? current.billingInstallmentsCount : 1,
                        billingDownPaymentValue: checked ? current.billingDownPaymentValue : 0,
                      }
                    })
                  }}
                />
                <div className="flex flex-col">
                  <Label htmlFor="createContract" className="text-sm font-medium cursor-pointer">
                    Gerar cobrança no financeiro
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    As parcelas serão criadas na aba Extras do cliente
                  </p>
                </div>
              </div>

              {formData.createContract ? (
                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="schedule-billing-value">Valor (R$)</Label>
                    <CurrencyInput id="schedule-billing-value" value={Math.round(formData.value * 100)}
                      onChange={(cents) => setFormData((current) => ({ ...current, value: cents / 100 }))} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="schedule-billing-count">Qtd. de parcelas</Label>
                    <NumericInput id="schedule-billing-count" min={1} value={formData.billingInstallmentsCount}
                      onValueChange={(value) => setFormData((current) => ({ ...current, billingInstallmentsCount: value }))} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="schedule-billing-entry">Valor de entrada</Label>
                    <CurrencyInput id="schedule-billing-entry" value={Math.round(formData.billingDownPaymentValue * 100)}
                      onChange={(cents) => setFormData((current) => ({ ...current, billingDownPaymentValue: cents / 100 }))} />
                  </div>
                  <div className="space-y-2">
                    <Label>Data de vencimento</Label>
                    <DatePicker ariaLabel="Data de vencimento" value={parseCivilDate(formData.billingDueDate)}
                      onChange={(date) => setFormData((current) => ({ ...current, billingDueDate: date ? toCivilDateKey(date) : "" }))}
                      placeholder="Selecionar vencimento" />
                  </div>
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    A entrada, quando informada, conta como a primeira parcela. As demais vencem nos meses seguintes.
                  </p>
                </div>
              ) : null}

              <div className="flex items-center space-x-2 rounded-lg border border-amber-100 bg-amber-50 p-3 dark:border-amber-900/40 dark:bg-amber-950/30">
                <Checkbox
                  id="isEmergency"
                  checked={formData.isEmergency}
                  onCheckedChange={(checked) => setFormData((current) => ({ ...current, isEmergency: !!checked, emergencyContractId: checked ? current.emergencyContractId : "" }))}
                />
                <div className="flex flex-col">
                  <Label htmlFor="isEmergency" className="text-sm font-medium cursor-pointer">
                    Agendamento emergencial
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Marca o agendamento como prioritário/emergencial
                  </p>
                </div>
              </div>
            </div>
          )}

          {formData.isEmergency ? (
            <div className="min-w-0 max-w-full space-y-2">
              <Label htmlFor="emergency-contract">Contrato vinculado{emergencyContractsQuery.data?.requiresContract ? " *" : ""}</Label>
              <Select value={formData.emergencyContractId || "__none__"} onValueChange={value => setFormData(current => ({ ...current, emergencyContractId: value === "__none__" ? "" : value }))} disabled={!formData.clientId || emergencyContractsQuery.isPending}>
                <SelectTrigger id="emergency-contract" className="w-full min-w-0 max-w-full [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate" aria-required={emergencyContractsQuery.data?.requiresContract}>
                  <SelectValue placeholder="Selecione o contrato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">Selecione o contrato</SelectItem>
                  {emergencyContractsQuery.data?.contracts.map(contract => (
                    <SelectItem key={contract.id} value={contract.id}>
                      {contract.contractNumber} · {formatCivilDate(contract.startDate)} a {formatCivilDate(contract.endDate)}{contract.isActive ? " · Vigente" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {emergencyContractsQuery.isError ? <p className="text-sm text-destructive">Não foi possível carregar os contratos. <button type="button" className="underline" onClick={() => void emergencyContractsQuery.refetch()}>Tentar novamente</button></p> : null}
              {emergencyContractsQuery.data && !emergencyContractsQuery.data.requiresContract ? <p className="text-xs text-muted-foreground">Sem contrato vigente, o vínculo é opcional. Somente atendimentos concluídos e vinculados entram na contagem do contrato.</p> : null}
            </div>
          ) : null}

          <div className="space-y-2">
            <Label>Documentos por serviço</Label>
            <div className="w-0 min-w-full max-w-full overflow-x-auto overscroll-x-contain rounded-lg">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-[minmax(180px,1fr)_minmax(220px,1fr)_minmax(220px,1fr)] gap-3 bg-muted/70 px-4 py-3 text-sm font-medium">
                  <span>Serviço</span>
                  <span>Informativo</span>
                  <span>Certificado</span>
                </div>
                {formData.serviceTypeIds.map((serviceTypeId) => {
                  const service = serviceById.get(serviceTypeId)
                  const setting = formData.serviceDocumentSettings.find(
                    (item) => item.serviceTypeId === serviceTypeId,
                  )

                  return (
                    <div
                      key={serviceTypeId}
                      className="grid grid-cols-[minmax(180px,1fr)_minmax(220px,1fr)_minmax(220px,1fr)] items-center gap-3 border-t px-4 py-3"
                    >
                      <span className="text-sm font-medium">{service?.name || "Serviço"}</span>
                      <SearchableSelect
                        value={setting?.informativeTemplateId || NO_INFORMATIVE_TEMPLATE_VALUE}
                        onValueChange={(value) => updateDocumentSetting(
                          serviceTypeId,
                          "informativeTemplateId",
                          value === NO_INFORMATIVE_TEMPLATE_VALUE ? "" : value,
                        )}
                        options={[
                          { value: NO_INFORMATIVE_TEMPLATE_VALUE, label: "Sem informativo" },
                          ...activeInformativeTemplates.map((template) => ({
                            value: template.id,
                            label: template.name,
                          })),
                        ]}
                        placeholder="Sem informativo"
                        searchPlaceholder="Buscar informativo..."
                        emptyMessage="Nenhum informativo encontrado."
                        includeAll={false}
                        className="w-full"
                      />
                      <SearchableSelect
                        value={setting?.certificateTemplateId || NO_CERTIFICATE_TEMPLATE_VALUE}
                        onValueChange={(value) => updateDocumentSetting(
                          serviceTypeId,
                          "certificateTemplateId",
                          value === NO_CERTIFICATE_TEMPLATE_VALUE ? "" : value,
                        )}
                        options={[
                          { value: NO_CERTIFICATE_TEMPLATE_VALUE, label: "Sem certificado" },
                          ...activeCertificateTemplates.map((template) => ({
                            value: template.id,
                            label: template.name,
                          })),
                        ]}
                        placeholder="Sem certificado"
                        searchPlaceholder="Buscar certificado..."
                        emptyMessage="Nenhum certificado encontrado."
                        includeAll={false}
                        className="w-full"
                      />
                    </div>
                  )
                })}
                {formData.serviceTypeIds.length === 0 && (
                  <p className="border-t px-4 py-5 text-center text-sm text-muted-foreground">
                    Selecione ao menos um serviço para configurar os documentos.
                  </p>
                )}
              </div>
            </div>
          </div>
          </fieldset>

        </form>
        <DialogFooter className="shrink-0 px-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
          <Button type="button" variant="outline" onClick={resetForm} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button
            type="submit"
            form="schedule-form"
            className="bg-primary hover:bg-primary/90 text-primary-foreground"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Salvando..." : editingSchedule ? "Salvar" : "Agendar"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <Dialog open={open && Boolean(pendingReschedule)} onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSubmitting) setPendingReschedule(null)
      }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirmar reagendamento</DialogTitle>
            <DialogDescription>Informe o motivo para salvar a nova data ou horário. As observações são obrigatórias apenas em Outros.</DialogDescription>
          </DialogHeader>
          <form onSubmit={confirmReschedule} noValidate className="space-y-6">
            <RescheduleReasonFields
              showIcon={false}
              reason={formData.rescheduleReason ?? ""}
              notes={formData.rescheduleNotes ?? ""}
              onReasonChange={(rescheduleReason) => setFormData((current) => ({ ...current, rescheduleReason }))}
              onNotesChange={(rescheduleNotes) => setFormData((current) => ({ ...current, rescheduleNotes }))}
            />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => setPendingReschedule(null)}>Cancelar</Button>
              <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Salvando..." : "Salvar reagendamento"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Dialog>
  )
}
