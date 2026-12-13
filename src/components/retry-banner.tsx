"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"

interface RetryBannerProps {
  title?: string
  message: string
}

/**
 * Displays a clear error banner with a working Retry action that refreshes server data.
 */
export function RetryBanner({
  title = "Could not load data",
  message,
}: RetryBannerProps) {
  const router = useRouter()
  const [retrying, startTransition] = React.useTransition()

  function handleRetry() {
    startTransition(() => {
      router.refresh()
    })
  }

  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3.5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0">
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-xs break-words opacity-90">{message}</p>
        </div>
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleRetry}
        disabled={retrying}
        className="h-8 shrink-0 gap-1.5 self-start border-destructive/30 bg-background/80 text-destructive hover:bg-destructive/15 sm:self-auto"
      >
        <RefreshCw className={retrying ? "size-3.5 animate-spin" : "size-3.5"} />
        <span>{retrying ? "Retrying..." : "Retry"}</span>
      </Button>
    </div>
  )
}
