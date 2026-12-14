"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Camera, FileUp, FolderOpen, ImageIcon, Paperclip, ScanLine } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DocumentScannerDialog } from "@/components/agendamentos/document-scanner-dialog"
import { CameraCaptureDialog } from "@/components/agendamentos/camera-capture-dialog"

type AttachmentPickerProps = {
  title: string
  description: string
  totalItems: number
  disabled?: boolean
  accept?: string
  multiple?: boolean
  fileInputLabel?: string
  fileInputTestId?: string
  cameraTitle?: string
  cameraDescription?: string
  onAddFiles: (files: File[]) => void
  children?: ReactNode
}

export function AttachmentPicker({ title, description, totalItems, disabled, accept, multiple = true, fileInputLabel, fileInputTestId, cameraTitle, cameraDescription, onAddFiles, children }: AttachmentPickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const scannerGalleryInputRef = useRef<HTMLInputElement>(null)
  const scannerFileInputRef = useRef<HTMLInputElement>(null)
  const [isAndroid, setIsAndroid] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerSourceFile, setScannerSourceFile] = useState<File | null>(null)
  const [cameraMode, setCameraMode] = useState<"photo" | "scan" | null>(null)

  useEffect(() => {
    setIsAndroid(/Android/i.test(navigator.userAgent))
  }, [])

  const openScannerFromFile = (file?: File) => {
    if (!file) return
    if (!file.type.toLowerCase().startsWith("image/")) {
      toast.error("Escolha uma imagem para digitalizar.")
      return
    }
    setScannerSourceFile(file)
    setScannerOpen(true)
  }


  return (
    <section aria-label={title} data-slot="attachment-picker" className="min-w-0 overflow-visible rounded-2xl border border-dashed border-primary/40 bg-primary/5 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Paperclip className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{title}</p>
              <p className="text-xs text-muted-foreground">
                {description}
              </p>
            </div>
          </div>
        </div>
        <span className="w-fit shrink-0 rounded-full bg-background px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs">
          {totalItems} {totalItems === 1 ? "anexo" : "anexos"}
        </span>
      </div>

      <input
        ref={fileInputRef}
        data-testid={fileInputTestId}
        aria-label={fileInputLabel ?? title}
        accept={accept}
        type="file"
        multiple={multiple}
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          onAddFiles(Array.from(event.target.files ?? []))
          event.currentTarget.value = ""
        }}
      />
      <input
        ref={scannerGalleryInputRef}
        data-testid="document-scanner-gallery-input"
        type="file"
        className="hidden"
        accept="image/*"
        disabled={disabled}
        onChange={(event) => {
          openScannerFromFile(event.target.files?.[0])
          event.currentTarget.value = ""
        }}
      />
      <input
        ref={scannerFileInputRef}
        data-testid="document-scanner-file-input"
        type="file"
        className="hidden"
        disabled={disabled}
        onChange={(event) => {
          openScannerFromFile(event.target.files?.[0])
          event.currentTarget.value = ""
        }}
      />

      <div className="mt-4 grid min-w-0 gap-2 sm:grid-cols-3">
        <Button
          type="button"
          variant="ghost"
          className="min-w-0 flex-1 rounded-full border border-primary/20 bg-primary/10 text-primary shadow-none hover:border-primary/35 hover:bg-primary/15 hover:text-primary"
          disabled={disabled}
          onClick={() => fileInputRef.current?.click()}
        >
          <FileUp className="mr-2 h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">Anexar arquivos</span>
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="min-w-0 flex-1 rounded-full border border-primary/20 bg-primary/10 text-primary shadow-none hover:border-primary/35 hover:bg-primary/15 hover:text-primary"
          disabled={disabled}
          onClick={() => setCameraMode("photo")}
        >
          <Camera className="mr-2 h-4 w-4 shrink-0 text-primary" />
          <span className="truncate">Usar câmera</span>
        </Button>
        {isAndroid ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="min-w-0 rounded-full border border-primary/20 bg-primary/10 text-primary shadow-none hover:border-primary/35 hover:bg-primary/15 hover:text-primary"
                disabled={disabled}
              >
                <ScanLine className="mr-2 h-4 w-4 shrink-0 text-primary" />
                <span className="truncate">Digitalizar</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-44">
              <DropdownMenuItem onSelect={() => setCameraMode("scan")}>
                <Camera />
                Câmera
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => scannerGalleryInputRef.current?.click()}>
                <ImageIcon />
                Galeria
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => scannerFileInputRef.current?.click()}>
                <FolderOpen />
                Arquivos
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button
            type="button"
            variant="ghost"
            className="min-w-0 rounded-full border border-primary/20 bg-primary/10 text-primary shadow-none hover:border-primary/35 hover:bg-primary/15 hover:text-primary"
            disabled={disabled}
            onClick={() => scannerGalleryInputRef.current?.click()}
          >
            <ScanLine className="mr-2 h-4 w-4 shrink-0 text-primary" />
            <span className="truncate">Digitalizar</span>
          </Button>
        )}
      </div>

      {children}
      <DocumentScannerDialog
        open={scannerOpen}
        sourceFile={scannerSourceFile}
        onOpenChange={(open) => {
          setScannerOpen(open)
          if (!open) setScannerSourceFile(null)
        }}
        onScan={(file) => onAddFiles([file])}
      />
      <CameraCaptureDialog
        title={cameraTitle}
        description={cameraDescription}
        open={cameraMode !== null}
        onOpenChange={(open) => { if (!open) setCameraMode(null) }}
        onCapture={(file) => {
          if (cameraMode === "scan") openScannerFromFile(file)
          else onAddFiles([file])
        }}
      />
    </section>
  )
}
