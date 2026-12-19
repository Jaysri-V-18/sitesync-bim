"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  IndianRupee,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  User,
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
import { exportDailyTasksToCsv } from "@/lib/export-data"
import {
  DAILY_TASK_STATUS_META,
  formatInr,
  formatShortDate,
  getTodayIsoDate,
  isApprovedCostEntry,
  sumRoundedCurrency,
  type CostEntryWithAuthor,
  type DailyTaskStatus,
  type DailyTaskWithAuthor,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface SiteDailyLogTabProps {
  siteId: string
  siteName?: string
  currentUserId: string
  isManager: boolean
  canManageDailyLog: boolean
  tasks: DailyTaskWithAuthor[]
  costs: CostEntryWithAuthor[]
  migrationNotice?: string | null
}

interface DayGroup {
  date: string
  tasks: DailyTaskWithAuthor[]
  dayCost: number
  runningCost: number
}

export function SiteDailyLogTab({
  siteId,
  siteName = "site",
  currentUserId,
  isManager,
  canManageDailyLog,
  tasks,
  costs,
  migrationNotice = null,
}: SiteDailyLogTabProps) {
  const router = useRouter()

  const [workDate, setWorkDate] = React.useState<string>(getTodayIsoDate)
  const [taskTitle, setTaskTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [quantity, setQuantity] = React.useState("")
  const [unit, setUnit] = React.useState("")
  const [status, setStatus] = React.useState<DailyTaskStatus>("completed")
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const [editingTask, setEditingTask] =
    React.useState<DailyTaskWithAuthor | null>(null)
  const [editDate, setEditDate] = React.useState("")
  const [editTitle, setEditTitle] = React.useState("")
  const [editDescription, setEditDescription] = React.useState("")
  const [editQuantity, setEditQuantity] = React.useState("")
  const [editUnit, setEditUnit] = React.useState("")
  const [editStatus, setEditStatus] =
    React.useState<DailyTaskStatus>("completed")
  const [savingEdit, setSavingEdit] = React.useState(false)
  const [deletingId, setDeletingId] = React.useState<string | null>(null)

  const dayTimeline = React.useMemo<DayGroup[]>(() => {
    const tasksByDate = new Map<string, DailyTaskWithAuthor[]>()
    const costByDate = new Map<string, number>()
    const allDates = new Set<string>()

    for (const task of tasks) {
      allDates.add(task.work_date)
      const list = tasksByDate.get(task.work_date) ?? []
      list.push(task)
      tasksByDate.set(task.work_date, list)
    }

    for (const cost of costs) {
      if (!isApprovedCostEntry(cost)) continue
      allDates.add(cost.work_date)
      costByDate.set(
        cost.work_date,
        sumRoundedCurrency([
          costByDate.get(cost.work_date) ?? 0,
          Number(cost.amount || 0),
        ])
      )
    }

    // Compute running totals chronologically (oldest -> newest)
    const ascDates = Array.from(allDates).sort()
    const runningMap = new Map<string, number>()
    let runningPaise = 0
    for (const d of ascDates) {
      const dayAmt = costByDate.get(d) ?? 0
      runningPaise += Math.round((dayAmt + Number.EPSILON) * 100)
      runningMap.set(d, runningPaise / 100)
    }

    // Return newest first
    return ascDates.reverse().map((date) => ({
      date,
      tasks: (tasksByDate.get(date) ?? []).sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
      dayCost: costByDate.get(date) ?? 0,
      runningCost: runningMap.get(date) ?? 0,
    }))
  }, [tasks, costs])

  async function handleAddTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!taskTitle.trim()) {
      setError("Please enter a task title.")
      return
    }

    const parsedQty = quantity.trim() ? Number(quantity) : null
    if (parsedQty !== null && (!Number.isFinite(parsedQty) || parsedQty < 0)) {
      setError("Quantity must be a valid non-negative number.")
      return
    }

    setSubmitting(true)
    try {
      const supabase = createClient()
      const { error: insertError } = await supabase
        .from("daily_tasks")
        .insert({
          site_id: siteId,
          work_date: workDate || getTodayIsoDate(),
          task_title: taskTitle.trim(),
          description: description.trim() || null,
          quantity: parsedQty,
          unit: unit.trim() || null,
          status,
          created_by: currentUserId,
        })

      if (insertError) {
        setError(insertError.message)
        return
      }

      setTaskTitle("")
      setDescription("")
      setQuantity("")
      setUnit("")
      setStatus("completed")
      toast.success("Daily task added to log")
      router.refresh()
    } catch {
      setError("Failed to log task. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  function openEditDialog(task: DailyTaskWithAuthor) {
    setEditingTask(task)
    setEditDate(task.work_date)
    setEditTitle(task.task_title)
    setEditDescription(task.description ?? "")
    setEditQuantity(task.quantity !== null ? String(task.quantity) : "")
    setEditUnit(task.unit ?? "")
    setEditStatus(task.status)
  }

  async function handleSaveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingTask) return
    if (!editTitle.trim()) {
      toast.error("Task title is required.")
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
        .from("daily_tasks")
        .update({
          work_date: editDate,
          task_title: editTitle.trim(),
          description: editDescription.trim() || null,
          quantity: parsedQty,
          unit: editUnit.trim() || null,
          status: editStatus,
        })
        .eq("id", editingTask.id)

      if (updateError) {
        toast.error(updateError.message)
        return
      }

      toast.success("Daily task updated")
      setEditingTask(null)
      router.refresh()
    } catch {
      toast.error("Failed to update task.")
    } finally {
      setSavingEdit(false)
    }
  }

  async function handleDeleteTask(taskId: string) {
    setDeletingId(taskId)
    try {
      const supabase = createClient()
      const { error: deleteError } = await supabase
        .from("daily_tasks")
        .delete()
        .eq("id", taskId)

      if (deleteError) {
        toast.error(deleteError.message)
        return
      }

      toast.success("Daily task deleted")
      router.refresh()
    } catch {
      toast.error("Failed to delete task.")
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-5">
      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{migrationNotice}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Add Daily Task Form (or View-Only Note) */}
        <Card className="lg:col-span-5 lg:self-start">
          <CardHeader className="border-b border-border/70 pb-4">
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="size-4 text-safety" />
              Log Daily Work
            </CardTitle>
            <CardDescription>
              {canManageDailyLog
                ? "Record completed or ongoing work items for any site day."
                : "You have view-only access to the daily work log."}
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-5">
            {!canManageDailyLog ? (
              <div className="rounded-lg border border-dashed border-border bg-muted/20 p-4 text-xs text-muted-foreground">
                You have view-only access to daily work logs. Ask your manager to enable the <strong className="text-foreground">Daily Work Log</strong> permission on the Team page if you need to add or edit tasks.
              </div>
            ) : (
            <form onSubmit={handleAddTask} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="task-work-date">Work Date</Label>
                  <Input
                    id="task-work-date"
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="task-status">Status</Label>
                  <Select
                    value={status}
                    onValueChange={(val) => {
                      if (val === "completed" || val === "in_progress") {
                        setStatus(val)
                      }
                    }}
                  >
                    <SelectTrigger id="task-status" className="h-10 w-full">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="completed">Completed</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-title">Task Title</Label>
                <Input
                  id="task-title"
                  required
                  placeholder="e.g., Level 12 shear wall concrete pour"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  className="h-10"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="task-qty">Quantity (optional)</Label>
                  <Input
                    id="task-qty"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g., 42.5"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="h-10"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="task-unit">Unit (optional)</Label>
                  <Input
                    id="task-unit"
                    placeholder="e.g., m³, MT, sq.m"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="h-10"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-desc">Notes / Description</Label>
                <Textarea
                  id="task-desc"
                  rows={3}
                  placeholder="Grid lines, quality checks, or crew details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span>{error}</span>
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
                    <span>Saving Task...</span>
                  </>
                ) : (
                  <>
                    <Plus className="size-4" />
                    <span>Add Task</span>
                  </>
                )}
              </Button>
            </form>
            )}
          </CardContent>
        </Card>

        {/* Day-by-Day Timeline */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold tracking-tight text-foreground">
                Day-by-Day Work &amp; Cost Timeline
              </h3>
              <p className="text-xs text-muted-foreground">
                Tasks completed and cumulative spend grouped by date (newest first)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={tasks.length === 0}
                onClick={() => {
                  exportDailyTasksToCsv(siteName, tasks)
                  toast.success("Daily log exported as CSV")
                }}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="size-3.5 text-safety" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {dayTimeline.length === 0 ? (
            <Card className="border-dashed">
              <CardHeader className="items-center py-12 text-center">
                <div className="mb-2 flex size-11 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                  <ClipboardList className="size-5" />
                </div>
                <CardTitle className="text-base">No daily tasks yet</CardTitle>
                <CardDescription className="max-w-sm">
                  {canManageDailyLog
                    ? "No work logged yet. Use the form on the left to record today's first task and quantity."
                    : "No work logged yet. Daily tasks recorded by your site team will appear here."}
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <div className="space-y-4">
              {dayTimeline.map((group) => (
                <Card key={group.date}>
                  <CardHeader className="border-b border-border/70 bg-muted/25 py-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarDays className="size-4 text-safety" />
                        <span className="text-sm font-semibold text-foreground">
                          {formatShortDate(group.date)}
                        </span>
                        <Badge variant="secondary" className="text-[11px]">
                          {group.tasks.length}{" "}
                          {group.tasks.length === 1 ? "task" : "tasks"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground">
                          <IndianRupee className="size-3 text-safety" />
                          Day: {formatInr(group.dayCost)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-md border border-navy/20 bg-navy/10 px-2 py-1 font-semibold text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200">
                          Running Total: {formatInr(group.runningCost)}
                        </span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4">
                    {group.tasks.length === 0 ? (
                      <p className="text-xs italic text-muted-foreground">
                        No work tasks logged on this date — cost entries totaling{" "}
                        {formatInr(group.dayCost)} were recorded.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {group.tasks.map((task) => {
                          const statusMeta =
                            DAILY_TASK_STATUS_META[task.status] ??
                            DAILY_TASK_STATUS_META.completed
                          const canModify =
                            canManageDailyLog &&
                            (isManager || task.created_by === currentUserId)
                          const isDeleting = deletingId === task.id

                          return (
                            <div
                              key={task.id}
                              className="flex flex-col gap-2 rounded-lg border border-border/80 bg-background/70 p-3 sm:flex-row sm:items-start sm:justify-between"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge
                                    variant="outline"
                                    className={cn("gap-1", statusMeta.className)}
                                  >
                                    {task.status === "completed" ? (
                                      <CheckCircle2 className="size-3" />
                                    ) : (
                                      <Clock3 className="size-3" />
                                    )}
                                    {statusMeta.label}
                                  </Badge>

                                  {task.quantity !== null && (
                                    <Badge
                                      variant="secondary"
                                      className="font-mono text-[11px]"
                                    >
                                      {task.quantity}
                                      {task.unit ? ` ${task.unit}` : ""}
                                    </Badge>
                                  )}
                                </div>

                                <p className="text-sm font-semibold text-foreground">
                                  {task.task_title}
                                </p>

                                {task.description && (
                                  <p className="whitespace-pre-line text-xs text-muted-foreground">
                                    {task.description}
                                  </p>
                                )}

                                <div className="flex items-center gap-1.5 pt-0.5 text-[11px] text-muted-foreground">
                                  <User className="size-3" />
                                  <span>Logged by {task.authorName}</span>
                                </div>
                              </div>

                              {canModify && (
                                <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => openEditDialog(task)}
                                    aria-label={`Edit ${task.task_title}`}
                                    className="size-8 text-muted-foreground hover:text-foreground"
                                  >
                                    <Pencil className="size-3.5" />
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={isDeleting}
                                    onClick={() => handleDeleteTask(task.id)}
                                    aria-label={`Delete ${task.task_title}`}
                                    className="size-8 text-muted-foreground hover:text-destructive"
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
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Task Dialog */}
      <Dialog
        open={Boolean(editingTask)}
        onOpenChange={(open) => {
          if (!savingEdit && !open) setEditingTask(null)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Daily Task</DialogTitle>
            <DialogDescription>
              Update task details, quantities, or completion status.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-task-date">Work Date</Label>
                <Input
                  id="edit-task-date"
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-task-status">Status</Label>
                <Select
                  value={editStatus}
                  onValueChange={(val) => {
                    if (val === "completed" || val === "in_progress") {
                      setEditStatus(val)
                    }
                  }}
                >
                  <SelectTrigger id="edit-task-status" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-task-title">Task Title</Label>
              <Input
                id="edit-task-title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="edit-task-qty">Quantity</Label>
                <Input
                  id="edit-task-qty"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editQuantity}
                  onChange={(e) => setEditQuantity(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-task-unit">Unit</Label>
                <Input
                  id="edit-task-unit"
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-task-desc">Description</Label>
              <Textarea
                id="edit-task-desc"
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={savingEdit}
                onClick={() => setEditingTask(null)}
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
