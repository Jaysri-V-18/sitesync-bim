"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  CloudSun,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  UploadCloud,
  User,
  Users,
  X,
} from "lucide-react"
import { DailyReportDialog } from "@/components/sites/daily-report-dialog"
import {
  PhotoLightbox,
  type LightboxPhoto,
} from "@/components/sites/photo-lightbox"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  formatFileSize,
  formatRelativeTime,
  formatShortDate,
  isImagePath,
  parseDailyReportData,
  UPDATE_TYPE_META,
  type SiteUpdateType,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface QueuedFile {
  id: string
  file: File
  isImage: boolean
  previewUrl: string | null
}

interface SiteUpdatesTabProps {
  siteId: string
  currentUserId: string
  canSubmitReports: boolean
  canUploadFiles: boolean
  updates: SiteUpdateWithFiles[]
}

const UPDATE_TYPES: {
  value: SiteUpdateType
  label: string
  icon: React.ComponentType<{ className?: string }>
}[] = [
  { value: "photo", label: "Photo", icon: Camera },
  { value: "report", label: "Report", icon: FileText },
  { value: "document", label: "Document", icon: FileSpreadsheet },
]

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_")
}

/**
 * Updates tab featuring a mobile-friendly drag/drop + camera upload form,
 * chronological updates feed with thumbnails, and a full-size photo lightbox.
 */
export function SiteUpdatesTab({
  siteId,
  currentUserId,
  canSubmitReports,
  canUploadFiles,
  updates,
}: SiteUpdatesTabProps) {
  const router = useRouter()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const cameraInputRef = React.useRef<HTMLInputElement>(null)

  const availableTypes = React.useMemo(
    () =>
      UPDATE_TYPES.filter((opt) =>
        opt.value === "report" ? canSubmitReports : canUploadFiles
      ),
    [canSubmitReports, canUploadFiles]
  )

  const [type, setType] = React.useState<SiteUpdateType>(
    canUploadFiles ? "photo" : "report"
  )
  const activeType = availableTypes.some((o) => o.value === type)
    ? type
    : (availableTypes[0]?.value ?? "photo")
  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [queuedFiles, setQueuedFiles] = React.useState<QueuedFile[]>([])
  const [isDragging, setIsDragging] = React.useState(false)
  const [submitting, setSubmitting] = React.useState(false)
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [successNotice, setSuccessNotice] = React.useState(false)

  // Lightbox state across all photos in the feed
  const [lightboxIndex, setLightboxIndex] = React.useState<number | null>(null)
  const [dailyReportOpen, setDailyReportOpen] = React.useState(false)
  const [expandedReports, setExpandedReports] = React.useState<
    Record<string, boolean>
  >({})

  function toggleReportExpanded(updateId: string) {
    setExpandedReports((prev) => ({
      ...prev,
      [updateId]: !prev[updateId],
    }))
  }

  // Track latest queued files in a ref so unmount cleanup can revoke object URLs
  const queuedRef = React.useRef<QueuedFile[]>([])
  React.useEffect(() => {
    queuedRef.current = queuedFiles
  }, [queuedFiles])
  React.useEffect(() => {
    return () => {
      queuedRef.current.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
    }
  }, [])

  const allLightboxPhotos = React.useMemo<LightboxPhoto[]>(() => {
    const photos: LightboxPhoto[] = []
    for (const update of updates) {
      const meta = `${update.authorName} • ${formatRelativeTime(update.created_at)}`
      for (const file of update.files) {
        if (file.isImage && file.signedUrl) {
          photos.push({
            url: file.signedUrl,
            name: file.name,
            title: update.title,
            meta,
          })
        }
      }
    }
    return photos
  }, [updates])

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return

    const additions: QueuedFile[] = Array.from(fileList).map((file) => {
      const isImg =
        file.type.startsWith("image/") || isImagePath(file.name)
      return {
        id: `${file.name}-${file.size}-${crypto.randomUUID().slice(0, 8)}`,
        file,
        isImage: isImg,
        previewUrl: isImg ? URL.createObjectURL(file) : null,
      }
    })

    setQueuedFiles((prev) => [...prev, ...additions])
    setSuccessNotice(false)
    setError(null)
  }

  function removeQueuedFile(id: string) {
    setQueuedFiles((prev) => {
      const target = prev.find((item) => item.id === id)
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((item) => item.id !== id)
    })
  }

  function clearQueue() {
    setQueuedFiles((prev) => {
      prev.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl)
      })
      return []
    })
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
    addFiles(event.dataTransfer.files)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSuccessNotice(false)

    if (!title.trim()) {
      setError("Please enter a title for this site update.")
      return
    }

    setSubmitting(true)
    try {
      const supabase = createClient()
      const uploadedPaths: string[] = []

      for (let i = 0; i < queuedFiles.length; i++) {
        const item = queuedFiles[i]
        setStatusMessage(
          `Uploading file ${i + 1} of ${queuedFiles.length}...`
        )
        const storagePath = `${siteId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${sanitizeFileName(item.file.name)}`
        const { error: uploadError } = await supabase.storage
          .from("site-files")
          .upload(storagePath, item.file, {
            cacheControl: "3600",
            upsert: false,
          })

        if (uploadError) {
          throw new Error(
            `Failed to upload "${item.file.name}": ${uploadError.message}`
          )
        }
        uploadedPaths.push(storagePath)
      }

      setStatusMessage("Saving site update...")
      const serializedFileUrl =
        uploadedPaths.length === 0
          ? null
          : uploadedPaths.length === 1
            ? uploadedPaths[0]
            : JSON.stringify(uploadedPaths)

      const { error: insertError } = await supabase
        .from("site_updates")
        .insert({
          site_id: siteId,
          author_id: currentUserId,
          type: activeType,
          title: title.trim(),
          description: description.trim() || null,
          file_url: serializedFileUrl,
        })

      if (insertError) {
        throw new Error(insertError.message)
      }

      setTitle("")
      setDescription("")
      clearQueue()
      setSuccessNotice(true)
      toast.success("Site update posted")
      router.refresh()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to post site update. Please try again."
      )
    } finally {
      setSubmitting(false)
      setStatusMessage(null)
    }
  }

  function openPhotoInLightbox(signedUrl: string) {
    const idx = allLightboxPhotos.findIndex((p) => p.url === signedUrl)
    if (idx !== -1) {
      setLightboxIndex(idx)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Upload Form (Mobile-First) */}
      <Card className="lg:col-span-5 lg:self-start">
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="flex items-center gap-2 text-base">
            <UploadCloud className="size-4 text-safety" />
            Post Field Update
          </CardTitle>
          <CardDescription>
            {availableTypes.length > 0
              ? "Upload site progress photos, daily reports, or engineering documents"
              : "You have view-only access to updates and file uploads"}
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-5">
          {availableTypes.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground">
              You have view-only access to field updates and uploads. Ask your manager to enable <strong className="text-foreground">Upload Photos &amp; Files</strong> or <strong className="text-foreground">Submit Daily Reports</strong> on the Team page.
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Update Type Selector */}
            <div className="space-y-1.5">
              <Label>Update type</Label>
              <div
                className={cn(
                  "grid gap-2",
                  availableTypes.length === 1
                    ? "grid-cols-1"
                    : availableTypes.length === 2
                      ? "grid-cols-2"
                      : "grid-cols-3"
                )}
              >
                {availableTypes.map((option) => {
                  const Icon = option.icon
                  const selected = activeType === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setType(option.value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex h-10 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-medium transition-colors sm:text-sm",
                        selected
                          ? "border-safety bg-safety/10 text-foreground ring-1 ring-safety/40"
                          : "border-border bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-4",
                          selected ? "text-safety" : "text-muted-foreground"
                        )}
                      />
                      <span>{option.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="update-title">Title</Label>
              <Input
                id="update-title"
                required
                placeholder="e.g., Level 5 slab reinforcement inspection"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  setSuccessNotice(false)
                }}
                className="h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="update-description">Notes / Description</Label>
              <Textarea
                id="update-description"
                rows={3}
                placeholder="Add observations, grid references, or inspection summary..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {/* Drag & Drop + Mobile Camera Inputs */}
            {canUploadFiles ? (
            <div className="space-y-2.5">
              <Label>Photos &amp; Documents</Label>

              {/* Hidden file inputs: camera capture & multi-file picker */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ""
                }}
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ""
                }}
              />

              {/* Mobile-friendly Quick Action Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => cameraInputRef.current?.click()}
                  className="h-11 gap-2 border-safety/40 bg-safety/5 text-foreground hover:bg-safety/15"
                >
                  <Camera className="size-4 text-safety" />
                  <span>Take Photo</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-11 gap-2"
                >
                  <FolderUp className="size-4 text-navy dark:text-slate-200" />
                  <span>Choose Files</span>
                </Button>
              </div>

              {/* Drag and Drop Area */}
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors",
                  isDragging
                    ? "border-safety bg-safety/10"
                    : "border-border bg-muted/25 hover:border-safety/50 hover:bg-muted/40"
                )}
              >
                <UploadCloud className="size-6 text-muted-foreground" />
                <p className="text-xs font-medium text-foreground">
                  Drag &amp; drop multiple photos or documents here
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Supports JPG, PNG, WEBP, PDF, DOC, XLS
                </p>
              </div>
            </div>
            ) : (
              <p className="rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                File attachments disabled (view-only access to photo &amp; document uploads).
              </p>
            )}

            {/* Queued Files Preview */}
            {queuedFiles.length > 0 && (
              <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-foreground">
                    {queuedFiles.length}{" "}
                    {queuedFiles.length === 1 ? "file" : "files"} attached
                  </span>
                  <button
                    type="button"
                    onClick={clearQueue}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    Clear all
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {queuedFiles.map((item) => (
                    <div
                      key={item.id}
                      className="group relative overflow-hidden rounded-lg border border-border bg-card"
                    >
                      {item.isImage && item.previewUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="aspect-square w-full object-cover"
                        />
                      ) : (
                        <div className="flex aspect-square flex-col items-center justify-center gap-1 p-2 text-center">
                          <FileText className="size-6 text-muted-foreground" />
                          <span className="line-clamp-2 text-[10px] leading-tight text-foreground">
                            {item.file.name}
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            {formatFileSize(item.file.size)}
                          </span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => removeQueuedFile(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-destructive"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {successNotice && (
              <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="size-4 shrink-0" />
                Update uploaded and posted to site feed
              </div>
            )}

            <Button
              type="submit"
              disabled={submitting}
              className="h-11 w-full bg-safety text-safety-foreground hover:bg-safety/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>{statusMessage ?? "Uploading..."}</span>
                </>
              ) : (
                "Post Site Update"
              )}
            </Button>
          </form>
          )}
        </CardContent>
      </Card>

      {/* Past Updates Feed */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold tracking-tight text-foreground">
              Past Site Updates
            </h3>
            <span className="text-xs text-muted-foreground">
              {updates.length} {updates.length === 1 ? "entry" : "entries"}
            </span>
          </div>
          {canSubmitReports ? (
            <Button
              type="button"
              size="sm"
              onClick={() => setDailyReportOpen(true)}
              className="gap-1.5 bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
            >
              <ClipboardCheck className="size-4" />
              <span>New Daily Report</span>
            </Button>
          ) : (
            <span className="text-xs text-muted-foreground">
              View-only access for daily reports
            </span>
          )}
        </div>

        {updates.length === 0 ? (
          <Card className="border-dashed">
            <CardHeader className="items-center py-12 text-center">
              <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                <ImageIcon className="size-5" />
              </div>
              <CardTitle className="text-base">No site updates yet</CardTitle>
              <CardDescription className="max-w-sm">
                {canUploadFiles || canSubmitReports
                  ? "Use the form to upload progress photos from your camera or attach daily site reports."
                  : "Updates, photos, and daily reports submitted for this site will appear here."}
              </CardDescription>
              {canSubmitReports && (
                <div className="pt-3">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setDailyReportOpen(true)}
                    className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
                  >
                    <ClipboardCheck className="size-4" />
                    <span>New Daily Report</span>
                  </Button>
                </div>
              )}
            </CardHeader>
          </Card>
        ) : (
          <div className="space-y-4">
            {updates.map((update) => {
              const typeMeta = UPDATE_TYPE_META[update.type]
              const reportData =
                update.type === "report"
                  ? parseDailyReportData(update.report_data)
                  : null
              const isExpanded = Boolean(expandedReports[update.id])
              const imageFiles = update.files.filter(
                (f) => f.isImage && f.signedUrl
              )
              const documentFiles = update.files.filter(
                (f) => !f.isImage && f.signedUrl
              )

              return (
                <Card key={update.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="outline" className={typeMeta.className}>
                        {typeMeta.label}
                      </Badge>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <User className="size-3.5" />
                          {update.authorName}
                        </span>
                        <span
                          className="inline-flex items-center gap-1"
                          title={new Date(update.created_at).toLocaleString()}
                        >
                          <Clock className="size-3.5" />
                          {formatRelativeTime(update.created_at)}
                        </span>
                      </div>
                    </div>
                    <CardTitle className="pt-1 text-base font-semibold">
                      {update.title}
                    </CardTitle>
                    {update.description && (
                      <CardDescription className="whitespace-pre-line text-sm text-muted-foreground">
                        {update.description}
                      </CardDescription>
                    )}

                    {reportData && (
                      <div className="pt-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/30 px-3 py-2 text-xs">
                          <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                            <span>
                              Date:{" "}
                              <strong className="text-foreground">
                                {formatShortDate(reportData.report_date)}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <CloudSun className="size-3.5 text-safety" />
                              <strong className="text-foreground">
                                {reportData.weather || "—"}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="size-3.5 text-navy dark:text-slate-300" />
                              <strong className="text-foreground">
                                {reportData.workers_count}
                              </strong>{" "}
                              workers
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleReportExpanded(update.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 font-medium text-safety hover:underline"
                          >
                            <span>
                              {isExpanded ? "Hide details" : "Expand report"}
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="size-3.5" />
                            ) : (
                              <ChevronDown className="size-3.5" />
                            )}
                          </button>
                        </div>

                        {isExpanded && (
                          <dl className="mt-2 grid gap-2.5 rounded-lg border border-border/70 bg-card/80 p-3 text-xs sm:grid-cols-2">
                            <div className="sm:col-span-2">
                              <dt className="font-semibold text-foreground">
                                Work Completed
                              </dt>
                              <dd className="mt-0.5 whitespace-pre-line text-muted-foreground">
                                {reportData.work_completed || "—"}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-foreground">
                                Materials Used
                              </dt>
                              <dd className="mt-0.5 whitespace-pre-line text-muted-foreground">
                                {reportData.materials_used || "—"}
                              </dd>
                            </div>
                            <div>
                              <dt className="font-semibold text-foreground">
                                Delays / Problems
                              </dt>
                              <dd className="mt-0.5 whitespace-pre-line text-muted-foreground">
                                {reportData.delays_problems || "None reported"}
                              </dd>
                            </div>
                          </dl>
                        )}
                      </div>
                    )}
                  </CardHeader>

                  {(imageFiles.length > 0 || documentFiles.length > 0) && (
                    <CardContent className="space-y-3 pt-0">
                      {/* Image Thumbnails */}
                      {imageFiles.length > 0 && (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                          {imageFiles.map((img) => (
                            <button
                              key={img.path}
                              type="button"
                              onClick={() => openPhotoInLightbox(img.signedUrl)}
                              className="group relative aspect-square overflow-hidden rounded-lg border border-border bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.signedUrl}
                                alt={img.name}
                                loading="lazy"
                                className="size-full object-cover transition-transform duration-200 group-hover:scale-105"
                              />
                              <span className="sr-only">
                                View {img.name} full size
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Document Attachments */}
                      {documentFiles.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {documentFiles.map((doc) => (
                            <a
                              key={doc.path}
                              href={doc.signedUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-safety/50 hover:bg-muted"
                            >
                              <FileText className="size-3.5 text-safety" />
                              <span className="max-w-48 truncate">
                                {doc.name}
                              </span>
                              <ExternalLink className="size-3 text-muted-foreground" />
                            </a>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  )}
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Full-Size Photo Lightbox */}
      <PhotoLightbox
        photos={allLightboxPhotos}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />

      <DailyReportDialog
        open={dailyReportOpen}
        onOpenChange={setDailyReportOpen}
        siteId={siteId}
        currentUserId={currentUserId}
        canUploadFiles={canUploadFiles}
      />
    </div>
  )
}
