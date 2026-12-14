// Keep vehicle details outside the map's clipping and stacking contexts.
export function createFloatingMapPopup(host: HTMLElement) {
  const popup = document.createElement("div")
  popup.className = "fleet-map-popup"
  popup.dataset.fleetMapPopup = ""
  popup.popover = "manual"
  popup.hidden = true
  const scroll = document.createElement("div")
  scroll.className = "fleet-map-popup-content"
  popup.append(scroll)
  document.body.append(popup)
  let anchor: HTMLElement | null = null
  let frame = 0

  const position = () => {
    if (!anchor || popup.hidden) return
    frame = requestAnimationFrame(position)
    const point = anchor.getBoundingClientRect()
    const map = host.getBoundingClientRect()
    const x = point.left + point.width / 2
    const y = point.top + point.height / 2
    const visible = anchor.isConnected && x >= map.left && x <= map.right && y >= map.top && y <= map.bottom && x >= 0 && x <= innerWidth && y >= 0 && y <= innerHeight
    popup.style.visibility = visible ? "visible" : "hidden"
    if (!visible) return
    const box = popup.getBoundingClientRect()
    const above = point.top - box.height - 12
    const below = point.bottom + 12
    const side = above >= 8 || below + box.height > innerHeight - 8 ? "top" : "bottom"
    const top = Math.max(8, Math.min(side === "top" ? above : below, innerHeight - box.height - 8))
    const left = Math.max(8, Math.min(x - box.width / 2, innerWidth - box.width - 8))
    popup.dataset.side = side
    popup.style.top = `${top}px`
    popup.style.left = `${left}px`
    popup.style.setProperty("--fleet-popup-arrow", `${Math.max(16, Math.min(x - left, box.width - 16))}px`)
  }
  const update = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(position) }
  const raise = () => {
    if (!popup.hidden && typeof popup.showPopover === "function") {
      if (popup.matches(":popover-open")) popup.hidePopover()
      popup.showPopover()
    }
    update()
  }
  const observer = new ResizeObserver(update)
  observer.observe(host)
  observer.observe(popup)
  window.addEventListener("scroll", update, true)
  window.addEventListener("resize", update)
  document.addEventListener("fullscreenchange", raise)

  const close = () => {
    cancelAnimationFrame(frame)
    anchor = null
    if (typeof popup.hidePopover === "function" && popup.matches(":popover-open")) popup.hidePopover()
    popup.hidden = true
    popup.style.display = ""
  }
  return {
    open(content: HTMLElement, element: HTMLElement) {
      anchor = element
      scroll.replaceChildren(content)
      popup.hidden = false
      if (typeof popup.showPopover === "function") {
        if (!popup.matches(":popover-open")) popup.showPopover()
      } else popup.style.display = "block"
      position()
      update()
    },
    close,
    update,
    destroy() {
      close()
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener("scroll", update, true)
      window.removeEventListener("resize", update)
      document.removeEventListener("fullscreenchange", raise)
      popup.remove()
    },
  }
}
