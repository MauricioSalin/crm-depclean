"use client"

import { useMutation } from "@tanstack/react-query"
import { toast } from "sonner"
import { getApiErrorMessage } from "@/lib/api/errors"
import { fleetWrite, type FleetData, type FleetRecord } from "@/lib/api/fleet"
import type { NotificationListItem } from "@/components/notificacoes/notificacoes-content"

export type FleetNotification = NotificationListItem & { record: FleetRecord }
type Action = { type: "read" | "unread" | "delete" | "read-all"; id?: string }

export function useFleetNotifications(data: FleetData | undefined, onSaved: () => Promise<void>) {
  const notifications: FleetNotification[] = (data?.records ?? [])
    .filter((record) => record.kind === "alert_events" && record.data.recipientId === data?.me.id)
    .map((record) => ({
      id: record.id, record, title: record.name, message: String(record.data.message ?? ""),
      type: String(record.data.ruleId ?? "informative"), channels: record.data.channels ?? ["system"],
      sentAt: record.createdAt, isRead: Boolean(record.data.readAt),
    }))
  const mutation = useMutation({
    mutationFn: (action: Action) => fleetWrite(action.type === "delete" ? "delete" : "patch", action.type === "read-all" ? "notifications/read-all" : `notifications/${action.id}${action.type === "delete" ? "" : `/${action.type}`}`),
    onMutate: (action) => ({ toastId: ["delete", "unread"].includes(action.type) ? toast.loading(action.type === "delete" ? "Excluindo notificação..." : "Marcando notificação como não lida...") : undefined }),
    onSuccess: async (_result, action, context) => {
      await onSaved()
      if (context?.toastId !== undefined) toast.success(action.type === "delete" ? "Notificação excluída." : "Notificação marcada como não lida.", { id: context.toastId })
    },
    onError: (error, _action, context) => { toast.error(getApiErrorMessage(error, "Não foi possível atualizar a notificação."), { id: context?.toastId }) },
  })
  return {
    notifications,
    unreadCount: notifications.filter((notification) => !notification.isRead).length,
    isPending: mutation.isPending,
    markRead: (id: string) => mutation.mutate({ type: "read", id }),
    markUnread: (id: string) => mutation.mutate({ type: "unread", id }),
    remove: (id: string) => mutation.mutate({ type: "delete", id }),
    markAll: () => mutation.mutate({ type: "read-all" }),
  }
}
