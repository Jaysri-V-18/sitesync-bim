"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Loader2, Plus } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"

/**
 * Modal dialog allowing managers to create a new construction site in Supabase.
 */
export function AddSiteDialog() {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [location, setLocation] = React.useState("")
  const [client, setClient] = React.useState("")
  const [startDate, setStartDate] = React.useState("")
  const [endDate, setEndDate] = React.useState("")
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  function resetForm() {
    setName("")
    setLocation("")
    setClient("")
    setStartDate("")
    setEndDate("")
    setError(null)
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen) {
      resetForm()
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (startDate && endDate && endDate < startDate) {
      setError("End date cannot be earlier than start date.")
      return
    }

    setSubmitting(true)
    try {
      const supabase = createClient()
      const { error: insertError } = await supabase.from("sites").insert({
        name: name.trim(),
        location: location.trim(),
        client: client.trim(),
        start_date: startDate || null,
        end_date: endDate || null,
        status: "active",
        progress_percent: 0,
      })

      if (insertError) {
        setError(insertError.message)
        return
      }

      toast.success(`Site "${name.trim()}" created`)
      setOpen(false)
      resetForm()
      router.refresh()
    } catch {
      setError("Could not create site. Please verify your connection and permissions.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button className="h-9 gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90" />
        }
      >
        <Plus className="size-4" />
        <span>Add New Site</span>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add New Construction Site</DialogTitle>
          <DialogDescription>
            Register a new site to track progress updates, field issues, and 3D IFC models.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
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
            <Label htmlFor="site-name">Site name</Label>
            <Input
              id="site-name"
              required
              placeholder="e.g., Chennai Metro Tower"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="site-location">Location</Label>
            <Input
              id="site-location"
              required
              placeholder="e.g., Guindy, Chennai, TN"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="site-client">Client</Label>
            <Input
              id="site-client"
              required
              placeholder="e.g., Chennai Metro Rail Corp"
              value={client}
              onChange={(e) => setClient(e.target.value)}
              className="h-9"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="site-start-date">Start date</Label>
              <Input
                id="site-start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-9"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="site-end-date">End date</Label>
              <Input
                id="site-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-9"
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
            >
              {submitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating...
                </>
              ) : (
                "Create Site"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
