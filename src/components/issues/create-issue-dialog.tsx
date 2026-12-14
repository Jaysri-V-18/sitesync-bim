"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Box,
  Camera,
  ImagePlus,
  Loader2,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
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
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ISSUE_SEVERITY_META, type IssueSeverity } from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

export interface LinkedBimElement {
  id: string
  label: string
  type?: string
}

interface CreateIssueDialogProps {
  siteId: string
  currentUserId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  ifcElement?: LinkedBimElement | null
  canUploadFiles?: boolean
  onCreated?: () => void
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_")
}

/**
 * Modal form to create a site issue (standalone or linked to a selected 3D BIM element)
 * with optional photo upload to the 'site-files' bucket.
 */
export function CreateIssueDialog({
  siteId,
  currentUserId,
  open,
  onOpenChange,
  ifcElement,
  canUploadFiles = true,
  onCreated,
}: CreateIssueDialogProps) {
  const router = useRouter()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const cameraInputRef = React.useRef<HTMLInputElement>(null)

  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [severity, setSeverity] = React.useState<IssueSeverity>("medium")
  const [photoFile, setPhotoFile] = React.useState<File | null>(null)
  const [photoPreviewUrl, setPhotoPreviewUrl] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const previewRef = React.useRef<string | null>(null)
  React.useEffect(() => {
    previewRef.current = photoPreviewUrl
  }, [photoPreviewUrl])

  React.useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  function clearPhoto() {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(null)
    setPhotoPreviewUrl(null)
  }

  function resetForm() {
    setTitle("")
    setDescription("")
    setSeverity("medium")
    clearPhoto()
    setError(null)
  }

  function handleDialogOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen)
    if (!nextOpen) {
      resetForm()
    }
  }

  function handleSelectPhoto(fileList: FileList | null) {
    const file = fileList?.[0]
    if (!file) return
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    setPhotoFile(file)
    setPhotoPreviewUrl(URL.createObjectURL(file))
    setError(null)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!title.trim()) {
      setError("Please provide an issue title.")
      return
    }

    setSubmitting(true)
    try {
      const supabase = createClient()
      let uploadedPhotoPath: string | null = null

      if (photoFile) {
        const storagePath = `${siteId}/issues/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${sanitizeFileName(photoFile.name)}`
        const { error: uploadError } = await supabase.storage
          .from("site-files")
          .upload(storagePath, photoFile, {
            cacheControl: "3600",
            upsert: false,
          })

        if (uploadError) {
          throw new Error(`Photo upload failed: ${uploadError.message}`)
        }
        uploadedPhotoPath = storagePath
      }

      const { error: insertError } = await supabase.from("issues").insert({
        site_id: siteId,
        created_by: currentUserId,
        title: title.trim(),
        description: description.trim() || null,
        severity,
        status: "open",
        ifc_element_id: ifcElement?.id ?? null,
        photo_url: uploadedPhotoPath,
      })

      if (insertError) {
        throw new Error(insertError.message)
      }

      toast.success("Issue created")
      resetForm()
      onOpenChange(false)
      onCreated?.()
      router.refresh()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to create issue."
      setError(message)
      toast.error(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {ifcElement ? "Create BIM Issue" : "Create Site Issue"}
          </DialogTitle>
          <DialogDescription>
            {ifcElement
              ? "Log a field or design clash issue tied to the selected 3D BIM element."
              : "Log a general field issue, RFI, or safety observation for this site."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {ifcElement && (
            <div className="flex items-center gap-2 rounded-lg border border-safety/30 bg-safety/10 px-3 py-2 text-xs">
              <Box className="size-4 shrink-0 text-safety" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">
                  {ifcElement.label}
                </p>
                <p className="truncate font-mono text-[11px] text-muted-foreground">
                  {ifcElement.type ? `${ifcElement.type} · ` : ""}ID:{" "}
                  {ifcElement.id}
                </p>
              </div>
              <Badge
                variant="outline"
                className="shrink-0 border-safety/30 text-[10px] text-safety"
              >
                3D Linked
              </Badge>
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

          <div className="space-y-1.5">
            <Label htmlFor="issue-title">Title</Label>
            <Input
              id="issue-title"
              required
              placeholder="e.g., Beam clash with chilled water duct"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="issue-severity">Severity</Label>
            <Select
              value={severity}
              onValueChange={(val) => {
                if (
                  val === "low" ||
                  val === "medium" ||
                  val === "high" ||
                  val === "critical"
                ) {
                  setSeverity(val)
                }
              }}
            >
              <SelectTrigger id="issue-severity" className="h-9 w-full">
                <span>{ISSUE_SEVERITY_META[severity].label}</span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low (Yellow)</SelectItem>
                <SelectItem value="medium">Medium (Orange)</SelectItem>
                <SelectItem value="high">High (Red)</SelectItem>
                <SelectItem value="critical">Critical (Red)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="issue-description">Description</Label>
            <Textarea
              id="issue-description"
              rows={3}
              placeholder="Describe the field observation, grid location, or required action..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Photo attachment (optional)</Label>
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
              className="hidden"
              onChange={(e) => {
                handleSelectPhoto(e.target.files)
                e.target.value = ""
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleSelectPhoto(e.target.files)
                e.target.value = ""
              }}
            />

            {photoPreviewUrl ? (
              <div className="relative w-32 overflow-hidden rounded-lg border border-border bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoPreviewUrl}
                  alt={photoFile?.name ?? "Issue photo preview"}
                  className="aspect-square w-full object-cover"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  aria-label="Remove photo"
                  className="absolute top-1 right-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white hover:bg-destructive"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => cameraInputRef.current?.click()}
                  className="h-10 gap-1.5 text-xs"
                >
                  <Camera className="size-3.5 text-safety" />
                  <span>Take Photo</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 gap-1.5 text-xs"
                >
                  <ImagePlus className="size-3.5" />
                  <span>Choose Photo</span>
                </Button>
              </div>
            )}
            </>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDialogOpenChange(false)}
              disabled={submitting}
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
                  Saving...
                </>
              ) : (
                "Create Issue"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
