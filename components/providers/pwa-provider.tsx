"use client"

import { useEffect, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { usePathname } from "next/navigation"
import { pwaConfig, portalFromUrl, currentPwaConfig, pwaRegistration, type PwaPortal } from "@/lib/pwa"
import { Bell } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  getPushPublicKey,
  markNotificationAsRead,
  savePushSubscription,
  type PushSubscriptionPayload,
} from "@/lib/api/notifications"
import { getStoredAccessToken, getStoredUser } from "@/lib/auth/session"
import { fleetWrite } from "@/lib/api/fleet"

export function PwaProvider() {
  const queryClient = useQueryClient()
  const pathname = usePathname()
  const [portal, setPortal] = useState<PwaPortal>("crm")
  const isSyncingRef = useRef(false)
  const markedFromPushRef = useRef(new Set<string>())
  const [publicKey, setPublicKey] = useState("")
  const [showPrompt, setShowPrompt] = useState(false)
  const [dismissedThisSession, setDismissedThisSession] = useState(false)
  const [isEnabling, setIsEnabling] = useState(false)

  useEffect(() => { setShowPrompt(false); setDismissedThisSession(false) }, [portal])

  useEffect(() => {
    if (typeof window === "undefined") return

    const body = document.body
    const documentElement = document.documentElement
    const legacyLockedByCustomHook = body.style.position === "fixed" && body.style.top.startsWith("-")
    const lockedByDialogLibrary = body.hasAttribute("data-scroll-locked")
    if (!legacyLockedByCustomHook || lockedByDialogLibrary) return

    const scrollY = Math.abs(Number.parseInt(body.style.top, 10) || 0)
    documentElement.style.overflow = ""
    body.style.overflow = ""
    body.style.position = ""
    body.style.top = ""
    body.style.left = ""
    body.style.right = ""
    body.style.width = ""
    body.style.paddingRight = ""

    if (scrollY > 0) {
      window.scrollTo(0, scrollY)
    }
  }, [])

  useEffect(() => {
    const selectPortal = (next: PwaPortal) => {
      const config = pwaConfig(next)
      document.documentElement.dataset.depcleanPortal = next
      setPortal(next)
      let manifest = document.head.querySelector<HTMLLinkElement>('link[data-depclean-manifest]')
      if (!manifest) {
        manifest = document.createElement("link")
        manifest.rel = "manifest"
        manifest.dataset.depcleanManifest = "true"
        document.head.appendChild(manifest)
      }
      manifest.href = config.manifest
      let title = document.head.querySelector<HTMLMetaElement>('meta[data-depclean-app-title]')
      if (!title) {
        title = document.createElement("meta")
        title.name = "apple-mobile-web-app-title"
        title.dataset.depcleanAppTitle = "true"
        document.head.appendChild(title)
      }
      title.content = config.name
      if ("serviceWorker" in navigator && window.isSecureContext) void pwaRegistration().catch(() => undefined)
    }
    selectPortal(portalFromUrl(new URL(window.location.href)))
    const handlePortal = (event: Event) => selectPortal((event as CustomEvent).detail.portal === "frotas" ? "frotas" : "crm")
    window.addEventListener("depclean:portal", handlePortal)
    return () => window.removeEventListener("depclean:portal", handlePortal)
  }, [pathname])

  useEffect(() => {
    const markClickedNotificationAsRead = async (notificationId: string | null | undefined) => {
      if (!notificationId) return
      if (!getStoredAccessToken()) return
      if (markedFromPushRef.current.has(notificationId)) return

      markedFromPushRef.current.add(notificationId)

      try {
        if (currentPwaConfig().portal === "frotas" || notificationId.startsWith("event-")) {
          await fleetWrite("patch", `notifications/${encodeURIComponent(notificationId)}/read`)
          await queryClient.invalidateQueries({ queryKey: ["fleet"] })
        } else {
          await markNotificationAsRead(notificationId)
          await queryClient.invalidateQueries({ queryKey: ["notifications"] })
        }
      } catch {
        markedFromPushRef.current.delete(notificationId)
      }
    }

    const consumeReadNotificationParam = () => {
      const url = new URL(window.location.href)
      const notificationId = url.searchParams.get("readNotification")
      if (!notificationId) return

      url.searchParams.delete("readNotification")
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`)
      void markClickedNotificationAsRead(notificationId)
    }

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type !== "DEPCLEAN_PUSH_NOTIFICATION_CLICKED") return
      if (event.data.portal && event.data.portal !== currentPwaConfig().portal) return
      void markClickedNotificationAsRead(event.data.notificationId)
    }

    consumeReadNotificationParam()
    navigator.serviceWorker?.addEventListener("message", handleServiceWorkerMessage)
    window.addEventListener("focus", consumeReadNotificationParam)

    return () => {
      navigator.serviceWorker?.removeEventListener("message", handleServiceWorkerMessage)
      window.removeEventListener("focus", consumeReadNotificationParam)
    }
  }, [queryClient])

  useEffect(() => {
    const syncPush = async () => {
      if (isSyncingRef.current) return
      if (!canUsePush()) return
      if (!getStoredAccessToken()) return
      if (getStoredUser()?.mustChangePassword) {
        setShowPrompt(false)
        return
      }
      if (isIosBrowserWithoutStandalone()) return

      isSyncingRef.current = true

      try {
        const config = await getPushPublicKey()
        const publicKey = config.data.publicKey
        if (!config.data.enabled || !publicKey) return

        if (Notification.permission === "granted") {
          await subscribeCurrentBrowser(publicKey)
          return
        }

        if (Notification.permission === "default" && !dismissedThisSession) {
          setPublicKey(publicKey)
          setShowPrompt(true)
        }
      } catch {
        // Push não deve bloquear o uso normal do sistema.
      } finally {
        isSyncingRef.current = false
      }
    }

    void syncPush()
    window.addEventListener("depclean:session", syncPush)

    return () => {
      window.removeEventListener("depclean:session", syncPush)
    }
  }, [dismissedThisSession, portal])

  useEffect(() => {
    const requestPushPrompt = async () => {
      if (!canUsePush()) {
        toast.error("Notificações push não estão disponíveis neste dispositivo.")
        return
      }

      if (!getStoredAccessToken()) return
      if (getStoredUser()?.mustChangePassword) return

      if (isIosBrowserWithoutStandalone()) {
        toast.error("No iPhone, instale o app na tela inicial para ativar notificações push.")
        return
      }

      try {
        const config = await getPushPublicKey()
        const nextPublicKey = config.data.publicKey
        if (!config.data.enabled || !nextPublicKey) {
          toast.error("Notificações push ainda não estão configuradas para este ambiente.")
          return
        }

        if (Notification.permission === "granted") {
          await subscribeCurrentBrowser(nextPublicKey)
          toast.success("Notificações push ativadas neste dispositivo.")
          window.dispatchEvent(new CustomEvent("depclean:push-status", { detail: { enabled: true } }))
          return
        }

        setDismissedThisSession(false)
        setPublicKey(nextPublicKey)
        setShowPrompt(true)
      } catch {
        toast.error("Não foi possível abrir a autorização de notificações push.")
      }
    }

    window.addEventListener("depclean:request-push-permission", requestPushPrompt)

    return () => {
      window.removeEventListener("depclean:request-push-permission", requestPushPrompt)
    }
  }, [])

  const enableNotifications = async () => {
    setIsEnabling(true)

    try {
      const enabled = await enablePush(publicKey)
      if (enabled) {
        setShowPrompt(false)
        window.dispatchEvent(new CustomEvent("depclean:push-status", { detail: { enabled: true } }))
      }
    } finally {
      setIsEnabling(false)
    }
  }

  const dismissPrompt = () => {
    setDismissedThisSession(true)
    setShowPrompt(false)
  }

  return (
    <>
      {showPrompt && publicKey ? (
        <Dialog
          open={showPrompt}
          onOpenChange={(open) => {
            if (!open && !isEnabling) dismissPrompt()
          }}
        >
          <DialogContent className="min-w-0 sm:max-w-md" showCloseButton={!isEnabling}>
            <DialogHeader className="min-w-0 text-left">
              <DialogTitle className="max-w-full whitespace-normal break-words leading-6 [overflow-wrap:anywhere]">
                Ativar notificações no celular
              </DialogTitle>
              <DialogDescription className="max-w-full whitespace-normal break-words leading-5 [overflow-wrap:anywhere]">
                Receba os avisos do sininho mesmo quando o app estiver fechado.
              </DialogDescription>
            </DialogHeader>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button type="button" variant="outline" onClick={dismissPrompt} disabled={isEnabling}>
                Agora não
              </Button>
              <Button type="button" onClick={enableNotifications} disabled={isEnabling}>
                <Bell className="size-4" aria-hidden="true" />
                {isEnabling ? "Ativando..." : "Ativar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  )
}

function canUsePush() {
  return "Notification" in window && "PushManager" in window && "serviceWorker" in navigator
}

function isIosBrowserWithoutStandalone() {
  const navigatorWithStandalone = navigator as Navigator & { standalone?: boolean }
  const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches
    || navigatorWithStandalone.standalone === true

  return isIos && !isStandalone
}

async function enablePush(publicKey: string) {
  try {
    const permission = await Notification.requestPermission()
    if (permission !== "granted") return false

    const createdSubscription = await subscribeCurrentBrowser(publicKey)
    if (createdSubscription) {
      await showWelcomeNotification()
    }

    toast.success("Notificações ativadas neste dispositivo.")
    return true
  } catch {
    toast.error("Não foi possível ativar notificações neste dispositivo.")
    return false
  }
}

async function subscribeCurrentBrowser(publicKey: string) {
  const registration = await pwaRegistration()
  let subscription = await registration.pushManager.getSubscription()
  const hadSubscription = Boolean(subscription)

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    })
  }

  const payload = toPushSubscriptionPayload(subscription)
  if (payload) {
    await savePushSubscription({ ...payload, portal: currentPwaConfig().portal })
  }

  return !hadSubscription
}

async function showWelcomeNotification() {
  const registration = await pwaRegistration()

  await registration.showNotification("Notificações ativadas", {
    body: "Você autorizou receber notificações em push nesse dispositivo. Tenha um ótimo dia de trabalho!",
    icon: "/pwa-icon-192.png",
    badge: "/pwa-maskable-192.png",
    tag: `depclean-${currentPwaConfig().portal}-push-welcome`,
    data: {
      url: currentPwaConfig().notifications,
    },
  })
}

function toPushSubscriptionPayload(subscription: PushSubscription): PushSubscriptionPayload | null {
  const value = subscription.toJSON()
  const endpoint = value.endpoint
  const p256dh = value.keys?.p256dh
  const auth = value.keys?.auth

  if (!endpoint || !p256dh || !auth) return null

  return {
    endpoint,
    expirationTime: value.expirationTime ?? null,
    keys: {
      p256dh,
      auth,
    },
  }
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4)
  const base64 = `${value}${padding}`.replace(/-/g, "+").replace(/_/g, "/")
  const raw = window.atob(base64)
  const output = new Uint8Array(raw.length)

  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index)
  }

  return output
}
