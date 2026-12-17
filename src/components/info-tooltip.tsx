"use client"

import * as React from "react"
import { Info } from "lucide-react"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

interface InfoTooltipProps {
  text: string
  label?: string
  side?: "top" | "bottom" | "left" | "right"
  className?: string
  iconClassName?: string
}

/**
 * Small info-icon tooltip that works on hover/focus (desktop) and tap (mobile),
 * while stopping click propagation so it can safely sit inside clickable cards or links.
 */
export function InfoTooltip({
  text,
  label = "More info",
  side = "top",
  className,
  iconClassName,
}: InfoTooltipProps) {
  const [open, setOpen] = React.useState(false)
  const openedAtRef = React.useRef<number>(0)

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      openedAtRef.current = Date.now()
    }
    setOpen(nextOpen)
  }

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
    event.stopPropagation()

    // On touch devices, tapping may trigger focus/open right before click;
    // avoid immediately closing a tooltip that opened in the last 150ms.
    if (open && Date.now() - openedAtRef.current < 150) {
      return
    }
    setOpen((prev) => !prev)
  }

  return (
    <Tooltip open={open} onOpenChange={handleOpenChange}>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            onClick={handleClick}
            className={cn(
              "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              className
            )}
          />
        }
      >
        <Info className={cn("size-3.5", iconClassName)} aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={6}
        className="max-w-64 text-left leading-relaxed font-normal"
      >
        {text}
      </TooltipContent>
    </Tooltip>
  )
}
