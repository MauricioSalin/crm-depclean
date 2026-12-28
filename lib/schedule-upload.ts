import { isAxiosError } from "axios"
import { getScheduleById, uploadScheduleNa, type ScheduleRecord } from "@/lib/api/schedules"

export function getScheduleForUploadRecovery(id: string) {
  return getScheduleById(id, { timeout: 10_000 }).catch(() => null)
}

export class PendingScheduleUploadError extends Error {
  constructor(readonly originalError: unknown, readonly files: File[], readonly confirmedSchedule: ScheduleRecord) {
    super("O envio de anexos foi interrompido.")
  }
}

// A response may be lost after storage succeeded. Reconcile before offering retry.
export function remainingScheduleUploads(error: PendingScheduleUploadError, refreshed: ScheduleRecord) {
  const confirmedUrls = new Set(error.confirmedSchedule.naAttachments?.map((attachment) => attachment.documentUrl))
  const newlySaved = (refreshed.naAttachments ?? []).filter((attachment) => !confirmedUrls.has(attachment.documentUrl))
  return error.files.filter((file) => {
    const index = newlySaved.findIndex((attachment) => attachment.fileName === file.name && attachment.fileSize === file.size)
    if (index < 0) return true
    newlySaved.splice(index, 1)
    return false
  })
}

export async function uploadAttendanceFile(schedule: ScheduleRecord, file: File) {
  const video = file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name)
  for (let attempt = 0; ; attempt++) {
    try {
      return await uploadScheduleNa(schedule.id, file)
    } catch (error) {
      if (!video || !isAxiosError(error) || error.code !== "ERR_NETWORK") throw error
      const interrupted = new Error("A conexão caiu durante o envio do vídeo. Confira a conexão e toque em Reenviar pendentes.")
      if (attempt >= 2) throw interrupted
      await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)))
      const refreshed = await getScheduleForUploadRecovery(schedule.id)
      if (!refreshed?.data) throw interrupted
      const pending = new PendingScheduleUploadError(error, [file], schedule)
      if (!remainingScheduleUploads(pending, refreshed.data).length) return refreshed
    }
  }
}
