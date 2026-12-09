"use client"

import React, { useEffect, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumericInput } from "@/components/ui/numeric-input"
import { Checkbox } from "@/components/ui/checkbox"
import { SearchableSelect } from "@/components/ui/searchable-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Plus, Trash2, Building2, MapPin, Save, Loader2, Users, CalendarClock, Copy, Eye, EyeOff, KeyRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { formatCNPJ, formatCPF, formatPhone, isValidCNPJ, isValidCPF, onlyDigits } from "@/lib/masks"
import { toast } from "sonner"
import {
  createClient,
  deleteClient,
  getClientFepamCredentials,
  getClientById,
  listClientTypeOptions,
  lookupClientCnpj,
  updateClient,
  type ClientPayload,
} from "@/lib/api/clients"
import { getApiErrorMessage } from "@/lib/api/errors"
import { normalizeClientCompanyName } from "@/lib/client-company-name"
import { useHasAnyPermission } from "@/hooks/use-permissions"
import { getColorFromClass } from "@/lib/utils"
import type { ClientAdditionalContact } from "@/lib/api/clients"

interface ClientFormProps {
  clientId?: string
  isEditing?: boolean
  returnTo?: string
}

type ClientUnitForm = {
  id?: string
  name?: string
  isPrimary?: boolean
  unitCount?: number
  address?: {
    street?: string
    number?: string
    complement?: string
    neighborhood?: string
    city?: string
    state?: string
    zipCode?: string
  }
}

type ClientFormIssue = {
  message: string
  label?: string
}

const BRAZILIAN_STATES = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"]

function hasText(value: string | undefined) {
  return Boolean(value?.trim())
}

function isValidEmail(value: string) {
  const email = value.trim()
  if (!email || !/^[\x00-\x7F]+$/.test(email)) return false

  const [localPart, domain, ...extraParts] = email.split("@")
  if (!localPart || !domain || extraParts.length > 0) return false
  if (localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) return false
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(localPart)) return false

  const labels = domain.split(".")
  if (labels.length < 2 || labels.at(-1)!.length < 2) return false
  return labels.every((label) => /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(label))
}

function isValidPhone(value: string) {
  const digits = onlyDigits(value)
  return digits.length === 10 || digits.length === 11
}

function formatIssueSummary(issues: ClientFormIssue[]) {
  const [first, ...remaining] = issues
  if (!first) return null

  const labels = remaining
    .map((issue) => issue.label ?? issue.message.replace(/\.$/, ""))
    .slice(0, 4)

  return {
    title: first.message,
    description: labels.length
      ? `Também revise: ${labels.join(", ")}${remaining.length > labels.length ? ` e mais ${remaining.length - labels.length} campo(s)` : ""}.`
      : undefined,
  }
}

function ContractSignerBadge() {
  return (
    <Badge className="bg-primary/10 text-primary hover:bg-primary/10">
      Assina o contrato
    </Badge>
  )
}

export function ClientForm({ clientId, isEditing = false, returnTo }: ClientFormProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const formBackHref = returnTo || "/clientes"
  const canDeleteClients = useHasAnyPermission(["clients_delete"])

  const clientQuery = useQuery({
    queryKey: ["client", clientId],
    queryFn: () => getClientById(clientId!),
    enabled: Boolean(clientId),
  })

  const fepamCredentialsQuery = useQuery({
    queryKey: ["client", clientId, "fepam-credentials"],
    queryFn: () => getClientFepamCredentials(clientId!),
    enabled: Boolean(clientId && isEditing),
  })

  const clientTypesQuery = useQuery({
    queryKey: ["client-types", "client-form"],
    queryFn: listClientTypeOptions,
  })

  const client = clientQuery.data?.data
  const clientTypes = clientTypesQuery.data?.data ?? []
  
  const [formData, setFormData] = useState({
    financialCode: "",
    companyName: normalizeClientCompanyName(client?.companyName || ""),
    cnpj: client?.cnpj || "",
    responsibleName: client?.responsibleName || "",
    responsibleCpf: client?.responsibleCpf || "",
    fepamCpf: "",
    fepamPassword: "",
    phone: client?.phone || "",
    email: client?.email || "",
    withoutContract: client?.withoutContract ?? false,
    clientTypeId: client?.clientTypeId || "",
    assessorName: "",
    assessorCpf: "",
    assessorEmail: "",
    assessorPhone: "",
    assessorReceivesNotifications: false,
    syndicName: "",
    syndicCpf: "",
    syndicEmail: "",
    syndicPhone: "",
    syndicReceivesNotifications: false,
    additionalAssessors: [] as ClientAdditionalContact[],
    subSyndics: [] as ClientAdditionalContact[],
    responsibleReceivesNotifications: false,
    copyNotificationsToOwner: false,
    preferredServiceWeekday: "",
    preferredServiceShift: "",
  })
  const [fepamVisibility, setFepamVisibility] = useState({ cpf: false, password: false })
  const selectedClientType = clientTypes.find((type) => type.id === formData.clientTypeId)
  const responsibleCpfRequired = selectedClientType?.name.trim().toLowerCase() !== "empresa"
  const contractSignerRole = selectedClientType?.contractSignerRole ?? "owner"
  const ownerSignsContract = !formData.withoutContract && contractSignerRole === "owner"
  const assessorSignsContract = !formData.withoutContract && contractSignerRole === "assessor"
  const syndicSignsContract = !formData.withoutContract && contractSignerRole === "syndic"

  const [units, setUnits] = useState<ClientUnitForm[]>(
    client?.units || [
      {
        id: "new-1",
        name: "Matriz",
        isPrimary: true,
        unitCount: 0,
        address: {
          street: "",
          number: "",
          complement: "",
          neighborhood: "",
          city: "",
          state: "",
          zipCode: "",
        },
      },
    ]
  )
  const [removeDialogOpen, setRemoveDialogOpen] = useState(false)

  const [cnpjLoading, setCnpjLoading] = useState(false)
  const [cnpjError, setCnpjError] = useState("")
  const cnpjLookedUpRef = React.useRef("")
  const cnpjLookupInFlightRef = React.useRef("")
  const currentCnpjRef = React.useRef("")

  const lookupCNPJ = async (cnpjDigits: string) => {
    if (
      cnpjDigits.length !== 14 ||
      cnpjDigits === cnpjLookedUpRef.current ||
      cnpjDigits === cnpjLookupInFlightRef.current
    ) {
      return
    }

    cnpjLookupInFlightRef.current = cnpjDigits
    setCnpjLoading(true)
    setCnpjError("")

    try {
      const response = await lookupClientCnpj(cnpjDigits)
      if (currentCnpjRef.current !== cnpjDigits) return

      const data = response.data
      cnpjLookedUpRef.current = cnpjDigits
      setFormData(prev => ({
        ...prev,
        companyName: normalizeClientCompanyName(prev.companyName || data.companyName || data.tradeName),
        responsibleName: prev.responsibleName || data.responsibleName,
        phone: prev.phone || (data.phone ? formatPhone(data.phone) : ""),
        email: prev.email || data.email,
      }))

      if (Object.values(data.address).some(Boolean)) {
        setUnits(prev => {
          if (prev.length === 0) return prev

          const updated = [...prev]
          const existingAddress = updated[0].address ?? {
            street: "",
            number: "",
            complement: "",
            neighborhood: "",
            city: "",
            state: "",
            zipCode: "",
          }

          updated[0] = {
            ...updated[0],
            address: {
              street: existingAddress.street || data.address.street,
              number: existingAddress.number || data.address.number,
              complement:
                existingAddress.complement || data.address.complement || "",
              neighborhood:
                existingAddress.neighborhood || data.address.neighborhood,
              city: existingAddress.city || data.address.city,
              state: existingAddress.state || data.address.state,
              zipCode:
                existingAddress.zipCode ||
                (data.address.zipCode ? formatCEP(data.address.zipCode) : ""),
            },
          }
          return updated
        })
      }
    } catch (error) {
      if (currentCnpjRef.current === cnpjDigits) {
        cnpjLookedUpRef.current = ""
        setCnpjError(
          getApiErrorMessage(
            error,
            "Não foi possível consultar o CNPJ. Tente novamente.",
          ),
        )
      }
    } finally {
      if (cnpjLookupInFlightRef.current === cnpjDigits) {
        cnpjLookupInFlightRef.current = ""
        setCnpjLoading(false)
      }
    }
  }

  const [cepLoading, setCepLoading] = useState<number | null>(null)

  useEffect(() => {
    const loadedClient = clientQuery.data?.data
    if (!loadedClient) return

    setFormData((prev) => ({
      financialCode: loadedClient.financialCode || "",
      companyName: normalizeClientCompanyName(loadedClient.companyName || ""),
      cnpj: formatCNPJ(loadedClient.cnpj || ""),
      responsibleName: loadedClient.responsibleName || "",
      responsibleCpf: formatCPF(loadedClient.responsibleCpf || ""),
      fepamCpf: prev.fepamCpf,
      fepamPassword: prev.fepamPassword,
      phone: formatPhone(loadedClient.phone || ""),
      email: loadedClient.email || "",
      withoutContract: loadedClient.withoutContract ?? false,
      clientTypeId: loadedClient.clientTypeId || "",
      assessorName: loadedClient.assessor?.name || "",
      assessorCpf: formatCPF(loadedClient.assessor?.cpf || ""),
      assessorEmail: loadedClient.assessor?.email || "",
      assessorPhone: formatPhone(loadedClient.assessor?.phone || ""),
      assessorReceivesNotifications: Boolean(loadedClient.assessor?.receivesNotifications),
      syndicName: loadedClient.syndic?.name || "",
      syndicCpf: formatCPF(loadedClient.syndic?.cpf || ""),
      syndicEmail: loadedClient.syndic?.email || "",
      syndicPhone: formatPhone(loadedClient.syndic?.phone || ""),
      syndicReceivesNotifications: Boolean(loadedClient.syndic?.receivesNotifications),
      additionalAssessors: loadedClient.additionalAssessors ?? [],
      subSyndics: loadedClient.subSyndics ?? [],
      responsibleReceivesNotifications: Boolean(loadedClient.responsibleReceivesNotifications ?? true),
      copyNotificationsToOwner: Boolean(loadedClient.copyNotificationsToOwner),
      preferredServiceWeekday:
        loadedClient.preferredServiceWeekday === null || loadedClient.preferredServiceWeekday === undefined
          ? ""
          : String(loadedClient.preferredServiceWeekday),
      preferredServiceShift: loadedClient.preferredServiceShift || "",
    }))

    setUnits(
      loadedClient.units?.length
        ? loadedClient.units.map((unit) => ({
            id: unit.id,
            name: unit.name,
            isPrimary: unit.isPrimary,
            unitCount: unit.unitCount,
            address: {
              street: unit.address?.street || "",
              number: unit.address?.number || "",
              complement: unit.address?.complement || "",
              neighborhood: unit.address?.neighborhood || "",
              city: unit.address?.city || "",
              state: unit.address?.state || "",
              zipCode: unit.address?.zipCode || "",
            },
          }))
        : [
            {
              id: "new-1",
              name: "Matriz",
              isPrimary: true,
              unitCount: 0,
              address: {
                street: "",
                number: "",
                complement: "",
                neighborhood: "",
                city: "",
                state: "",
                zipCode: "",
              },
            },
          ],
    )
  }, [clientQuery.data])

  useEffect(() => {
    const credentials = fepamCredentialsQuery.data?.data
    if (!credentials) return

    setFormData((prev) => ({
      ...prev,
      fepamCpf: formatCPF(credentials.fepamCpf || ""),
      fepamPassword: credentials.fepamPassword || "",
    }))
  }, [fepamCredentialsQuery.data])

  const lookupCEP = async (cepDigits: string, unitIndex: number) => {
    if (cepDigits.length !== 8) return
    setCepLoading(unitIndex)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`)
      if (!res.ok) throw new Error()
      const data = await res.json()
      if (data.erro) throw new Error()
      handleUnitChange(unitIndex, "address.street", data.logradouro || "")
      handleUnitChange(unitIndex, "address.neighborhood", data.bairro || "")
      handleUnitChange(unitIndex, "address.city", data.localidade || "")
      handleUnitChange(unitIndex, "address.state", data.uf || "")
      if (data.complemento) handleUnitChange(unitIndex, "address.complement", data.complemento)
    } catch {
      // CEP não encontrado - silencioso
    } finally {
      setCepLoading(null)
    }
  }

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }

  const subSyndic = formData.subSyndics[0]
  const handleSubSyndicChange = (field: keyof Omit<ClientAdditionalContact, "id">, value: string | boolean) => {
    setFormData((current) => ({
      ...current,
      subSyndics: [{
        ...(current.subSyndics[0] ?? { id: crypto.randomUUID(), name: "", cpf: "", email: "", phone: "", receivesNotifications: false }),
        [field]: value,
      }, ...current.subSyndics.slice(1)],
    }))
  }

  const handleCopyResponsibleToSyndic = () => {
    setFormData(prev => ({
      ...prev,
      syndicName: prev.responsibleName,
      syndicEmail: prev.email,
      syndicPhone: prev.phone,
      syndicCpf: prev.responsibleCpf,
    }))
    toast.success("Dados do responsável copiados para o síndico.")
  }

  const handleUnitChange = (index: number, field: string, value: string | boolean | number) => {
    setUnits(prev => {
      const updated = [...prev]
      if (field.startsWith("address.")) {
        const addressField = field.replace("address.", "")
        updated[index] = {
          ...updated[index],
          address: {
            ...updated[index].address!,
            [addressField]: value,
          },
        }
      } else if (field === "unitCount") {
        updated[index] = { ...updated[index], unitCount: parseInt(String(value)) || 0 }
      } else {
        updated[index] = { ...updated[index], [field]: value }
      }
      return updated
    })
  }

  const addUnit = () => {
    const filialIndex = units.length // Matriz é index 0, então Filial começa em 1
    setUnits(prev => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        name: `Filial ${filialIndex}`,
        isPrimary: false,
        unitCount: 0,
        address: {
          street: "",
          number: "",
          complement: "",
          neighborhood: "",
          city: "",
          state: "",
          zipCode: "",
        },
      },
    ])
  }

  const removeUnit = (index: number) => {
    if (units.length > 1) {
      setUnits(prev => prev.filter((_, i) => i !== index))
    }
  }

  const formatCEP = (value: string) => {
    const numbers = value.replace(/\D/g, "")
    return numbers.replace(/^(\d{5})(\d)/, "$1-$2").slice(0, 9)
  }

  const validateUnit = (unit: ClientUnitForm | undefined, index: number): ClientFormIssue[] => {
    const issues: ClientFormIssue[] = []
    const unitLabel = index === 0 ? "matriz" : `filial ${index}`
    const labelSuffix = index === 0 ? "da matriz" : `da filial ${index}`

    if (!unit) {
      issues.push({ message: `Informe os dados ${labelSuffix}.`, label: `Dados ${labelSuffix}` })
      return issues
    }

    if (index > 0 && !hasText(unit.name)) {
      issues.push({ message: `Informe o nome ${labelSuffix}.`, label: `Nome ${labelSuffix}` })
    }

    if (Number(unit.unitCount) < 1) {
      issues.push({ message: `Informe a quantidade de unidades ${labelSuffix}.`, label: `Unidades ${labelSuffix}` })
    }

    const zipCode = unit.address?.zipCode ?? ""
    if (!hasText(zipCode)) {
      issues.push({ message: `Informe o CEP ${labelSuffix}.`, label: `CEP ${labelSuffix}` })
    } else if (onlyDigits(zipCode).length !== 8) {
      issues.push({ message: `Informe um CEP válido para a ${unitLabel}.`, label: `CEP ${labelSuffix}` })
    }

    if (!hasText(unit.address?.street)) {
      issues.push({ message: `Informe o logradouro ${labelSuffix}.`, label: `Logradouro ${labelSuffix}` })
    }

    if (!hasText(unit.address?.number)) {
      issues.push({ message: `Informe o número ${labelSuffix}.`, label: `Número ${labelSuffix}` })
    }

    if (!hasText(unit.address?.neighborhood)) {
      issues.push({ message: `Informe o bairro ${labelSuffix}.`, label: `Bairro ${labelSuffix}` })
    }

    if (!hasText(unit.address?.city)) {
      issues.push({ message: `Informe a cidade ${labelSuffix}.`, label: `Cidade ${labelSuffix}` })
    }

    const state = unit.address?.state ?? ""
    if (!hasText(state)) {
      issues.push({ message: `Selecione o estado ${labelSuffix}.`, label: `Estado ${labelSuffix}` })
    } else if (!BRAZILIAN_STATES.includes(state)) {
      issues.push({ message: `Selecione um estado válido para a ${unitLabel}.`, label: `Estado ${labelSuffix}` })
    }

    return issues
  }

  const validateClientForm = (): ClientFormIssue[] => {
    const issues: ClientFormIssue[] = []

    if (!isEditing && !formData.withoutContract && formData.financialCode && (
      !/^\d+$/.test(formData.financialCode) ||
      !Number.isSafeInteger(Number(formData.financialCode)) ||
      Number(formData.financialCode) < 1
    )) {
      issues.push({ message: "Informe um código válido, com um número inteiro maior que zero.", label: "Código" })
    }

    if (!hasText(formData.cnpj)) {
      issues.push({ message: "Informe o CNPJ.", label: "CNPJ" })
    } else if (!isValidCNPJ(formData.cnpj)) {
      issues.push({ message: "Informe um CNPJ válido.", label: "CNPJ" })
    }

    if (!hasText(formData.companyName)) {
      issues.push({ message: "Informe a razão social.", label: "Razão social" })
    }

    if (!hasText(formData.clientTypeId)) {
      issues.push({ message: "Selecione o tipo de cliente.", label: "Tipo de cliente" })
    } else if (clientTypes.length > 0 && !selectedClientType) {
      issues.push({ message: "Selecione um tipo de cliente válido.", label: "Tipo de cliente" })
    }

    if (!hasText(formData.responsibleName)) {
      issues.push({ message: "Informe o nome do responsável.", label: "Nome do responsável" })
    }

    if (!hasText(formData.phone)) {
      issues.push({ message: "Informe o telefone do cliente.", label: "Telefone" })
    } else if (!isValidPhone(formData.phone)) {
      issues.push({ message: "Informe um telefone válido para o cliente.", label: "Telefone" })
    }

    if (responsibleCpfRequired && !hasText(formData.responsibleCpf)) {
      issues.push({ message: "Informe o CPF do responsável.", label: "CPF do responsável" })
    } else if (hasText(formData.responsibleCpf) && !isValidCPF(formData.responsibleCpf)) {
      issues.push({ message: "Informe um CPF válido para o responsável.", label: "CPF do responsável" })
    }

    if (hasText(formData.fepamCpf) && !isValidCPF(formData.fepamCpf)) {
      issues.push({ message: "Informe um CPF FEPAM válido.", label: "CPF FEPAM" })
    }

    if (!hasText(formData.email)) {
      issues.push({ message: "Informe o e-mail do cliente.", label: "E-mail" })
    } else if (!isValidEmail(formData.email)) {
      issues.push({ message: "Informe um e-mail válido para o cliente.", label: "E-mail" })
    }

    issues.push(...validateUnit(units[0], 0))

    if (assessorSignsContract) {
      if (!hasText(formData.assessorName)) {
        issues.push({ message: "Informe o nome do assessor que assina o contrato.", label: "Nome do assessor" })
      }
      if (!hasText(formData.assessorEmail)) {
        issues.push({ message: "Informe o e-mail do assessor que assina o contrato.", label: "E-mail do assessor" })
      }
      if (!hasText(formData.assessorPhone)) {
        issues.push({ message: "Informe o telefone do assessor que assina o contrato.", label: "Telefone do assessor" })
      }
    } else if (formData.assessorReceivesNotifications) {
      if (!hasText(formData.assessorName)) {
        issues.push({ message: "Informe o nome do assessor para receber notificações.", label: "Nome do assessor" })
      }
      if (!hasText(formData.assessorPhone)) {
        issues.push({ message: "Informe o telefone do assessor para receber notificações.", label: "Telefone do assessor" })
      }
    } else if (hasText(formData.assessorName) && !hasText(formData.assessorPhone)) {
      issues.push({ message: "Informe o telefone do assessor.", label: "Telefone do assessor" })
    }

    if (hasText(formData.assessorEmail) && !isValidEmail(formData.assessorEmail)) {
      issues.push({ message: "Informe um e-mail válido para o assessor.", label: "E-mail do assessor" })
    }

    if (hasText(formData.assessorPhone) && !isValidPhone(formData.assessorPhone)) {
      issues.push({ message: "Informe um telefone válido para o assessor.", label: "Telefone do assessor" })
    }

    if (hasText(formData.assessorCpf) && !isValidCPF(formData.assessorCpf)) {
      issues.push({ message: "Informe um CPF válido para o assessor.", label: "CPF do assessor" })
    }

    const hasSyndic = Boolean(
      formData.syndicName.trim() ||
      formData.syndicCpf.trim() ||
      formData.syndicEmail.trim() ||
      formData.syndicPhone.trim() ||
      formData.syndicReceivesNotifications,
    )

    if (syndicSignsContract) {
      if (!hasText(formData.syndicName)) {
        issues.push({ message: "Informe o nome do síndico que assina o contrato.", label: "Nome do síndico" })
      }
      if (!hasText(formData.syndicCpf)) {
        issues.push({ message: "Informe o CPF do síndico que assina o contrato.", label: "CPF do síndico" })
      }
      if (!hasText(formData.syndicEmail)) {
        issues.push({ message: "Informe o e-mail do síndico que assina o contrato.", label: "E-mail do síndico" })
      }
      if (!hasText(formData.syndicPhone)) {
        issues.push({ message: "Informe o telefone do síndico que assina o contrato.", label: "Telefone do síndico" })
      }
    } else if (formData.syndicReceivesNotifications) {
      if (!hasText(formData.syndicName)) {
        issues.push({ message: "Informe o nome do síndico para receber notificações.", label: "Nome do síndico" })
      }
      if (!hasText(formData.syndicPhone)) {
        issues.push({ message: "Informe o telefone do síndico para receber notificações.", label: "Telefone do síndico" })
      }
    }

    if (hasText(formData.syndicEmail) && !isValidEmail(formData.syndicEmail)) {
      issues.push({ message: "Informe um e-mail válido para o síndico.", label: "E-mail do síndico" })
    }

    if (hasText(formData.syndicPhone) && !isValidPhone(formData.syndicPhone)) {
      issues.push({ message: "Informe um telefone válido para o síndico.", label: "Telefone do síndico" })
    }

    if (hasSyndic && !syndicSignsContract && !hasText(formData.syndicCpf)) {
      issues.push({ message: "Informe o CPF do síndico.", label: "CPF do síndico" })
    } else if (hasText(formData.syndicCpf) && !isValidCPF(formData.syndicCpf)) {
      issues.push({ message: "Informe um CPF válido para o síndico.", label: "CPF do síndico" })
    }

    const additionalContacts = [...formData.additionalAssessors, ...formData.subSyndics]
    additionalContacts.forEach((contact) => {
      const isSubSyndic = formData.subSyndics.includes(contact)
      if ((!isSubSyndic || contact.receivesNotifications) && (!hasText(contact.name) || !hasText(contact.phone))) {
        issues.push({ message: isSubSyndic ? "Informe nome e telefone do subsíndico para receber notificações." : "Informe nome e telefone dos contatos adicionais." })
      }
      if (hasText(contact.phone) && !isValidPhone(contact.phone)) issues.push({ message: "Informe um telefone válido para o contato adicional." })
      if (hasText(contact.email) && !isValidEmail(contact.email)) issues.push({ message: "Informe um e-mail válido para o contato adicional." })
      if (hasText(contact.cpf) && !isValidCPF(contact.cpf)) issues.push({ message: "Informe um CPF válido para o contato adicional." })
    })
    if (formData.subSyndics.length > 1) {
      issues.push({ message: "Este cadastro contém mais de um subsíndico. Regularize os contatos existentes antes de salvar; nenhum dado foi removido." })
    }
    if (!formData.responsibleReceivesNotifications && !formData.assessorReceivesNotifications && !formData.syndicReceivesNotifications && !additionalContacts.some((contact) => contact.receivesNotifications)) {
      issues.push({ message: "Selecione ao menos um contato para receber notificações.", label: "Contato para notificações" })
    }

    if (formData.preferredServiceWeekday !== "") {
      const weekday = Number(formData.preferredServiceWeekday)
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
        issues.push({ message: "Selecione um melhor dia de atendimento válido.", label: "Melhor dia para atendimento" })
      }
    }

    if (formData.preferredServiceShift && !["morning", "afternoon"].includes(formData.preferredServiceShift)) {
      issues.push({ message: "Selecione um melhor turno válido.", label: "Melhor turno" })
    }

    units.slice(1).forEach((unit, i) => {
      issues.push(...validateUnit(unit, i + 1))
    })

    const primaryCount = units.filter((unit) => unit.isPrimary).length
    if (primaryCount !== 1) {
      issues.push({ message: "Defina exatamente uma matriz para o cliente.", label: "Matriz" })
    }

    return issues
  }

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: ClientPayload = {
        ...(!isEditing && !formData.withoutContract && formData.financialCode.trim()
          ? { financialCode: formData.financialCode.trim() }
          : {}),
        companyName: normalizeClientCompanyName(formData.companyName.trim()),
        cnpj: formData.cnpj.trim(),
        responsibleName: formData.responsibleName.trim(),
        responsibleCpf: formData.responsibleCpf.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
        withoutContract: formData.withoutContract,
        clientTypeId: formData.clientTypeId,
        assessorName: formData.assessorName.trim(),
        assessorCpf: formData.assessorCpf.trim(),
        assessorEmail: formData.assessorEmail.trim(),
        assessorPhone: formData.assessorPhone.trim(),
        assessorReceivesNotifications: formData.assessorReceivesNotifications,
        syndicName: formData.syndicName.trim(),
        syndicCpf: formData.syndicCpf.trim(),
        syndicEmail: formData.syndicEmail.trim(),
        syndicPhone: formData.syndicPhone.trim(),
        syndicReceivesNotifications: formData.syndicReceivesNotifications,
        additionalAssessors: formData.additionalAssessors,
        subSyndics: formData.subSyndics,
        responsibleReceivesNotifications: formData.responsibleReceivesNotifications,
        copyNotificationsToOwner: formData.copyNotificationsToOwner,
        preferredServiceWeekday: formData.preferredServiceWeekday === "" ? null : Number(formData.preferredServiceWeekday),
        preferredServiceShift: formData.preferredServiceShift as "" | "morning" | "afternoon",
        units: units.map((unit, index) => ({
          id: typeof unit.id === "string" ? unit.id : undefined,
          name: unit.name || (index === 0 ? "Matriz" : `Filial ${index}`),
          isPrimary: Boolean(unit.isPrimary),
          unitCount: Number(unit.unitCount) || 0,
          address: {
            street: unit.address?.street || "",
            number: unit.address?.number || "",
            complement: unit.address?.complement || "",
            neighborhood: unit.address?.neighborhood || "",
            city: unit.address?.city || "",
            state: unit.address?.state || "",
            zipCode: unit.address?.zipCode || "",
          },
        })),
      }

      if (!isEditing || fepamCredentialsQuery.isSuccess) {
        payload.fepamCpf = formData.fepamCpf.trim()
        payload.fepamPassword = formData.fepamPassword
      }

      if (clientId) {
        return updateClient(clientId, payload)
      }

      return createClient(payload)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["clients"] })
      if (clientId) {
        await queryClient.invalidateQueries({ queryKey: ["client", clientId] })
      }
      toast.success(isEditing ? "Cliente atualizado." : "Cliente criado.", {
        description: "Os dados foram salvos com sucesso.",
      })
      router.push(formBackHref)
    },
    onError: (error: any) => {
      toast.error(getApiErrorMessage(error, "Não foi possível salvar o cliente."))
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteClient(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["clients"] }),
        queryClient.invalidateQueries({ queryKey: ["contracts"] }),
        queryClient.invalidateQueries({ queryKey: ["schedules"] }),
        queryClient.invalidateQueries({ queryKey: ["certificates"] }),
        queryClient.invalidateQueries({ queryKey: ["analytics"] }),
      ])
      toast.success("Cliente excluído.", {
        description: "Agendamentos, contratos, anexos, informativos e certificados vinculados também foram removidos.",
      })
      router.push("/clientes")
    },
    onError: (error: any) => {
      toast.error(getApiErrorMessage(error, "Não foi possível remover o cliente."))
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (saveMutation.isPending) return

    if (cnpjLoading || cepLoading !== null) {
      toast.warning("Aguarde a busca automática terminar antes de salvar.")
      return
    }

    const issues = validateClientForm()
    if (issues.length > 0) {
      if (!hasText(formData.cnpj)) {
        setCnpjError("Informe o CNPJ")
      } else if (!isValidCNPJ(formData.cnpj)) {
        setCnpjError("Informe um CNPJ válido")
      }

      const summary = formatIssueSummary(issues)
      if (summary) {
        toast.error(summary.title, {
          description: summary.description,
        })
      }
      return
    }

    setCnpjError("")
    saveMutation.mutate()
  }

  return (
    <form autoComplete="off" noValidate onSubmit={handleSubmit} className="space-y-6">
      {/* Client Data */}
      <Card className="p-6">
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Building2 className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">Dados do Cliente</h3>
          {ownerSignsContract ? <ContractSignerBadge /> : null}
        </div>

        <div className="space-y-5">
          {/* Linha 1: CNPJ + Razão Social + Código */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[220px] shrink-0">
              <Label htmlFor="cnpj">CNPJ *</Label>
              <div className="relative">
                <Input
                  id="cnpj"
                  value={formData.cnpj}
                  onChange={(e) => {
                    const formatted = formatCNPJ(e.target.value)
                    handleInputChange("cnpj", formatted)
                    setCnpjError("")
                    const digits = formatted.replace(/\D/g, "")
                    currentCnpjRef.current = digits
                    if (digits !== cnpjLookedUpRef.current) {
                      cnpjLookedUpRef.current = ""
                    }
                    if (digits.length === 14) {
                      if (isValidCNPJ(formatted)) {
                        void lookupCNPJ(digits)
                      } else {
                        setCnpjError("Informe um CNPJ válido")
                      }
                    }
                  }}
                  onBlur={() => {
                    const digits = formData.cnpj.replace(/\D/g, "")
                    currentCnpjRef.current = digits
                    if (digits.length === 14 && isValidCNPJ(formData.cnpj)) {
                      void lookupCNPJ(digits)
                    }
                  }}
                  placeholder="00.000.000/0000-00"
                  required
                />
                {cnpjLoading && (
                  <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
                )}
              </div>
              {cnpjError && <p className="text-xs text-destructive">{cnpjError}</p>}
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="companyName">Razão Social *</Label>
              <Input
                id="companyName"
                value={formData.companyName}
                onChange={(e) => handleInputChange("companyName", normalizeClientCompanyName(e.target.value))}
                placeholder={cnpjLoading ? "Buscando..." : "Nome completo da empresa"}
                disabled={cnpjLoading}
                required
              />
            </div>
            {!isEditing && (
              <div className="space-y-2 md:w-[160px] shrink-0">
                <Label htmlFor="financialCode">Código</Label>
                <Input
                  id="financialCode"
                  type="tel"
                  inputMode="numeric"
                  value={formData.financialCode}
                  onChange={(e) => handleInputChange("financialCode", onlyDigits(e.target.value))}
                  placeholder="Automático"
                  disabled={formData.withoutContract}
                  aria-describedby="financialCodeHelp"
                />
                <p id="financialCodeHelp" className="text-xs text-muted-foreground">
                  {formData.withoutContract ? "Clientes sem contrato não recebem código." : "Deixe vazio para gerar automaticamente."}
                </p>
              </div>
            )}
          </div>

          {/* Linha 2: Tipo + Responsável */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[220px] shrink-0">
              <Label htmlFor="clientType">Tipo de Cliente *</Label>
              <SearchableSelect
                id="clientType"
                value={formData.clientTypeId}
                onValueChange={(value) => handleInputChange("clientTypeId", value)}
                options={clientTypes.map((type) => ({
                  value: type.id,
                  label: type.name,
                  icon: (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: getColorFromClass(type.color) }}
                    />
                  ),
                }))}
                placeholder="Selecione o tipo"
                searchPlaceholder="Buscar tipo de cliente..."
                emptyMessage="Nenhum tipo de cliente encontrado."
                includeAll={false}
                className="w-full"
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="responsibleName">Nome do Responsável *</Label>
              <Input
                id="responsibleName"
                value={formData.responsibleName}
                onChange={(e) => handleInputChange("responsibleName", e.target.value)}
                placeholder="Nome do síndico ou responsável"
                required
              />
            </div>
          </div>

          {/* Linha 3: Telefone + CPF */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[220px] shrink-0">
              <Label htmlFor="phone">Telefone *</Label>
              <Input
                id="phone"
                value={formData.phone}
                onChange={(e) => handleInputChange("phone", formatPhone(e.target.value))}
                placeholder={cnpjLoading ? "Buscando..." : "(00) 00000-0000"}
                disabled={cnpjLoading}
                required
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="responsibleCpf">CPF do Responsável{responsibleCpfRequired ? " *" : " (opcional)"}</Label>
              <Input
                id="responsibleCpf"
                value={formData.responsibleCpf}
                onChange={(e) => handleInputChange("responsibleCpf", formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                required
              />
            </div>
          </div>

          {/* Linha 4: Unidades + E-mail */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[220px] shrink-0">
              <Label htmlFor="primaryUnitCount">Unidades *</Label>
              <NumericInput
                id="primaryUnitCount"
                value={units[0]?.unitCount ?? ""}
                onValueChange={(value) => handleUnitChange(0, "unitCount", value)}
                placeholder="Número de unidades"
                min={1}
                required
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="email">E-mail *</Label>
              <Input
                id="email"
                type="email" autoComplete="off"
                value={formData.email}
                onChange={(e) => handleInputChange("email", e.target.value)}
                placeholder={cnpjLoading ? "Buscando..." : "email@empresa.com.br"}
                disabled={cnpjLoading}
                required
              />
            </div>
          </div>

          <label className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-primary/5 p-4 md:max-w-[520px]">
            <Checkbox
              className="mt-0.5 cursor-pointer bg-white"
              checked={formData.responsibleReceivesNotifications}
              onCheckedChange={(checked) => handleInputChange("responsibleReceivesNotifications", checked === true)}
            />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-foreground">Receber notificações do sistema</span>
              <span className="block text-sm text-muted-foreground">
                O responsável receberá avisos, informativos e atualizações deste cliente.
              </span>
            </span>
          </label>
          <label className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-blue-50 p-4 dark:bg-blue-950/30 md:max-w-[520px]">
            <Checkbox className="mt-0.5 cursor-pointer bg-background" disabled={client?.hasActiveContract === true} checked={formData.withoutContract} onCheckedChange={(checked) => handleInputChange("withoutContract", checked === true)} />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-foreground">Cliente sem contrato</span>
              <span className="block text-sm text-muted-foreground">Cadastro para serviços avulsos.</span>
            </span>
          </label>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">Dados FEPAM</h3>
        </div>

        <div className="flex flex-col gap-3 md:flex-row">
          <div className="space-y-2 md:w-[220px] shrink-0">
            <Label htmlFor="fepamCpf">CPF</Label>
            <div className="relative">
              <Input
                id="fepamCpf"
                type={fepamVisibility.cpf ? "text" : "password"}
                value={formData.fepamCpf}
                onChange={(e) => handleInputChange("fepamCpf", formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="pr-10"
                autoComplete="off"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                onClick={() => setFepamVisibility((current) => ({ ...current, cpf: !current.cpf }))}
                aria-label={fepamVisibility.cpf ? "Ocultar CPF FEPAM" : "Mostrar CPF FEPAM"}
              >
                {fepamVisibility.cpf ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>

          <div className="space-y-2 md:w-[320px]">
            <Label htmlFor="fepamPassword">Senha</Label>
            <div className="relative">
              <Input
                id="fepamPassword"
                type={fepamVisibility.password ? "text" : "password"}
                value={formData.fepamPassword}
                onChange={(e) => handleInputChange("fepamPassword", e.target.value)}
                placeholder="Senha de acesso"
                className="pr-10"
                autoComplete="new-password"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                onClick={() => setFepamVisibility((current) => ({ ...current, password: !current.password }))}
                aria-label={fepamVisibility.password ? "Ocultar senha FEPAM" : "Mostrar senha FEPAM"}
              >
                {fepamVisibility.password ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <div className="mb-6 flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-primary" />
          <h3 className="text-lg font-semibold">Preferência de atendimento</h3>
        </div>

        <div className="flex flex-col gap-3 md:flex-row">
          <div className="space-y-2 md:w-[220px]">
            <Label>Melhor dia para atendimento</Label>
            <Select
              value={formData.preferredServiceWeekday || "none"}
              onValueChange={(value) => handleInputChange("preferredServiceWeekday", value === "none" ? "" : value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Fluxo automático" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Fluxo automático</SelectItem>
                <SelectItem value="1">Segunda-feira</SelectItem>
                <SelectItem value="2">Terça-feira</SelectItem>
                <SelectItem value="3">Quarta-feira</SelectItem>
                <SelectItem value="4">Quinta-feira</SelectItem>
                <SelectItem value="5">Sexta-feira</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2 md:w-[220px]">
            <Label>Melhor turno</Label>
            <Select
              value={formData.preferredServiceShift || "none"}
              onValueChange={(value) => handleInputChange("preferredServiceShift", value === "none" ? "" : value)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Fluxo automático" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Fluxo automático</SelectItem>
                <SelectItem value="morning">Manhã</SelectItem>
                <SelectItem value="afternoon">Tarde</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      {[null, ...formData.additionalAssessors].map((contact, index) => {
        const signsContract = !contact && assessorSignsContract
        const requiresContact = Boolean(contact) || signsContract
        const fieldId = (field: string) => contact ? `assessor-${contact.id}-${field}` : `assessor${field[0].toUpperCase()}${field.slice(1)}`
        const updateContact = (field: keyof Omit<ClientAdditionalContact, "id">, value: string | boolean) => {
          if (!contact) {
            handleInputChange(`assessor${field[0].toUpperCase()}${field.slice(1)}`, value)
            return
          }
          setFormData((current) => ({ ...current, additionalAssessors: current.additionalAssessors.map((item) =>
            item.id === contact.id ? { ...item, [field]: value } : item,
          ) }))
        }
        return <Card key={contact ? `assessor-${contact.id}` : "primary-assessor"} className="p-6" role="group" aria-labelledby={fieldId("heading")}>
        <div className="flex items-center gap-2 mb-6">
          <Users className="w-5 h-5 text-primary" />
          <h3 id={fieldId("heading")} className="font-semibold text-lg">Assessor</h3>
          {signsContract ? <ContractSignerBadge /> : null}
          {contact ? <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label="Remover assessor"
            onClick={() => setFormData((current) => ({ ...current, additionalAssessors: current.additionalAssessors.filter((item) => item.id !== contact.id) }))}>
            <Trash2 className="h-4 w-4" />
          </Button> : null}
        </div>

        <div className="space-y-5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor={fieldId("name")}>Nome{requiresContact ? " *" : ""}</Label>
              <Input
                id={fieldId("name")}
                value={contact?.name ?? formData.assessorName}
                onChange={(e) => updateContact("name", e.target.value)}
                placeholder="Nome do assessor"
                required={requiresContact}
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor={fieldId("email")}>E-mail{signsContract ? " *" : ""}</Label>
              <Input
                id={fieldId("email")}
                type="email"
                autoComplete="off"
                value={contact?.email ?? formData.assessorEmail}
                onChange={(e) => updateContact("email", e.target.value)}
                placeholder="email@empresa.com.br"
                required={signsContract}
              />
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor={fieldId("phone")}>Telefone{requiresContact ? " *" : ""}</Label>
              <Input
                id={fieldId("phone")}
                value={contact?.phone ?? formData.assessorPhone}
                onChange={(e) => updateContact("phone", formatPhone(e.target.value))}
                placeholder="(00) 00000-0000"
                required={requiresContact}
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor={fieldId("cpf")}>CPF (opcional)</Label>
              <Input
                id={fieldId("cpf")}
                value={contact?.cpf ?? formData.assessorCpf}
                onChange={(e) => updateContact("cpf", formatCPF(e.target.value))}
                placeholder="000.000.000-00"
              />
            </div>
          </div>

          <label className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-primary/5 p-4 md:max-w-[520px]">
            <Checkbox
              className="mt-0.5 cursor-pointer bg-white"
              checked={contact?.receivesNotifications ?? formData.assessorReceivesNotifications}
              onCheckedChange={(checked) => updateContact("receivesNotifications", checked === true)}
            />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-foreground">Receber notificações do sistema</span>
              <span className="block text-sm text-muted-foreground">
                O assessor receberá avisos, informativos e atualizações deste cliente.
              </span>
            </span>
          </label>
          {index === formData.additionalAssessors.length ? <Button type="button" variant="outline" className="w-fit"
            onClick={() => setFormData((current) => ({ ...current, additionalAssessors: [...current.additionalAssessors, {
              id: crypto.randomUUID(), name: "", cpf: "", email: "", phone: "", receivesNotifications: false,
            }] }))}>
            <Plus className="mr-2 h-4 w-4" />Adicionar assessor
          </Button> : null}
        </div>
      </Card>
      })}


      <Card className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <Users className="w-5 h-5 text-primary" />
          <h3 className="font-semibold text-lg">Síndico</h3>
          {syndicSignsContract ? <ContractSignerBadge /> : null}
        </div>

        <div className="space-y-5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="syndicName">Nome{syndicSignsContract ? " *" : ""}</Label>
              <Input
                id="syndicName"
                value={formData.syndicName}
                onChange={(e) => handleInputChange("syndicName", e.target.value)}
                placeholder="Nome do síndico"
                required={syndicSignsContract}
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="syndicEmail">E-mail{syndicSignsContract ? " *" : ""}</Label>
              <Input
                id="syndicEmail"
                type="email"
                autoComplete="off"
                value={formData.syndicEmail}
                onChange={(e) => handleInputChange("syndicEmail", e.target.value)}
                placeholder="email@empresa.com.br"
                required={syndicSignsContract}
              />
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="syndicPhone">Telefone{syndicSignsContract ? " *" : ""}</Label>
              <Input
                id="syndicPhone"
                value={formData.syndicPhone}
                onChange={(e) => handleInputChange("syndicPhone", formatPhone(e.target.value))}
                placeholder="(00) 00000-0000"
                required={syndicSignsContract}
              />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="syndicCpf">CPF{syndicSignsContract ? " *" : ""}</Label>
              <Input
                id="syndicCpf"
                value={formData.syndicCpf}
                onChange={(e) => handleInputChange("syndicCpf", formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                required={syndicSignsContract}
              />
            </div>
          </div>

          <label className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-primary/5 p-4 md:max-w-[520px]">
            <Checkbox
              className="mt-0.5 cursor-pointer bg-white"
              checked={formData.syndicReceivesNotifications}
              onCheckedChange={(checked) => handleInputChange("syndicReceivesNotifications", checked === true)}
            />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-foreground">Receber notificações do sistema</span>
              <span className="block text-sm text-muted-foreground">
                O síndico receberá avisos, informativos e atualizações deste cliente.
              </span>
            </span>
          </label>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={handleCopyResponsibleToSyndic}
          >
            <Copy className="h-4 w-4" />
            Copiar dados do responsável
          </Button>
        </div>
      </Card>

      <Card className="p-6" role="group" aria-labelledby="subSyndicHeading">
        <div className="flex items-center gap-2 mb-6">
          <Users className="w-5 h-5 text-primary" />
          <h3 id="subSyndicHeading" className="font-semibold text-lg">Subsíndico</h3>
        </div>
        <div className="space-y-5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="subSyndicName">Nome{subSyndic?.receivesNotifications ? " *" : ""}</Label>
              <Input id="subSyndicName" value={subSyndic?.name ?? ""}
                onChange={(event) => handleSubSyndicChange("name", event.target.value)}
                placeholder="Nome do subsíndico" required={subSyndic?.receivesNotifications === true} />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="subSyndicEmail">E-mail</Label>
              <Input id="subSyndicEmail" type="email" autoComplete="off" value={subSyndic?.email ?? ""}
                onChange={(event) => handleSubSyndicChange("email", event.target.value)} placeholder="email@empresa.com.br" />
            </div>
          </div>
          <div className="flex flex-col md:flex-row gap-3">
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="subSyndicPhone">Telefone{subSyndic?.receivesNotifications ? " *" : ""}</Label>
              <Input id="subSyndicPhone" value={subSyndic?.phone ?? ""}
                onChange={(event) => handleSubSyndicChange("phone", formatPhone(event.target.value))}
                placeholder="(00) 00000-0000" required={subSyndic?.receivesNotifications === true} />
            </div>
            <div className="space-y-2 md:w-[320px]">
              <Label htmlFor="subSyndicCpf">CPF (opcional)</Label>
              <Input id="subSyndicCpf" value={subSyndic?.cpf ?? ""}
                onChange={(event) => handleSubSyndicChange("cpf", formatCPF(event.target.value))} placeholder="000.000.000-00" />
            </div>
          </div>
          <label className="flex w-full cursor-pointer items-start gap-3 rounded-xl bg-primary/5 p-4 md:max-w-[520px]">
            <Checkbox className="mt-0.5 cursor-pointer bg-white" checked={subSyndic?.receivesNotifications ?? false}
              onCheckedChange={(checked) => handleSubSyndicChange("receivesNotifications", checked === true)} />
            <span className="space-y-1">
              <span className="block text-sm font-semibold text-foreground">Receber notificações do sistema</span>
              <span className="block text-sm text-muted-foreground">
                O subsíndico receberá avisos, informativos e atualizações deste cliente.
              </span>
            </span>
          </label>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-2 mb-6">
          <MapPin className="w-5 h-5 text-primary" />
          <h3 className="font-semibold text-lg">Endereço</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label>CEP *</Label>
            <div className="relative">
              <Input
                value={units[0]?.address?.zipCode || ""}
                onChange={(e) => {
                  const formatted = formatCEP(e.target.value)
                  handleUnitChange(0, "address.zipCode", formatted)
                  const digits = formatted.replace(/\D/g, "")
                  if (digits.length === 8) lookupCEP(digits, 0)
                }}
                placeholder="00000-000"
                required
              />
              {cepLoading === 0 && (
                <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
            </div>
          </div>

          <div className="space-y-2 md:col-span-1 lg:col-span-2">
            <Label>Logradouro *</Label>
            <Input
              value={units[0]?.address?.street || ""}
              onChange={(e) => handleUnitChange(0, "address.street", e.target.value)}
              placeholder={cepLoading === 0 ? "Buscando..." : "Rua, Avenida, etc."}
              disabled={cepLoading === 0}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Número *</Label>
            <Input
              value={units[0]?.address?.number || ""}
              onChange={(e) => handleUnitChange(0, "address.number", e.target.value)}
              placeholder="123"
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Complemento</Label>
            <Input
              value={units[0]?.address?.complement || ""}
              onChange={(e) => handleUnitChange(0, "address.complement", e.target.value)}
              placeholder="Apto, Bloco, Sala, etc."
            />
          </div>

          <div className="space-y-2">
            <Label>Bairro *</Label>
            <Input
              value={units[0]?.address?.neighborhood || ""}
              onChange={(e) => handleUnitChange(0, "address.neighborhood", e.target.value)}
              placeholder={cepLoading === 0 ? "Buscando..." : "Bairro"}
              disabled={cepLoading === 0}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Cidade *</Label>
            <Input
              value={units[0]?.address?.city || ""}
              onChange={(e) => handleUnitChange(0, "address.city", e.target.value)}
              placeholder={cepLoading === 0 ? "Buscando..." : "Cidade"}
              disabled={cepLoading === 0}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Estado *</Label>
            <SearchableSelect
              value={units[0]?.address?.state || ""}
              onValueChange={(value) => handleUnitChange(0, "address.state", value)}
              options={BRAZILIAN_STATES.map((state) => ({ value: state, label: state }))}
              placeholder="UF"
              searchPlaceholder="Buscar UF..."
              emptyMessage="Nenhuma UF encontrada."
              includeAll={false}
              disabled={cepLoading === 0}
              className="w-full"
            />
          </div>
        </div>
      </Card>

      {/* Filiais */}
      <Card className="p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <MapPin className="w-5 h-5 text-primary" />
            <h3 className="font-semibold text-lg">Filiais</h3>
          </div>
          <Button type="button" variant="outline" onClick={addUnit} className="bg-transparent">
            <Plus className="w-4 h-4 mr-2" />
            Adicionar Filial
          </Button>
        </div>

        {units.length <= 1 ? (
          <p className="text-sm text-muted-foreground text-center py-4">
            Nenhuma filial cadastrada. Clique em "Adicionar Filial" para incluir.
          </p>
        ) : (
          <div className="space-y-6">
            {units.slice(1).map((unit, i) => {
              const index = i + 1
              return (
                <div key={unit.id || index}>
                  {i > 0 && <Separator className="mb-6" />}

                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-medium">Filial {index}</h4>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeUnit(index)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label>Nome da Filial *</Label>
                      <Input
                        value={unit.name || ""}
                        onChange={(e) => handleUnitChange(index, "name", e.target.value)}
                        placeholder={`Filial ${index}`}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Unidades *</Label>
                      <NumericInput
                        value={unit.unitCount ?? ""}
                        onValueChange={(value) => handleUnitChange(index, "unitCount", value)}
                        placeholder="Número de unidades"
                        min={1}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>CEP *</Label>
                      <div className="relative">
                        <Input
                          value={unit.address?.zipCode || ""}
                          onChange={(e) => {
                            const formatted = formatCEP(e.target.value)
                            handleUnitChange(index, "address.zipCode", formatted)
                            const digits = formatted.replace(/\D/g, "")
                            if (digits.length === 8) lookupCEP(digits, index)
                          }}
                          placeholder="00000-000"
                          required
                        />
                        {cepLoading === index && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
                      </div>
                    </div>

                    <div className="md:col-span-1 lg:col-span-2 space-y-2">
                      <Label>Logradouro *</Label>
                      <Input
                        value={unit.address?.street || ""}
                        onChange={(e) => handleUnitChange(index, "address.street", e.target.value)}
                        placeholder={cepLoading === index ? "Buscando..." : "Rua, Avenida, etc."}
                        disabled={cepLoading === index}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Número *</Label>
                      <Input
                        value={unit.address?.number || ""}
                        onChange={(e) => handleUnitChange(index, "address.number", e.target.value)}
                        placeholder="123"
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Complemento</Label>
                      <Input
                        value={unit.address?.complement || ""}
                        onChange={(e) => handleUnitChange(index, "address.complement", e.target.value)}
                        placeholder="Apto, Bloco, etc."
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Bairro *</Label>
                      <Input
                        value={unit.address?.neighborhood || ""}
                        onChange={(e) => handleUnitChange(index, "address.neighborhood", e.target.value)}
                        placeholder={cepLoading === index ? "Buscando..." : "Bairro"}
                        disabled={cepLoading === index}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Cidade *</Label>
                      <Input
                        value={unit.address?.city || ""}
                        onChange={(e) => handleUnitChange(index, "address.city", e.target.value)}
                        placeholder={cepLoading === index ? "Buscando..." : "Cidade"}
                        disabled={cepLoading === index}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Estado *</Label>
                      <SearchableSelect
                        value={unit.address?.state || ""}
                        onValueChange={(value) => handleUnitChange(index, "address.state", value)}
                        options={BRAZILIAN_STATES.map((state) => ({ value: state, label: state }))}
                        placeholder="UF"
                        searchPlaceholder="Buscar UF..."
                        emptyMessage="Nenhuma UF encontrada."
                        includeAll={false}
                        disabled={cepLoading === index}
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
        {isEditing && clientId && canDeleteClients ? (
          <Button
            type="button"
            variant="ghost"
            className="max-sm:col-span-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setRemoveDialogOpen(true)}
            disabled={deleteMutation.isPending || saveMutation.isPending}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Excluir
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          onClick={() => router.push(formBackHref)}
          className="w-full bg-transparent sm:w-auto"
          disabled={saveMutation.isPending || deleteMutation.isPending}
        >
          Cancelar
        </Button>
        <Button type="submit" className="w-full sm:w-auto" disabled={saveMutation.isPending || cnpjLoading || cepLoading !== null}>
          <Save className="w-4 h-4 mr-2" />
          {saveMutation.isPending ? "Salvando..." : isEditing ? "Salvar Alterações" : "Cadastrar Cliente"}
        </Button>
      </div>

      <ConfirmActionDialog
        open={canDeleteClients && removeDialogOpen}
        title="Excluir cliente"
        description={`Excluir ${
          client?.companyName ? `o cliente ${client.companyName}` : "este cliente"
        } também removerá todos os agendamentos, contratos, anexos, informativos e certificados vinculados. Essa ação é irreversível. Tem certeza que deseja continuar?`}
        confirmLabel="Excluir cliente"
        busy={deleteMutation.isPending}
        onOpenChange={setRemoveDialogOpen}
        onConfirm={() => {
          if (!canDeleteClients) return
          if (!clientId) return
          deleteMutation.mutate(clientId)
        }}
      />
    </form>
  )
}
