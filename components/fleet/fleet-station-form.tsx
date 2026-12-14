"use client"
import { useEffect, useRef, useState } from "react"
import { Search } from "lucide-react"
import { toast } from "sonner"
import { api } from "@/lib/api/client"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetWrite, type FleetRecord } from "@/lib/api/fleet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NumericInput } from "@/components/ui/numeric-input"
import { Switch } from "@/components/ui/switch"
import { Footer, useSave } from "./fleet-forms"
import { FleetDialog, FleetField } from "./fleet-ui"

type AddressResult = { label: string; latitude: number; longitude: number }
const addressFields = [
  { key: "street", label: "Rua", maxLength: 180, wide: true },
  { key: "number", label: "Número", maxLength: 20 },
  { key: "complement", label: "Complemento", maxLength: 100 },
  { key: "neighborhood", label: "Bairro", maxLength: 100, wide: true },
  { key: "city", label: "Cidade", maxLength: 100 },
  { key: "state", label: "UF", maxLength: 2 },
  { key: "zipCode", label: "CEP", maxLength: 9 },
] as const
export function FleetStationForm({
  record,
  onClose,
  onSaved,
}: {
  record?: FleetRecord
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [form, setForm] = useState(() => ({
    name: record?.name ?? "",
    street: record?.data.street ?? record?.data.address ?? "",
    number: record?.data.number ?? "",
    complement: record?.data.complement ?? "",
    neighborhood: record?.data.neighborhood ?? "",
    city: record?.data.city ?? "",
    state: record?.data.state ?? "",
    zipCode: record?.data.zipCode ?? "",
    latitude: (record?.data.latitude ?? null) as number | null,
    longitude: (record?.data.longitude ?? null) as number | null,
    radius: record?.data.radius ?? 50,
    active: record?.data.active ?? true,
  }))
  const [searching, setSearching] = useState(false)
  const [addressChanged, setAddressChanged] = useState(false)
  const [results, setResults] = useState<AddressResult[]>([])
  const searchVersion = useRef(0)
  useEffect(
    () => () => {
      searchVersion.current++
    },
    [],
  )
  const { busy, submit } = useSave(onSaved, onClose)
  const located = Number.isFinite(form.latitude) && Number.isFinite(form.longitude)
  const legacyAddress = record && !record.data.street && !addressChanged
  const addressReady = legacyAddress || (form.street.trim() && form.city.trim() && form.state.trim().length === 2)
  const address = record && !addressChanged ? record.data.address :
    addressFields.map(({ key }) => form[key].trim()).filter(Boolean).join(", ")
  const query = [form.street, form.number, form.neighborhood, form.city, form.state, form.zipCode]
    .map((value) => value.trim()).filter(Boolean).join(", ")
  const changeAddress = (key: (typeof addressFields)[number]["key"], value: string) => {
    searchVersion.current++
    setSearching(false)
    setResults([])
    setAddressChanged(true)
    setForm((current) => ({ ...current, [key]: value, latitude: null, longitude: null }))
  }
  const search = async () => {
    const version = ++searchVersion.current
    setSearching(true)
    setResults([])
    try {
      const response = await api.get<{ data: AddressResult[] }>("/fleet/station-address", {
        params: { q: query },
      })
      if (version !== searchVersion.current) return
      setResults(response.data.data)
      if (!response.data.data.length)
        toast.info("Endereço não encontrado. Inclua cidade e estado ou ajuste o ponto manualmente.")
    } catch (error) {
      if (version === searchVersion.current)
        toast.error(getApiErrorMessage(error, "Não foi possível localizar o endereço."))
    } finally {
      if (version === searchVersion.current) setSearching(false)
    }
  }
  return (
    <FleetDialog busy={busy}
      open
      onClose={onClose}
      title={record ? "Editar posto" : "Novo posto"}
    
      onSubmit={submit(() =>
          fleetWrite(record ? "patch" : "post", `config/stations${record ? `/${record.id}` : ""}`, {
            data: legacyAddress ? {
              name: form.name, address, latitude: form.latitude, longitude: form.longitude,
              radius: form.radius, active: form.active,
            } : { ...form, address },
            ...(record ? { revision: record.revision } : {}),
          }),
        )}
      footer={<Footer
          busy={busy}
          disabled={!located || searching || !form.name.trim() || !addressReady || address.length > 500}
          onClose={onClose}
          label="Salvar posto"
        />}
    >
      <div className="space-y-4">
        <FleetField label="Nome">
          <Input
            required
            maxLength={120}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </FleetField>
        <div className="grid grid-cols-2 gap-4">
          {addressFields.map((field) => (
            <div key={field.key} className={"wide" in field ? "col-span-2" : "min-w-0"}>
              <FleetField label={field.label}>
                <Input maxLength={field.maxLength} value={form[field.key]}
                  required={["street", "city", "state"].includes(field.key) && (!record || addressChanged || Boolean(record.data.street))}
                  onChange={(event) => changeAddress(field.key, field.key === "state" ? event.target.value.toUpperCase() : event.target.value)} />
              </FleetField>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={busy || searching || query.length < 6 || query.length > 240}
          onClick={() => void search()}
        >
          <Search className="mr-2 h-4 w-4" />
          {searching ? "Localizando…" : "Localizar endereço"}
        </Button>
        {results.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Escolha o endereço correto</p>
            {results.map((result, index) => (
              <div
                key={`${result.latitude}:${result.longitude}:${index}`}
                className="space-y-2 rounded-lg border p-3"
              >
                <p className="break-words text-sm">{result.label}</p>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setForm({ ...form, latitude: result.latitude, longitude: result.longitude })
                    setResults([])
                  }}
                >
                  Usar este local
                </Button>
              </div>
            ))}
          </div>
        )}
        {located && (
          <div className="overflow-hidden rounded-xl border">
            <iframe
              title="Localização do posto"
              className="h-52 w-full border-0"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${form.longitude! - 0.003},${form.latitude! - 0.003},${form.longitude! + 0.003},${form.latitude! + 0.003}&layer=mapnik&marker=${form.latitude},${form.longitude}`}
            />
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          <a className="underline" href="https://photon.komoot.io/" target="_blank" rel="noreferrer">
            Photon
          </a>{" "}
          · ©{" "}
          <a
            className="underline"
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
          >
            OpenStreetMap
          </a>
        </p>
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer text-sm font-medium">Coordenadas</summary>
          <div className="grid gap-3 sm:grid-cols-2">
            <FleetField label="Latitude">
              <NumericInput
                allowNegative
                min={-90}
                max={90}
                allowDecimal
                value={form.latitude ?? ""}
                onValueChange={(value) =>
                  setForm({ ...form, latitude: value })
                } allowEmpty onEmpty={() =>
                  setForm({ ...form, latitude: null })
                } />
            </FleetField>
            <FleetField label="Longitude">
              <NumericInput
                allowNegative
                min={-180}
                max={180}
                allowDecimal
                value={form.longitude ?? ""}
                onValueChange={(value) =>
                  setForm({ ...form, longitude: value })
                } allowEmpty onEmpty={() =>
                  setForm({ ...form, longitude: null })
                } />
            </FleetField>
          </div>
        </details>
        <FleetField label="Raio de chegada (metros)">
          <NumericInput
            required
            
            min={30}
            max={500}
            value={form.radius}
            onValueChange={(value) => setForm({ ...form, radius: value })} />
        </FleetField>
        <Label className="flex items-center justify-between rounded-lg border p-3 text-sm">
          Ativo
          <Switch checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} />
        </Label>
      </div>
    </FleetDialog>
  )
}
