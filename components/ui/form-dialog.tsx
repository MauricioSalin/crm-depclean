"use client"

import { useId, type FormEventHandler, type ReactNode } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type FormDialogProps = {
  open: boolean
  onClose: () => void
  title: string
  titleAddon?: ReactNode
  titleAddonPosition?: "end" | "inline"
  description?: string
  children: ReactNode
  footer?: ReactNode
  footerClassName?: string
  onSubmit?: FormEventHandler<HTMLFormElement>
  busy?: boolean
  wide?: boolean
  className?: string
  bodyClassName?: string
}

export function FormDialog({ open, onClose, title, titleAddon, titleAddonPosition = "end", description, children, footer, footerClassName, onSubmit, busy = false, wide = false, className, bodyClassName }: FormDialogProps) {
  const descriptionId = useId()
  const content = <>
    <div data-slot="form-dialog-body" className={cn("min-h-0 flex-1 overflow-y-auto px-6 pb-4", bodyClassName)}>{children}</div>
    {footer && <DialogFooter className={cn("px-6 pb-6 pt-3", footerClassName)}>{footer}</DialogFooter>}
  </>
  return <Dialog open={open} onOpenChange={(next) => { if (!next && !busy) onClose() }}>
    <DialogContent className={cn("flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0", wide && "sm:max-w-5xl", className)} aria-describedby={description ? descriptionId : undefined}>
      <DialogHeader className="px-6 pb-4 pt-6">
        {titleAddon ? <div className={cn("flex items-start gap-3", titleAddonPosition === "inline" && "flex-wrap items-center gap-x-2 gap-y-1.5")}>
          <DialogTitle className={cn("min-w-0 flex-1 break-words text-left leading-snug", titleAddonPosition === "inline" && "flex-none max-w-full")}>{title}</DialogTitle>
          <div className={cn("flex max-w-[45%] shrink-0 flex-wrap justify-end gap-1.5 pt-0.5 [&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:whitespace-normal", titleAddonPosition === "inline" && "max-w-full justify-start pt-0")}>{titleAddon}</div>
        </div> : <DialogTitle>{title}</DialogTitle>}
        {description && <DialogDescription id={descriptionId}>{description}</DialogDescription>}
      </DialogHeader>
      {onSubmit ? <form autoComplete="off" noValidate onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">{content}</form> : <div className="flex min-h-0 flex-1 flex-col">{content}</div>}
    </DialogContent>
  </Dialog>
}
