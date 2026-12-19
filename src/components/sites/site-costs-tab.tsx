"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Check,
  IndianRupee,
  Loader2,
  Pencil,
  PieChart as PieChartIcon,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react"
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { toast } from "sonner"
import { InfoTooltip } from "@/components/info-tooltip"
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
import {
  COST_CATEGORY_META,
  formatInr,
  formatShortDate,
  getTodayIsoDate,
  roundCurrency,
  sumRoundedCurrency,
  type CostCategory,
  type CostEntryWithAuthor,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface SiteCostsTabProps {
  siteId: string
  initialBudget: number
  currentUserId: string
  isManager: boolean
  canManageCosts: boolean
  costs: CostEntryWithAuthor[]
  migrationNotice?: string | null
}

const CATEGORY_OPTIONS: CostCategory[] = [
  "labour",
  "material",
  "equipment",
  "subcontractor",
  "other",
]

const subscribeNoop = () => () => {}

type DatePreset = "all" | "7d" | "30d" | "custom"

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + deltaDays)
  return d.toISOString().slice(0, 10)
}

function formatChartDay(dayIso: string): string {
  const d = new Date(`${dayIso}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return dayIso
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  })
}

export function SiteCostsTab({
  siteId,
  initialBudget,
  currentUserId,
  isManager,
  canManageCosts,
  costs,
  migrationNotice = null,
}: SiteCostsTabProps) {
  const router = useRouter()
  const hasMounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  )

  const todayIso = React.useMemo(() => getTodayIsoDate(), [])

  // Budget editing state (managers only)
  const [editingBudget, setEditingBudget] = React.useState(false)
  const [budgetInput, setBudgetInput] = React.useState(
    String(initialBudget || 0)
  )
  const [savingBudget, setSavingBudget] = React.useState(false)

  // Add cost form state
  const [workDate, setWorkDate] = React.useState(todayIso)
  const [category, setCategory] = React.useState<CostCategory>("labour")
  const [description, setDescription] = React.useState("")
  const [amount, setAmount] = React.useState("")
  const [quantity, setQuantity] = React.useState("")
  const [unit, setUnit] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [formError, setFormError] = React.useState<string | null>(null)

  // Filters
  const [categoryFilter, setCategoryFilter] = React.useState<"all" | CostCategory>(
    "all"
  )
  const [datePreset, setDatePreset] = React.useState<DatePreset>("all")
  const [customFrom, setCustomFrom] = React.useState("")
  const [customTo, setCustomTo] = React.useState("")

  // Edit / Delete cost entry state
  const [editingEntry, setEditingEntry] =
    React.useState<CostEntryWithAuthor | null>(null)
  const [editDate, setEditDate] = React.useState("")
  const [editCategory, setEditCategory] =
    React.useState<CostCategory>("labour")
  const [editDescription, setEditDescription] = React.useState("")
  const [editAmount, setEditAmount] = React.useState("")
  const [editQuantity, setEditQuantity] = React.useState("")
  const [editUnit, setEditUnit] = React.useState("")
  const [savingEdit, setSavingEdit] = React.useState(false)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  // Summary calculations across all entries for this site
  const totalSpent = React.useMemo(
    () => sumRoundedCurrency(costs.map((item) => Number(item.amount || 0))),
    [costs]
  )

  const spentToday = React.useMemo(
    () =>
      sumRoundedCurrency(
        costs
          .filter((item) => item.work_date === todayIso)
          .map((item) => Number(item.amount || 0))
      ),
    [costs, todayIso]
  )

  const budgetValue = roundCurrency(initialBudget || 0)
  const remainingBudget = roundCurrency(budgetValue - totalSpent)
  const budgetUsedPercent =
    budgetValue > 0 ? Math.round((totalSpent / budgetValue) * 1000) / 10 : 0
  const progressClamped = Math.min(100, Math.max(0, budgetUsedPercent))
  const isOver100 = budgetValue > 0 && budgetUsedPercent > 100
  const isOver80 = budgetValue > 0 && budgetUsedPercent > 80

  // Effective date range bounds
  const effectiveRange = React.useMemo(() => {
    if (datePreset === "7d") {
      return { from: shiftIsoDate(todayIso, -6), to: todayIso }
    }
    if (datePreset === "30d") {
      return { from: shiftIsoDate(todayIso, -29), to: todayIso }
    }
    if (datePreset === "custom") {
      return { from: customFrom || "", to: customTo || "" }
    }
    return { from: "", to: "" }
  }, [datePreset, customFrom, customTo, todayIso])

  const dateFilteredCosts = React.useMemo(() => {
    return costs.filter((entry) => {
      if (effectiveRange.from && entry.work_date < effectiveRange.from) {
        return false
      }
      if (effectiveRange.to && entry.work_date > effectiveRange.to) {
        return false
      }
      return true
    })
  }, [costs, effectiveRange])

  const tableFilteredCosts = React.useMemo(() => {
    if (categoryFilter === "all") return dateFilteredCosts
    return dateFilteredCosts.filter((entry) => entry.category === categoryFilter)
  }, [dateFilteredCosts, categoryFilter])

  const filteredTableTotal = React.useMemo(
    () =>
      sumRoundedCurrency(
        tableFilteredCosts.map((item) => Number(item.amount || 0))
      ),
    [tableFilteredCosts]
  )

  // Breakdown by category (donut chart)
  const categoryBreakdown = React.useMemo(() => {
    const grouped: Record<CostCategory, number[]> = {
      labour: [],
      material: [],
      equipment: [],
      subcontractor: [],
      other: [],
    }
    for (const item of dateFilteredCosts) {
      if (item.category in grouped) {
        grouped[item.category].push(Number(item.amount || 0))
      }
    }
    return CATEGORY_OPTIONS.map((cat) => ({
      category: cat,
      name: COST_CATEGORY_META[cat].label,
      value: sumRoundedCurrency(grouped[cat]),
      color: COST_CATEGORY_META[cat].color,
    }))
  }, [dateFilteredCosts])

  const nonZeroCategoryBreakdown = React.useMemo(
    () => categoryBreakdown.filter((item) => item.value > 0),
    [categoryBreakdown]
  )

  // Daily cost bar chart & Cumulative cost line chart
  const dailySeries = React.useMemo(() => {
    const byDay = new Map<string, number[]>()
    for (const item of dateFilteredCosts) {
      const list = byDay.get(item.work_date) ?? []
      list.push(Number(item.amount || 0))
      byDay.set(item.work_date, list)
    }

    const sortedDays = Array.from(byDay.keys()).sort()
    const series: {
      date: string
      label: string
      dailyCost: number
      cumulativeCost: number
    }[] = []
    let cumulativePaise = 0
    for (const day of sortedDays) {
      const dailyAmount = sumRoundedCurrency(byDay.get(day) ?? [])
      cumulativePaise += Math.round((dailyAmount + Number.EPSILON) * 100)
      series.push({
        date: day,
        label: formatChartDay(day),
        dailyCost: dailyAmount,
        cumulativeCost: cumulativePaise / 100,
      })
    }
    return series
  }, [dateFilteredCosts])

  async function handleSaveBudget(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isManager) return

    const parsed = roundCurrency(Number(budgetInput))
    if (!Number.isFinite(Number(budgetInput)) || parsed < 0) {
      toast.error("Please enter a valid non-negative budget amount.")
      return
    }

    setSavingBudget(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("sites")
        .update({ budget: parsed })
        .eq("id", siteId)

      if (error) {
        toast.error(error.message)
        return
      }

      toast.success(`Site budget updated to ${formatInr(parsed)}`)
      setEditingBudget(false)
      router.refresh()
    } catch {
      toast.error("Failed to update site budget.")
    } finally {
      setSavingBudget(false)
    }
  }

  async function handleAddCost(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFormError(null)

    if (!description.trim()) {
      setFormError("Please enter a cost description.")
      return
    }

    const parsedAmount = roundCurrency(Number(amount))
    if (!Number.isFinite(Number(amount)) || parsedAmount <= 0) {
      setFormError("Amount must be greater than ₹0.")
      return
    }

    const parsedQty = quantity.trim() ? Number(quantity) : null
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setFormError("Quantity must be a valid non-negative number.")
      return
    }

    setSubmitting(true)
    try {
      const supabase = createClient()
      const { error: insertError } = await supabase
        .from("cost_entries")
        .insert({
          site_id: siteId,
          work_date: workDate || todayIso,
          category,
          description: description.trim(),
          amount: parsedAmount,
          quantity: parsedQty,
          unit: unit.trim() || null,
          created_by: currentUserId,
        })

      if (insertError) {
        setFormError(insertError.message)
        return
      }

      setDescription("")
      setAmount("")
      setQuantity("")
      setUnit("")
      toast.success(`Cost entry (${formatInr(parsedAmount)}) recorded`)
      router.refresh()
    } catch {
      setFormError("Failed to add cost entry. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  function openEditDialog(entry: CostEntryWithAuthor) {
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
    if (!editingEntry) return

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
      const { error: updateError } = await supabase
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

      if (updateError) {
        toast.error(updateError.message)
        return
      }

      toast.success("Cost entry updated")
      setEditingEntry(null)
      router.refresh()
    } catch {
      toast.error("Failed to update cost entry.")
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteEntry(entryId: string) {
    setDeletingId(entryId)
    try {
      const supabase = createClient()
      const { error: deleteError } = await supabase
        .from("cost_entries")
        .delete()
        .eq("id", entryId)

      if (deleteError) {
        toast.error(deleteError.message)
        return
      }

      toast.success("Cost entry deleted")
      router.refresh()
    } catch {
      toast.error("Failed to delete cost entry.")
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{migrationNotice}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Total Spent So Far</span>
              <IndianRupee className="size-4 text-safety" />
            </CardDescription>
            <CardTitle className="text-xl font-bold tabular-nums">
              {formatInr(totalSpent)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {costs.length} cost {costs.length === 1 ? "entry" : "entries"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Spent Today</span>
              <TrendingUp className="size-4 text-sky-500" />
            </CardDescription>
            <CardTitle className="text-xl font-bold tabular-nums">
              {formatInr(spentToday)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {formatShortDate(todayIso)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Allocated Budget</span>
              <Wallet className="size-4 text-navy dark:text-slate-300" />
            </CardDescription>
            {editingBudget ? (
              <form onSubmit={handleSaveBudget} className="flex items-center gap-1.5 pt-1">
                <Input
                  type="number"
                  min="0"
                  step="1000"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="h-8 text-sm"
                  aria-label="Site budget in INR"
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={savingBudget}
                  className="size-8 shrink-0 bg-safety text-safety-foreground hover:bg-safety/90"
                  aria-label="Save budget"
                >
                  {savingBudget ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Check className="size-3.5" />
                  )}
                </Button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-xl font-bold tabular-nums">
                  {budgetValue > 0 ? formatInr(budgetValue) : "Not set"}
                </CardTitle>
                {isManager && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setBudgetInput(String(budgetValue))
                      setEditingBudget(true)
                    }}
                    className="size-7 text-muted-foreground hover:text-foreground"
                    aria-label="Edit site budget"
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                )}
              </div>
            )}
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {isManager ? "Click pencil to edit budget" : "Set by project manager"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Remaining</CardDescription>
            <CardTitle
              className={cn(
                "text-xl font-bold tabular-nums",
                budgetValue > 0 && remainingBudget < 0
                  ? "text-red-600 dark:text-red-400"
                  : "text-foreground"
              )}
            >
              {budgetValue > 0 ? formatInr(remainingBudget) : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {budgetValue > 0
              ? remainingBudget < 0
                ? `Over budget by ${formatInr(Math.abs(remainingBudget))}`
                : "Available balance"
              : "Set a budget to track balance"}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1 text-xs">
              <span>Budget Used</span>
              <InfoTooltip
                label="What is Budget Used?"
                text="Percentage of the site's total budget spent so far. Managers receive alerts when spend passes 80% and 100%."
              />
            </CardDescription>
            <CardTitle
              className={cn(
                "text-xl font-bold tabular-nums",
                isOver100
                  ? "text-red-600 dark:text-red-400"
                  : isOver80
                    ? "text-orange-600 dark:text-orange-400"
                    : "text-foreground"
              )}
            >
              {budgetValue > 0 ? `${budgetUsedPercent}%` : "—"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  isOver100
                    ? "bg-red-500"
                    : isOver80
                      ? "bg-orange-500"
                      : "bg-emerald-500"
                )}
                style={{ width: `${budgetValue > 0 ? progressClamped : 0}%` }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground">
              {isOver100
                ? "Over 100% budget limit"
                : isOver80
                  ? "Above 80% warning threshold"
                  : budgetValue > 0
                    ? "Within healthy budget"
                    : "No budget configured"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Add Cost Entry Form + Breakdown Donut */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4 text-safety" />
              Add Cost Entry
            </CardTitle>
            <CardDescription>
              {canManageCosts
                ? "Log labour, material, equipment, subcontractor, or site expenses in INR (₹)."
                : "You have view-only access to costs."}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            {!canManageCosts ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                You have view-only access to costs. Ask your manager to enable the <strong className="text-foreground">Manage Costs</strong> permission if you need to add or edit cost entries.
              </div>
            ) : (
            <form onSubmit={handleAddCost} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cost-date">Date</Label>
                  <Input
                    id="cost-date"
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cost-category">Category</Label>
                  <Select
                    value={category}
                    onValueChange={(val) => {
                      if (
                        val === "labour" ||
                        val === "material" ||
                        val === "equipment" ||
                        val === "subcontractor" ||
                        val === "other"
                      ) {
                        setCategory(val)
                      }
                    }}
                  >
                    <SelectTrigger id="cost-category" className="h-10 w-full">
                      <SelectValue placeholder="Category" />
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
                <Label htmlFor="cost-description">Description</Label>
                <Input
                  id="cost-description"
                  required
                  placeholder="e.g., M40 RMC concrete batch 15"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-10"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cost-amount">Amount (₹ INR)</Label>
                <Input
                  id="cost-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="e.g., 145000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cost-qty">Quantity (optional)</Label>
                  <Input
                    id="cost-qty"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g., 25"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cost-unit">Unit (optional)</Label>
                  <Input
                    id="cost-unit"
                    placeholder="e.g., m³, bags, shifts"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="h-10"
                  />
                </div>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <Button
                type="submit"
                disabled={submitting}
                className="h-11 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Saving Cost...</span>
                  </>
                ) : (
                  <>
                    <IndianRupee className="size-4" />
                    <span>Add Cost Entry</span>
                  </>
                )}
              </Button>
            </form>
            )}
          </CardContent>
        </Card>

        {/* Category Breakdown Donut */}
        <Card className="lg:col-span-7">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <PieChartIcon className="size-4 text-safety" />
              Spend Breakdown by Category
            </CardTitle>
            <CardDescription>
              Distribution of expenses across categories for the selected date range
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            {nonZeroCategoryBreakdown.length === 0 ? (
              <div className="flex h-64 items-center justify-center px-4 text-center text-sm text-muted-foreground">
                {costs.length === 0
                  ? canManageCosts
                    ? "No costs yet. Add your first cost entry on the left to see category totals."
                    : "No costs yet. Category totals will appear once your team logs site costs."
                  : "No cost entries match the current date filter. Try switching to All Dates."}
              </div>
            ) : (
              <div className="grid items-center gap-4 md:grid-cols-2">
                <div className="h-64 w-full">
                  {hasMounted ? (
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                      <PieChart>
                        <Pie
                          data={nonZeroCategoryBreakdown}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={56}
                          outerRadius={88}
                          paddingAngle={3}
                        >
                          {nonZeroCategoryBreakdown.map((entry) => (
                            <Cell key={entry.category} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(val) => formatInr(Number(val ?? 0))}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : null}
                </div>

                <div className="space-y-2.5">
                  {categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-muted/20 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="font-medium text-foreground">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatInr(item.value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Date Range + Category Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
            <div className="space-y-1">
              <Label htmlFor="cost-date-preset" className="text-xs">
                Date Range
              </Label>
              <Select
                value={datePreset}
                onValueChange={(val) => {
                  if (
                    val === "all" ||
                    val === "7d" ||
                    val === "30d" ||
                    val === "custom"
                  ) {
                    setDatePreset(val)
                  }
                }}
              >
                <SelectTrigger id="cost-date-preset" className="h-9 w-full sm:w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Dates</SelectItem>
                  <SelectItem value="7d">Last 7 Days</SelectItem>
                  <SelectItem value="30d">Last 30 Days</SelectItem>
                  <SelectItem value="custom">Custom Range</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {datePreset === "custom" && (
              <>
                <div className="space-y-1">
                  <Label htmlFor="cost-from-date" className="text-xs">
                    From
                  </Label>
                  <Input
                    id="cost-from-date"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-9"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cost-to-date" className="text-xs">
                    To
                  </Label>
                  <Input
                    id="cost-to-date"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-9"
                  />
                </div>
              </>
            )}

            <div className="space-y-1">
              <Label htmlFor="cost-cat-filter" className="text-xs">
                Category Filter
              </Label>
              <Select
                value={categoryFilter}
                onValueChange={(val) => {
                  if (
                    val === "all" ||
                    val === "labour" ||
                    val === "material" ||
                    val === "equipment" ||
                    val === "subcontractor" ||
                    val === "other"
                  ) {
                    setCategoryFilter(val)
                  }
                }}
              >
                <SelectTrigger id="cost-cat-filter" className="h-9 w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {CATEGORY_OPTIONS.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {COST_CATEGORY_META[cat].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="text-xs text-muted-foreground">
            Showing <strong className="text-foreground">{tableFilteredCosts.length}</strong>{" "}
            {tableFilteredCosts.length === 1 ? "entry" : "entries"} • Total:{" "}
            <strong className="text-foreground">{formatInr(filteredTableTotal)}</strong>
          </div>
        </CardContent>
      </Card>

      {/* Daily & Cumulative Cost Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Cost (₹)</CardTitle>
            <CardDescription>
              Daily site expenditure over the selected period
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {hasMounted && dailySeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={dailySeries}
                    margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) =>
                        `₹${Number(v) >= 100000 ? `${(Number(v) / 100000).toFixed(1)}L` : Math.round(Number(v) / 1000) + "k"}`
                      }
                    />
                    <Tooltip formatter={(val) => formatInr(Number(val ?? 0))} />
                    <Bar
                      dataKey="dailyCost"
                      name="Daily Spend"
                      fill="#ea580c"
                      radius={[5, 5, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  {costs.length === 0
                    ? "No costs yet. Add your first cost entry to see daily spend."
                    : "No daily spend data matches this date or category filter."}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cumulative Cost Curve (₹)</CardTitle>
            <CardDescription>
              Running cumulative spend across the selected period
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {hasMounted && dailySeries.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    data={dailySeries}
                    margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                    <YAxis
                      tick={{ fontSize: 11 }}
                      tickFormatter={(v) =>
                        `₹${Number(v) >= 100000 ? `${(Number(v) / 100000).toFixed(1)}L` : Math.round(Number(v) / 1000) + "k"}`
                      }
                    />
                    <Tooltip formatter={(val) => formatInr(Number(val ?? 0))} />
                    <Line
                      type="monotone"
                      dataKey="cumulativeCost"
                      name="Cumulative Spend"
                      stroke="#0f2942"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                  {costs.length === 0
                    ? "No costs yet. Add your first cost entry to see the cumulative cost curve."
                    : "No cumulative spend data matches this date or category filter."}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cost Entries Table (Desktop) & Cards (Mobile) */}
      <Card>
        <CardHeader className="border-b border-border/70 pb-4">
          <CardTitle className="text-base">Cost Ledger</CardTitle>
          <CardDescription>
            All recorded site expenditures with category breakdown, editor, and total
          </CardDescription>
        </CardHeader>

        <CardContent className="p-0">
          {tableFilteredCosts.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-muted-foreground">
              {costs.length === 0
                ? canManageCosts
                  ? "No costs yet. Add your first cost entry to see the totals."
                  : "No costs yet. Logged expenses and totals will appear here."
                : "No cost entries match your filters. Try clearing the date or category filter."}
            </div>
          ) : (
            <>
              {/* Mobile Cards (< md) */}
              <div className="divide-y divide-border/70 md:hidden">
                {tableFilteredCosts.map((entry) => {
                  const catMeta =
                    COST_CATEGORY_META[entry.category] ??
                    COST_CATEGORY_META.other
                  const canModify =
                    canManageCosts &&
                    (isManager || entry.created_by === currentUserId)
                  const isDeleting = deletingId === entry.id

                  return (
                    <div key={entry.id} className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="outline" className={catMeta.className}>
                          {catMeta.label}
                        </Badge>
                        <span className="text-sm font-bold tabular-nums text-foreground">
                          {formatInr(entry.amount)}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-foreground">
                        {entry.description}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {formatShortDate(entry.work_date)} •{" "}
                          {entry.quantity !== null
                            ? `${entry.quantity}${entry.unit ? ` ${entry.unit}` : ""} • `
                            : ""}
                          {entry.authorName}
                        </span>

                        {canModify && (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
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
                              disabled={isDeleting}
                              onClick={() => handleDeleteEntry(entry.id)}
                              aria-label={`Delete ${entry.description}`}
                              className="size-8 text-destructive"
                            >
                              {isDeleting ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="size-3.5" />
                              )}
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}

                <div className="flex items-center justify-between bg-muted/40 px-4 py-3 text-sm font-bold">
                  <span>Total (Filtered)</span>
                  <span className="tabular-nums">
                    {formatInr(filteredTableTotal)}
                  </span>
                </div>
              </div>

              {/* Desktop Table (md+) */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border/70 bg-muted/35 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Qty / Unit</th>
                      <th className="px-4 py-3">Logged By</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {tableFilteredCosts.map((entry) => {
                      const catMeta =
                        COST_CATEGORY_META[entry.category] ??
                        COST_CATEGORY_META.other
                      const canModify =
                        canManageCosts &&
                        (isManager || entry.created_by === currentUserId)
                      const isDeleting = deletingId === entry.id

                      return (
                        <tr key={entry.id} className="hover:bg-muted/20">
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {formatShortDate(entry.work_date)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="outline" className={catMeta.className}>
                              {catMeta.label}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 font-medium text-foreground">
                            {entry.description}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {entry.quantity !== null
                              ? `${entry.quantity}${entry.unit ? ` ${entry.unit}` : ""}`
                              : "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                            {entry.authorName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                            {formatInr(entry.amount)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right">
                            {canModify ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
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
                                  disabled={isDeleting}
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  aria-label={`Delete ${entry.description}`}
                                  className="size-8 text-muted-foreground hover:text-destructive"
                                >
                                  {isDeleting ? (
                                    <Loader2 className="size-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="size-3.5" />
                                  )}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border bg-muted/40 font-bold text-foreground">
                      <td colSpan={5} className="px-4 py-3 text-right text-xs uppercase">
                        Total ({tableFilteredCosts.length} entries)
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                        {formatInr(filteredTableTotal)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Edit Cost Entry Dialog */}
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
              Update amount, category, date, or quantities for this entry.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-cost-date">Date</Label>
                <Input
                  id="edit-cost-date"
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-cost-cat">Category</Label>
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
                  <SelectTrigger id="edit-cost-cat" className="w-full">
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
              <Label htmlFor="edit-cost-desc">Description</Label>
              <Input
                id="edit-cost-desc"
                required
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-cost-amount">Amount (₹ INR)</Label>
              <Input
                id="edit-cost-amount"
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
                <Label htmlFor="edit-cost-qty">Quantity</Label>
                <Input
                  id="edit-cost-qty"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-cost-unit">Unit</Label>
                <Input
                  id="edit-cost-unit"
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
