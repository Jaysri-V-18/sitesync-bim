"use client"

import * as React from "react"
import {
  ChevronLeft,
  ChevronRight,
  Download,
  X,
} from "lucide-react"
import { Button } from "@/components/ui/button"

export interface LightboxPhoto {
  url: string
  name: string
  title: string
  meta: string
}

interface PhotoLightboxProps {
  photos: LightboxPhoto[]
  activeIndex: number | null
  onClose: () => void
  onChangeIndex: (nextIndex: number) => void
}

/**
 * Full-size photo lightbox supporting keyboard navigation and mobile swipe/tap controls.
 */
export function PhotoLightbox({
  photos,
  activeIndex,
  onClose,
  onChangeIndex,
}: PhotoLightboxProps) {
  const isOpen = activeIndex !== null && photos[activeIndex] !== undefined

  React.useEffect(() => {
    if (!isOpen || activeIndex === null) return

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose()
      } else if (event.key === "ArrowLeft" && photos.length > 1) {
        onChangeIndex((activeIndex! - 1 + photos.length) % photos.length)
      } else if (event.key === "ArrowRight" && photos.length > 1) {
        onChangeIndex((activeIndex! + 1) % photos.length)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen, activeIndex, photos.length, onClose, onChangeIndex])

  if (!isOpen || activeIndex === null) return null

  const current = photos[activeIndex]
  const hasMultiple = photos.length > 1

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo preview: ${current.name}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3 backdrop-blur-xs sm:p-6"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex items-center justify-between gap-3 pb-3 text-white"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{current.title}</p>
          <p className="truncate text-xs text-white/70">
            {current.name} • {current.meta}
            {hasMultiple ? ` • ${activeIndex + 1} of ${photos.length}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={current.url}
            target="_blank"
            rel="noopener noreferrer"
            download={current.name}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/20"
          >
            <Download className="size-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close lightbox"
            className="size-9 text-white hover:bg-white/15 hover:text-white"
          >
            <X className="size-5" />
          </Button>
        </div>
      </div>

      {/* Image Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex min-h-0 flex-1 items-center justify-center"
      >
        {hasMultiple && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() =>
              onChangeIndex((activeIndex - 1 + photos.length) % photos.length)
            }
            aria-label="Previous photo"
            className="absolute left-1 z-10 size-10 rounded-full bg-black/50 text-white hover:bg-black/75 hover:text-white sm:left-3"
          >
            <ChevronLeft className="size-6" />
          </Button>
        )}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.url}
          alt={current.name}
          className="max-h-[82vh] max-w-full rounded-lg object-contain shadow-2xl"
        />

        {hasMultiple && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onChangeIndex((activeIndex + 1) % photos.length)}
            aria-label="Next photo"
            className="absolute right-1 z-10 size-10 rounded-full bg-black/50 text-white hover:bg-black/75 hover:text-white sm:right-3"
          >
            <ChevronRight className="size-6" />
          </Button>
        )}
      </div>
    </div>
  )
}
