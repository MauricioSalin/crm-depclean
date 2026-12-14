"use client"

import { createContext, useContext } from "react"

export const SelectionIndicatorContext = createContext(true)

export function useSelectionIndicator() {
  return useContext(SelectionIndicatorContext)
}
