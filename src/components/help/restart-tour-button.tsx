"use client"

import { Compass } from "lucide-react"
import { Button } from "@/components/ui/button"

/**
 * Triggers the guided tour overlay managed by AppShell.
 */
export function RestartTourButton() {
  return (
    <Button
      type="button"
      onClick={() => window.dispatchEvent(new Event("sitesync:start-tour"))}
      className="h-9 gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
    >
      <Compass className="size-4" />
      <span>Take the tour</span>
    </Button>
  )
}
