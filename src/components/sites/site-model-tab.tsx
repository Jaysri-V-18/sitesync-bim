"use client"

import * as React from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Box,
  Loader2,
  RefreshCw,
  UploadCloud,
} from "lucide-react"
import { toast } from "sonner"
import type { BimFocusRequest } from "@/components/sites/ifc-viewer-canvas"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { getFileDisplayName, type IssueWithDetails } from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

const DynamicIfcViewer = dynamic(
  () =>
    import("@/components/sites/ifc-viewer-canvas").then(
      (mod) => mod.IfcViewerCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-[460px] w-full rounded-xl sm:h-[560px]" />
      </div>
    ),
  }
)

interface SiteModelTabProps {
  siteId: string
  siteName: string
  currentUserId: string
  ifcFileUrl: string | null
  ifcSignedUrl: string | null
  isManager: boolean
  canManageIssues?: boolean
  canUploadFiles?: boolean
  issues: IssueWithDetails[]
  focusRequest?: BimFocusRequest | null
  isActiveTab?: boolean
}

function sanitizeIfcName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_")
}

/**
 * 3D Model tab handling manager IFC uploads to 'ifc-models' and
 * client-only 3D IFC rendering.
 */
export function SiteModelTab({
  siteId,
  siteName,
  currentUserId,
  ifcFileUrl,
  ifcSignedUrl,
  isManager,
  canManageIssues = true,
  canUploadFiles = true,
  issues,
  focusRequest = null,
  isActiveTab = true,
}: SiteModelTabProps) {
  const router = useRouter()
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleIfcSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return

    if (!file.name.toLowerCase().endsWith(".ifc")) {
      const msg = "Please select a valid .ifc BIM model file."
      setError(msg)
      toast.error(msg)
      return
    }

    setError(null)
    setUploading(true)

    try {
      const supabase = createClient()
      const storagePath = `${siteId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${sanitizeIfcName(file.name)}`

      const { error: uploadError } = await supabase.storage
        .from("ifc-models")
        .upload(storagePath, file, {
          cacheControl: "3600",
          upsert: false,
        })

      if (uploadError) {
        throw new Error(uploadError.message)
      }

      const { error: updateError } = await supabase
        .from("sites")
        .update({ ifc_file_url: storagePath })
        .eq("id", siteId)

      if (updateError) {
        throw new Error(updateError.message)
      }

      toast.success(`Uploaded ${file.name} for ${siteName}`)
      router.refresh()
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to upload IFC model."
      setError(message)
      toast.error(message)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      {/* Manager Upload Input (hidden) */}
      {isManager && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".ifc"
          className="hidden"
          onChange={handleIfcSelected}
        />
      )}

      {/* Model Header Bar */}
      <Card>
        <CardHeader className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-safety/15 text-safety">
              <Box className="size-5" />
            </div>
            <div className="min-w-0">
              <CardTitle className="text-base">3D BIM (IFC) Model</CardTitle>
              <CardDescription className="truncate">
                {ifcFileUrl
                  ? `Active model: ${getFileDisplayName(ifcFileUrl)}`
                  : "No IFC file uploaded for this construction site yet"}
              </CardDescription>
            </div>
          </div>

          {isManager && ifcSignedUrl && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="h-9 gap-1.5 self-start sm:self-auto"
            >
              {uploading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Uploading IFC...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="size-3.5" />
                  <span>Replace .ifc</span>
                </>
              )}
            </Button>
          )}
        </CardHeader>

        {error && (
          <CardContent className="pt-0 pb-4">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Viewer or Empty State */}
      {ifcSignedUrl ? (
        <DynamicIfcViewer
          key={ifcSignedUrl}
          ifcSignedUrl={ifcSignedUrl}
          modelName={siteName}
          siteId={siteId}
          currentUserId={currentUserId}
          canManageIssues={canManageIssues}
          canUploadFiles={canUploadFiles}
          issues={issues}
          focusRequest={focusRequest}
          isActiveTab={isActiveTab}
        />
      ) : (
        <Card className="border-dashed">
          <CardHeader className="items-center py-14 text-center">
            <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
              <Box className="size-6" />
            </div>
            <CardTitle className="text-lg">No 3D BIM model uploaded</CardTitle>
            <CardDescription className="max-w-md">
              {isManager
                ? "Upload an Industry Foundation Classes (.ifc) file to inspect the 3D building model, click elements for properties, and cut section planes."
                : "Your project manager has not uploaded a 3D BIM (.ifc) model for this site yet."}
            </CardDescription>
            {isManager && (
              <div className="pt-4">
                <Button
                  type="button"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-10 gap-2 bg-safety text-safety-foreground hover:bg-safety/90"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      <span>Uploading IFC...</span>
                    </>
                  ) : (
                    <>
                      <UploadCloud className="size-4" />
                      <span>Upload .ifc Model</span>
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardHeader>
        </Card>
      )}
    </div>
  )
}
