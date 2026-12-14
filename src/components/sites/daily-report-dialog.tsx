"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Camera,
  ClipboardCheck,
  FolderUp,
  Loader2,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  isImagePath,
  type DailyReportData,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"

interface DailyReportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  currentUserId: string
  canUploadFiles?: boolean
}

interface QueuedPhoto {
  id: string
  file: File
  previewUrl: string
}

const WEATHER_OPTIONS = [
  "Clear / Sunny",
  "Partly Cloudy",
  "Overcast",
  "Light Rain",
  "Heavy Rain",
  "Windy",
  "High Heat",
] as const

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_")
}

function getTodayIsoDate(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/**
 * Modal form for logging a structured Daily Site Report saved to site_updates
 * with type='report' and JSONB report_data plus optional site photos.
 */
export function DailyReportDialog({
  open,
  onOpenChange,
  siteId,
  currentUserId,
  canUploadFiles = true,
}: DailyReportDialogProps) {
  const router = useRouter()
  const photoInputRef = React.useRef<HTMLInputElement>(null)
  const cameraInputRef = React.useRef<HTMLInputElement>(null)

  const [reportDate, setReportDate] = React.useState<string>(getTodayIsoDate)
  const [weather, setWeather] = React.useState<string>("Clear / Sunny")
  const [workersCount, setWorkersCount] = React.useState<string>("24")
  const [workCompleted, setWorkCompleted] = React.useState<string>("")
  const [materialsUsed, setMaterialsUsed] = React.useState<string>("")
  const [delaysProblems, setDelaysProblems] = React.useState<string>("")
  const [photos, setPhotos] = React.useState<QueuedPhoto[]>([])
  const [submitting, setSubmitting] = React.useState<boolean>(false)
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const photosRef = React.useRef<QueuedPhoto[]>([])
  React.useEffect(() => {
    photosRef.current = photos
  }, [photos])

  React.useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl))
    }
  }, [])

  function clearPhotos() {
    setPhotos((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.previewUrl))
      return []
    })
  }

  function addPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return
    const next: QueuedPhoto[] = Array.from(fileList)
      .filter((file) => file.type.startsWith("image/") || isImagePath(file.name))
      .map((file) => ({
        id: `${file.name}-${file.size}-${crypto.randomUUID().slice(0, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }))
    setPhotos((prev) => [...prev, ...next])
    setError(null)
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }

  function resetForm() {
    setReportDate(getTodayIsoDate())
    setWeather("Clear / Sunny")
    setWorkersCount("24")
    setWorkCompleted("")
    setMaterialsUsed("")
    setDelaysProblems("")
    clearPhotos()
    setError(null)
    setStatusMessage(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!reportDate) {
      setError("Please select the report date.")
      return
    }
    if (!workCompleted.trim()) {
      setError("Please describe the work completed today.")
      return
    }

    const parsedWorkers = Number.parseInt(workersCount, 10)
    const cleanWorkers =
      Number.isFinite(parsedWorkers) && parsedWorkers >= 0 ? parsedWorkers : 0

    setSubmitting(true)
    try {
      const supabase = createClient()
      const uploadedPaths: string[] = []

      for (let i = 0; i < photos.length; i++) {
        const photo = photos[i]
        setStatusMessage(`Uploading photo ${i + 1} of ${photos.length}...`)
        const storagePath = `${siteId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${sanitizeFileName(photo.file.name)}`
        const { error: uploadError } = await supabase.storage
          .from("site-files")
          .upload(storagePath, photo.file, {
            cacheControl: "3600",
            upsert: false,
          })

        if (uploadError) {
          throw new Error(
            `Failed to upload "${photo.file.name}": ${uploadError.message}`
          )
        }
        uploadedPaths.push(storagePath)
      }

      setStatusMessage("Saving daily report...")

      const reportData: DailyReportData = {
        report_date: reportDate,
        weather,
        workers_count: cleanWorkers,
        work_completed: workCompleted.trim(),
        materials_used: materialsUsed.trim() || "Standard site consumables",
        delays_problems: delaysProblems.trim() || "None reported",
      }

      const serializedFileUrl =
        uploadedPaths.length === 0
          ? null
          : uploadedPaths.length === 1
            ? uploadedPaths[0]
            : JSON.stringify(uploadedPaths)

      const formattedDate = new Date(`${reportDate}T00:00:00`).toLocaleDateString(
        "en-IN",
        { day: "numeric", month: "short", year: "numeric" }
      )

      const summaryParts = [
        `${cleanWorkers} workers on site (${weather}).`,
        workCompleted.trim(),
      ]

      const { error: insertError } = await supabase
        .from("site_updates")
        .insert({
          site_id: siteId,
          author_id: currentUserId,
          type: "report",
          title: `Daily Site Report — ${formattedDate}`,
          description: summaryParts.join(" "),
          file_url: serializedFileUrl,
          report_data: reportData,
        })

      if (insertError) {
        throw new Error(insertError.message)
      }

      toast.success("Daily report submitted")
      resetForm()
      onOpenChange(false)
      router.refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not save daily report. Please try again."
      )
    } finally {
      setSubmitting(false)
      setStatusMessage(null)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          if (!nextOpen) setError(null)
          onOpenChange(nextOpen)
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardCheck className="size-5 text-safety" />
            New Daily Report
          </DialogTitle>
          <DialogDescription>
            Log daily manpower, weather, progress, materials, and delays. Managers are notified automatically.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="daily-report-date">Date</Label>
              <Input
                id="daily-report-date"
                type="date"
                required
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="daily-report-weather">Weather</Label>
              <Select
                value={weather}
                onValueChange={(val) => {
                  if (val) setWeather(val)
                }}
              >
                <SelectTrigger id="daily-report-weather" className="w-full">
                  <SelectValue placeholder="Weather" />
                </SelectTrigger>
                <SelectContent>
                  {WEATHER_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="daily-report-workers">Workers on site</Label>
              <Input
                id="daily-report-workers"
                type="number"
                min={0}
                max={5000}
                required
                value={workersCount}
                onChange={(e) => setWorkersCount(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="daily-report-work">Work completed</Label>
            <Textarea
              id="daily-report-work"
              rows={3}
              required
              placeholder="e.g., Completed Grid C2–D4 shear wall formwork and poured 38 m³ M40 concrete..."
              value={workCompleted}
              onChange={(e) => setWorkCompleted(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="daily-report-materials">Materials used</Label>
            <Textarea
              id="daily-report-materials"
              rows={2}
              placeholder="e.g., 38 m³ M40 RMC, 4.2 MT TMT Fe550D rebar, curing compound..."
              value={materialsUsed}
              onChange={(e) => setMaterialsUsed(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="daily-report-delays">Delays / problems</Label>
            <Textarea
              id="daily-report-delays"
              rows={2}
              placeholder="Describe any weather holds, RFI blockers, equipment downtime, or leave blank if none..."
              value={delaysProblems}
              onChange={(e) => setDelaysProblems(e.target.value)}
            />
          </div>

          {/* Optional Photos */}
          <div className="space-y-2">
            <Label>Site photos (optional)</Label>
            {!canUploadFiles ? (
              <p className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                Photo uploads disabled (requires Upload Photos &amp; Files permission).
              </p>
            ) : (
            <>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="hidden"
              onChange={(e) => {
                addPhotos(e.target.files)
                e.target.value = ""
              }}
            />
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                addPhotos(e.target.files)
                e.target.value = ""
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => cameraInputRef.current?.click()}
                className="h-9 gap-1.5 border-safety/40 bg-safety/5 hover:bg-safety/15"
              >
                <Camera className="size-4 text-safety" />
                <span>Take Photo</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => photoInputRef.current?.click()}
                className="h-9 gap-1.5"
              >
                <FolderUp className="size-4" />
                <span>Add Photos</span>
              </Button>
            </div>
            </>
            )}

            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photo.previewUrl}
                      alt={photo.file.name}
                      className="size-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => removePhoto(photo.id)}
                      aria-label={`Remove ${photo.file.name}`}
                      className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-safety text-safety-foreground hover:bg-safety/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>{statusMessage ?? "Saving..."}</span>
                </>
              ) : (
                "Submit Daily Report"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
