"use client"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"
import { ExternalLink } from "lucide-react"
import { getVehicles } from "@/lib/api/vehicles"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
export function VehiclesSettings() {
  const catalog = useQuery({ queryKey: ["vehicles"], queryFn: getVehicles })
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base">Veículos</CardTitle>
          <CardDescription>
            O cadastro é gerenciado no Frotas e compartilhado com os agendamentos.
          </CardDescription>
        </div>
        <Button variant="outline" asChild>
          <Link href="/portal?target=frotas&redirectTo=%2Ffrotas%2Fveiculos">
            <ExternalLink className="mr-2 h-4 w-4" />
            Gerenciar no Frotas
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Placa</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Modelo</TableHead>
              <TableHead>Ano</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {catalog.data?.data.vehicles.map((vehicle) => (
              <TableRow key={vehicle.id}>
                <TableCell className="font-medium">{vehicle.plate}</TableCell>
                <TableCell>{catalog.data.data.types.find((t) => t.id === vehicle.typeId)?.name}</TableCell>
                <TableCell>{vehicle.model || "—"}</TableCell>
                <TableCell>{vehicle.year ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {catalog.isError && (
          <p className="py-4 text-sm text-destructive">Não foi possível carregar os veículos.</p>
        )}
      </CardContent>
    </Card>
  )
}
