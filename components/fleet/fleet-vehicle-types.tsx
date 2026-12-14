"use client"
import { FleetVehicleImage } from "./fleet-vehicle-image"
import { useState } from "react"
import { toast } from "sonner"
import { fleetCan, fleetWrite, type FleetData } from "@/lib/api/fleet"
import { getApiErrorMessage } from "@/lib/api/errors"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ConfirmActionDialog } from "@/components/ui/confirm-action-dialog"
import { FleetActions, FleetDialog, FleetField, FleetTable } from "./fleet-ui"
export function VehicleTypesDialog({
  data,
  onClose,
  onSaved,
}: {
  data: FleetData
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState(""),
    [editing, setEditing] = useState<string | null>(null),
    [removing, setRemoving] = useState<string | null>(null),
    [busy, setBusy] = useState(false)
  return (
    <FleetDialog busy={busy} open onClose={onClose} title="Tipos de veículo">
      <div className="space-y-5">
        {fleetCan(data, editing ? "vehicles.edit" : "vehicles.create") && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              try {
                await fleetWrite(editing ? "patch" : "post", `vehicle-types${editing ? `/${editing}` : ""}`, {
                  name,
                })
                await onSaved()
                setName("")
                setEditing(null)
                toast.success("Tipo salvo.")
              } catch (error) {
                toast.error(getApiErrorMessage(error, "Não foi possível salvar."))
              } finally {
                setBusy(false)
              }
            }}
          >
            <FleetField label={editing ? "Editar tipo" : "Novo tipo"}>
              <Input required value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </FleetField>
            <div className="flex gap-2">
              <Button disabled={busy} type="submit">
                Salvar tipo
              </Button>
              {editing && (
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => {
                    setEditing(null)
                    setName("")
                  }}
                >
                  Cancelar edição
                </Button>
              )}
            </div>
          </form>
        )}
        <FleetTable
          headers={["Tipo de veículo", "Ações"]}
          rows={data.types.map((t) => ({
            id: t.id,
            icon: <FleetVehicleImage typeName={t.name} />,
            cells: [
              t.name,
              <FleetActions
                key="actions"
                items={[
                  ...(fleetCan(data, "vehicles.edit")
                    ? [
                        {
                          label: "Editar",
                          onClick: () => {
                            setEditing(t.id)
                            setName(t.name)
                          },
                        },
                      ]
                    : []),
                  ...(fleetCan(data, "vehicles.delete")
                    ? [{ label: "Remover", onClick: () => setRemoving(t.id), destructive: true }]
                    : []),
                ]}
              />,
            ],
          }))}
        />
      </div>
      <ConfirmActionDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) setRemoving(null)
        }}
        title="Remover tipo de veículo?"
        description="Tipos com veículos ou checklists vinculados precisam ter seus vínculos alterados antes da remoção."
        confirmLabel="Remover"
        busy={busy}
        onConfirm={async () => {
          if (!removing) return
          setBusy(true)
          try {
            await fleetWrite("delete", `vehicle-types/${removing}`)
            await onSaved()
            setRemoving(null)
          } catch (error) {
            toast.error(getApiErrorMessage(error, "Não foi possível remover."))
          } finally {
            setBusy(false)
          }
        }}
      />
    </FleetDialog>
  )
}
