"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("relative isolate overflow-hidden rounded-md bg-muted before:absolute before:inset-0 before:animate-[skeleton-shimmer_1.8s_infinite] before:bg-gradient-to-r before:from-transparent before:via-background/60 before:to-transparent motion-reduce:before:animate-none motion-reduce:before:opacity-0", className)} {...props} />
}

export { Skeleton }
