"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Trash2,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
  COST_CATEGORY_META,
  formatInr,
  formatShortDate,
  roundCurrency,
  sumRoundedCurrency,
  type CostCategory,
  type CostEntryWithSite,
  type SiteSummary,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"

const CATEGORY_OPTIONS: CostCategory[] = [
  "labour",
  "material",
  "equipment",
  "subcontractor",
  "other",
]

interface ApprovalsQueueProps {
  initialEntries: CostEntryWithSite[]
  sites: SiteSummary[]
  currentUserId: string
  initialSiteFilter?: string
  migrationNotice?: string | null
  readOnly?: boolean
}

/**
 * Manager approval queue for pending cost entries across all construction sites.
 */
export function ApprovalsQueue({
  initialEntries,
  sites,
  currentUserId,
  initialSiteFilter = "all",
  migrationNotice = null,
  readOnly = false,
}: ApprovalsQueueProps) {
  const router = useRouter()
  const [entries, setEntries] =
    React.useState<CostEntryWithSite[]>(initialEntries)
  const [siteFilter, setSiteFilter] = React.useState<string>(() =>
    initialSiteFilter !== "all" &&
    sites.some((s) => s.id === initialSiteFilter)
      ? initialSiteFilter
      : "all"
  )
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])
  const [processingIds, setProcessingIds] = React.useState<string[]>([])

  // Reject dialog state
  const [rejectingEntry, setRejectingEntry] =
    React.useState<CostEntryWithSite | null>(null)
  const [rejectionReason, setRejectionReason] = React.useState("")
  const [submittingReject, setSubmittingReject] = React.useState(false)

  // Edit dialog state
  const [editingEntry, setEditingEntry] =
    React.useState<CostEntryWithSite | null>(null)
  const [editDate, setEditDate] = React.useState("")
  const [editCategory, setEditCategory] =
    React.useState<CostCategory>("labour")
  const [editDescription, setEditDescription] = React.useState("")
  const [editAmount, setEditAmount] = React.useState("")
  const [editQuantity, setEditQuantity] = React.useState("")
  const [editUnit, setEditUnit] = React.useState("")
  const [savingEdit, setSavingEdit] = React.useState(false)

  const filteredEntries = React.useMemo(() => {
    if (siteFilter === "all") return entries
    return entries.filter((entry) => entry.site_id === siteFilter)
  }, [entries, siteFilter])

  const totalPendingAmount = React.useMemo(
    () =>
      sumRoundedCurrency(
        filteredEntries.map((item) => Number(item.amount || 0))
      ),
    [filteredEntries]
  )

  const selectedVisibleIds = React.useMemo(
    () =>
      selectedIds.filter((id) => filteredEntries.some((entry) => entry.id === id)),
    [filteredEntries, selectedIds]
  )

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  function toggleSelectAllVisible() {
    if (
      filteredEntries.length > 0 &&
      selectedVisibleIds.length === filteredEntries.length
    ) {
      const visibleSet = new Set(filteredEntries.map((e) => e.id))
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)))
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...filteredEntries.map((e) => e.id)]))
      )
    }
  }

  function notifyApprovalsChanged() {
    window.dispatchEvent(new Event("sitesync:cost-approvals-updated"))
    router.refresh()
  }

  async function handleApproveIds(ids: string[]) {
    if (readOnly || ids.length === 0) return
    setProcessingIds((prev) => [...prev, ...ids])
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("cost_entries")
        .update({
          status: "approved",
          approved_by: currentUserId,
          approved_at: new Date().toISOString(),
          rejection_reason: null,
        })
        .in("id", ids)

      if (error) {
        toast.error(error.message)
        return
      }

      const idSet = new Set(ids)
      setEntries((prev) => prev.filter((item) => !idSet.has(item.id)))
      setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)))
      toast.success(
        ids.length === 1
          ? "Cost entry approved"
          : `${ids.length} cost entries approved`
      )
      notifyApprovalsChanged()
    } catch {
      toast.error("Failed to approve cost entries.")
    } finally {
      setProcessingIds((prev) => prev.filter((id) => !ids.includes(id)))
    }
  }

  async function handleConfirmReject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || !rejectingEntry) return

    setSubmittingReject(true)
    try {
      const supabase = createClient()
      const trimmedReason = rejectionReason.trim() || null
      const { error } = await supabase
        .from("cost_entries")
        .update({
          status: "rejected",
          approved_by: currentUserId,
          approved_at: new Date().toISOString(),
          rejection_reason: trimmedReason,
        })
        .eq("id", rejectingEntry.id)

      if (error) {
        toast.error(error.message)
        return
      }

      setEntries((prev) => prev.filter((item) => item.id !== rejectingEntry.id))
      setSelectedIds((prev) => prev.filter((id) => id !== rejectingEntry.id))
      toast.success("Cost entry rejected")
      setRejectingEntry(null)
      setRejectionReason("")
      notifyApprovalsChanged()
    } catch {
      toast.error("Failed to reject cost entry.")
    } finally {
      setSubmittingReject(false)
    }
  }

  function openEditDialog(entry: CostEntryWithSite) {
    if (readOnly) return
    setEditingEntry(entry)
    setEditDate(entry.work_date)
    setEditCategory(entry.category)
    setEditDescription(entry.description)
    setEditAmount(String(entry.amount))
    setEditQuantity(entry.quantity !== null ? String(entry.quantity) : "")
    setEditUnit(entry.unit ?? "")
  }

  async function handleSaveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (readOnly || !editingEntry) return

    if (!editDescription.trim()) {
      toast.error("Description is required.")
      return
    }
    const parsedAmount = roundCurrency(Number(editAmount))
    if (!Number.isFinite(Number(editAmount)) || parsedAmount <= 0) {
      toast.error("Amount must be greater than ₹0.")
      return
    }
    const parsedQty = editQuantity.trim() ? Number(editQuantity) : null
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      toast.error("Quantity must be a valid non-negative number.")
      return
    }

    setSavingEdit(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("cost_entries")
        .update({
          work_date: editDate,
          category: editCategory,
          description: editDescription.trim(),
          amount: parsedAmount,
          quantity: parsedQty,
          unit: editUnit.trim() || null,
        })
        .eq("id", editingEntry.id)

      if (error) {
        toast.error(error.message)
        return
      }

      setEntries((prev) =>
        prev.map((item) =>
          item.id === editingEntry.id
            ? {
                ...item,
                work_date: editDate,
                category: editCategory,
                description: editDescription.trim(),
                amount: parsedAmount,
                quantity: parsedQty,
                unit: editUnit.trim() || null,
              }
            : item
        )
      )
      toast.success("Cost entry updated")
      setEditingEntry(null)
      notifyApprovalsChanged()
    } catch {
      toast.error("Failed to update cost entry.")
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteEntry(entry: CostEntryWithSite) {
    if (readOnly) return
    setProcessingIds((prev) => [...prev, entry.id])
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("cost_entries")
        .delete()
        .eq("id", entry.id)

      if (error) {
        toast.error(error.message)
        return
      }

      setEntries((prev) => prev.filter((item) => item.id !== entry.id))
      setSelectedIds((prev) => prev.filter((id) => id !== entry.id))
      toast.success("Cost entry deleted")
      notifyApprovalsChanged()
    } catch {
      toast.error("Failed to delete cost entry.")
    } finally {
      setProcessingIds((prev) => prev.filter((id) => id !== entry.id))
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">
            Cost Approvals
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Review pending cost entries submitted by site engineers before they count toward site spend and budgets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="gap-1.5 border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-amber-800 dark:text-amber-300"
          >
            <Clock className="size-3.5" />
            {filteredEntries.length}{" "}
            {filteredEntries.length === 1 ? "pending" : "pending"}
          </Badge>
          <Badge variant="outline" className="px-2.5 py-1 tabular-nums">
            Total: {formatInr(totalPendingAmount)}
          </Badge>
        </div>
      </div>

      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{migrationNotice}</span>
        </div>
      )}

      {/* Filter & Bulk Action Toolbar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              value={siteFilter}
              onValueChange={(val) => {
                if (val) setSiteFilter(val)
              }}
            >
              <SelectTrigger
                aria-label="Filter pending approvals by site"
                className="h-9 w-full sm:w-56"
              >
                <span className="truncate">
                  {siteFilter === "all"
                    ? "All Sites"
                    : sites.find((s) => s.id === siteFilter)?.name ??
                      "All Sites"}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sites</SelectItem>
                {sites.map((site) => (
                  <SelectItem key={site.id} value={site.id}>
                    {site.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {filteredEntries.length > 0 && !readOnly && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleSelectAllVisible}
                className="h-9 text-xs"
              >
                {selectedVisibleIds.length === filteredEntries.length
                  ? "Clear selection"
                  : `Select all (${filteredEntries.length})`}
              </Button>
            )}
          </div>

          {filteredEntries.length > 0 && !readOnly && (
            <Button
              type="button"
              size="sm"
              disabled={
                selectedVisibleIds.length === 0 ||
                selectedVisibleIds.some((id) => processingIds.includes(id))
              }
              onClick={() => handleApproveIds(selectedVisibleIds)}
              className="h-9 gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
            >
              <CheckCircle2 className="size-4" />
              <span>Approve selected ({selectedVisibleIds.length})</span>
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Pending Entries List */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Pending Cost Entries</CardTitle>
          <CardDescription>
            {readOnly
              ? "Pending cost entries across all sites (read-only demo)"
              : "Approve, reject, edit, or delete entries across all sites"}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {filteredEntries.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
              <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-6" />
              </div>
              <p className="text-base font-semibold text-foreground">
                No pending cost approvals
              </p>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                {entries.length === 0
                  ? "All submitted cost entries have been reviewed. New entries from site engineers will appear here."
                  : "No pending entries match the selected site filter."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="divide-y divide-border/70 md:hidden">
                {filteredEntries.map((entry) => {
                  const catMeta =
                    COST_CATEGORY_META[entry.category] ??
                    COST_CATEGORY_META.other
                  const isSelected = selectedIds.includes(entry.id)
                  const isBusy = processingIds.includes(entry.id)

                  return (
                    <div key={entry.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={readOnly || isBusy}
                            onChange={() => toggleSelect(entry.id)}
                            aria-label={`Select ${entry.description}`}
                            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-safety"
                          />
                          <div className="space-y-1">
                            <Link
                              href={`/sites/${entry.site_id}?tab=costs`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-safety hover:underline"
                            >
                              <Building2 className="size-3" />
                              <span>{entry.siteName}</span>
                            </Link>
                            <div>
                              <Badge
                                variant="outline"
                                className={catMeta.className}
                              >
                                {catMeta.label}
                              </Badge>
                            </div>
                          </div>
                        </div>

                        <span className="text-sm font-bold tabular-nums text-foreground">
                          {formatInr(entry.amount)}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-foreground">
                        {entry.description}
                      </p>

                      <p className="text-xs text-muted-foreground">
                        {formatShortDate(entry.work_date)} • Submitted by{" "}
                        <span className="font-medium text-foreground">
                          {entry.authorName}
                        </span>
                        {entry.quantity !== null
                          ? ` • ${entry.quantity}${entry.unit ? ` ${entry.unit}` : ""}`
                          : ""}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={readOnly || isBusy}
                            onClick={() => handleApproveIds([entry.id])}
                            className="h-8 gap-1 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                          >
                            {isBusy ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Check className="size-3.5" />
                            )}
                            <span>Approve</span>
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={readOnly || isBusy}
                            onClick={() => {
                              setRejectingEntry(entry)
                              setRejectionReason("")
                            }}
                            className="h-8 gap-1 border-destructive/30 text-xs text-destructive hover:bg-destructive/10"
                          >
                            <XCircle className="size-3.5" />
                            <span>Reject</span>
                          </Button>
                        </div>

                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={readOnly || isBusy}
                            onClick={() => openEditDialog(entry)}
                            aria-label={`Edit ${entry.description}`}
                            className="size-8"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={readOnly || isBusy}
                            onClick={() => handleDeleteEntry(entry)}
                            aria-label={`Delete ${entry.description}`}
                            className="size-8 text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/70 bg-muted/35 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <tr>
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            filteredEntries.length > 0 &&
                            selectedVisibleIds.length === filteredEntries.length
                          }
                          disabled={readOnly}
                          onChange={toggleSelectAllVisible}
                          aria-label="Select all pending entries"
                          className="size-4 cursor-pointer accent-safety"
                        />
                      </th>
                      <th className="px-4 py-3">Site</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Submitted By</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {filteredEntries.map((entry) => {
                      const catMeta =
                        COST_CATEGORY_META[entry.category] ??
                        COST_CATEGORY_META.other
                      const isSelected = selectedIds.includes(entry.id)
                      const isBusy = processingIds.includes(entry.id)

                      return (
                        <tr key={entry.id} className="hover:bg-muted/20">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              disabled={readOnly || isBusy}
                              onChange={() => toggleSelect(entry.id)}
                              aria-label={`Select ${entry.description}`}
                              className="size-4 cursor-pointer accent-safety"
                            />
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <Link
                              href={`/sites/${entry.site_id}?tab=costs`}
                              className="font-medium text-foreground hover:text-safety hover:underline"
                            >
                              {entry.siteName}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {formatShortDate(entry.work_date)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              variant="outline"
                              className={catMeta.className}
                            >
                              {catMeta.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">
                              {entry.description}
                            </p>
                            {entry.quantity !== null && (
                              <p className="text-xs text-muted-foreground">
                                {entry.quantity}
                                {entry.unit ? ` ${entry.unit}` : ""}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {entry.authorName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                            {formatInr(entry.amount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                disabled={readOnly || isBusy}
                                onClick={() => handleApproveIds([entry.id])}
                                className="h-8 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                              >
                                {isBusy ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Check className="size-3.5" />
                                )}
                                <span>Approve</span>
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={readOnly || isBusy}
                                onClick={() => {
                                  setRejectingEntry(entry)
                                  setRejectionReason("")
                                }}
                                className="h-8 gap-1 border-destructive/30 px-2.5 text-xs text-destructive hover:bg-destructive/10"
                              >
                                <XCircle className="size-3.5" />
                                <span>Reject</span>
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={readOnly || isBusy}
                                onClick={() => openEditDialog(entry)}
                                aria-label={`Edit ${entry.description}`}
                                className="size-8 text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                disabled={readOnly || isBusy}
                                onClick={() => handleDeleteEntry(entry)}
                                aria-label={`Delete ${entry.description}`}
                                className="size-8 text-muted-foreground hover:text-destructive"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Reject Dialog */}
      <Dialog
        open={Boolean(rejectingEntry)}
        onOpenChange={(open) => {
          if (!submittingReject && !open) {
            setRejectingEntry(null)
            setRejectionReason("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Cost Entry</DialogTitle>
            <DialogDescription>
              {rejectingEntry
                ? `Reject "${rejectingEntry.description}" (${formatInr(rejectingEntry.amount)}). You can include an optional reason so the engineer can fix and resubmit it.`
                : "Provide an optional rejection reason."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmReject} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="queue-reject-reason">Reason (optional)</Label>
              <Textarea
                id="queue-reject-reason"
                rows={3}
                placeholder="e.g., Duplicate bill or missing material quantity..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submittingReject}
                onClick={() => {
                  setRejectingEntry(null)
                  setRejectionReason("")
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submittingReject}
                variant="destructive"
              >
                {submittingReject ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Rejecting...</span>
                  </>
                ) : (
                  "Confirm Reject"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Pending Cost Entry Dialog */}
      <Dialog
        open={Boolean(editingEntry)}
        onOpenChange={(open) => {
          if (!savingEdit && !open) setEditingEntry(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Cost Entry</DialogTitle>
            <DialogDescription>
              Update amount, category, date, or quantities before approving.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="queue-edit-date">Date</Label>
                <Input
                  id="queue-edit-date"
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="queue-edit-cat">Category</Label>
                <Select
                  value={editCategory}
                  onValueChange={(val) => {
                    if (
                      val === "labour" ||
                      val === "material" ||
                      val === "equipment" ||
                      val === "subcontractor" ||
                      val === "other"
                    ) {
                      setEditCategory(val)
                    }
                  }}
                >
                  <SelectTrigger id="queue-edit-cat" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORY_OPTIONS.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {COST_CATEGORY_META[cat].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="queue-edit-desc">Description</Label>
              <Input
                id="queue-edit-desc"
                required
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="queue-edit-amount">Amount (₹ INR)</Label>
              <Input
                id="queue-edit-amount"
                type="number"
                step="0.01"
                min="1"
                required
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="queue-edit-qty">Quantity</Label>
                <Input
                  id="queue-edit-qty"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="queue-edit-unit">Unit</Label>
                <Input
                  id="queue-edit-unit"
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditingEntry(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingEdit}
                className="bg-safety text-safety-foreground hover:bg-safety/90"
              >
                {savingEdit ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
