export type SiteStatus = "planning" | "active" | "on_hold" | "completed"
export type IssueSeverity = "low" | "medium" | "high" | "critical"
export type IssueStatus = "open" | "in_progress" | "resolved"
export type SiteUpdateType = "photo" | "report" | "document"
export type DailyTaskStatus = "completed" | "in_progress"
export type CostEntryStatus = "pending" | "approved" | "rejected"
export type CostCategory =
  | "labour"
  | "material"
  | "equipment"
  | "subcontractor"
  | "other"

export type UserRole = "manager" | "engineer" | "demo_manager"

export function isManagerNavigationRole(role?: string | null): boolean {
  return role === "manager" || role === "demo_manager"
}

export function isRealManagerRole(role?: string | null): boolean {
  return role === "manager"
}

export function isDemoManagerRole(role?: string | null): boolean {
  return role === "demo_manager"
}

export function maskEmail(email?: string | null): string {
  const trimmed = (email ?? "").trim()
  if (!trimmed) return ""
  const atIndex = trimmed.indexOf("@")
  if (atIndex <= 0) return "***"
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  return `${local[0]}***@${domain}`
}

export type EngineerPermissionKey =
  | "can_manage_costs"
  | "can_submit_reports"
  | "can_manage_daily_log"
  | "can_upload_files"
  | "can_manage_issues"
  | "can_update_progress"

export interface EngineerPermissions {
  can_manage_costs: boolean
  can_submit_reports: boolean
  can_manage_daily_log: boolean
  can_upload_files: boolean
  can_manage_issues: boolean
  can_update_progress: boolean
}

export interface NotificationPreferences {
  notify_critical_issues: boolean
  notify_daily_reports: boolean
  notify_issue_status: boolean
  notify_budget_alerts: boolean
  notify_cost_approvals: boolean
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  notify_critical_issues: true,
  notify_daily_reports: true,
  notify_issue_status: true,
  notify_budget_alerts: true,
  notify_cost_approvals: true,
}

export interface AppSettingsRecord {
  id: number
  company_name: string
  budget_warn_percent: number
  budget_limit_percent: number
  updated_at?: string
}

export const DEFAULT_APP_SETTINGS: AppSettingsRecord = {
  id: 1,
  company_name: "SiteSync BIM",
  budget_warn_percent: 80,
  budget_limit_percent: 100,
}

export interface ProfileRecord
  extends Partial<EngineerPermissions>,
    Partial<NotificationPreferences> {
  id: string
  full_name: string
  email: string
  role: UserRole
  assigned_site_id: string | null
  is_demo_account?: boolean
  created_at: string
}

export interface SiteSummary {
  id: string
  name: string
}

export interface SiteRecord {
  id: string
  name: string
  location: string
  client: string
  start_date: string | null
  end_date: string | null
  status: SiteStatus
  progress_percent: number
  budget?: number | null
  ifc_file_url: string | null
  created_at: string
}

export interface DailyReportData {
  report_date: string
  weather: string
  workers_count: number
  work_completed: string
  materials_used: string
  delays_problems: string
}

export interface SiteUpdateRecord {
  id: string
  site_id: string
  author_id: string
  type: SiteUpdateType
  title: string
  description: string | null
  file_url: string | null
  report_data?: DailyReportData | null
  created_at: string
  sites?: { name: string } | { name: string }[] | null
  profiles?: { full_name: string } | { full_name: string }[] | null
}

export interface ResolvedSiteFile {
  path: string
  name: string
  signedUrl: string
  isImage: boolean
}

export interface SiteUpdateWithFiles extends SiteUpdateRecord {
  authorName: string
  files: ResolvedSiteFile[]
}

export interface IssueRecord {
  id: string
  site_id: string
  created_by: string
  title: string
  description: string | null
  severity: IssueSeverity
  status: IssueStatus
  ifc_element_id: string | null
  photo_url: string | null
  resolved_at?: string | null
  created_at: string
  sites?: { name: string } | { name: string }[] | null
  profiles?: { full_name: string } | { full_name: string }[] | null
}

export interface ProgressHistoryRecord {
  id: string
  site_id: string
  progress_percent: number
  recorded_at: string
}

export interface NotificationRecord {
  id: string
  user_id: string
  title: string
  message: string
  link: string | null
  is_read: boolean
  created_at: string
}

export interface DailyTaskRecord {
  id: string
  site_id: string
  work_date: string
  task_title: string
  description: string | null
  quantity: number | null
  unit: string | null
  status: DailyTaskStatus
  created_by: string
  created_at: string
  profiles?: { full_name: string } | { full_name: string }[] | null
}

export interface DailyTaskWithAuthor extends DailyTaskRecord {
  authorName: string
}

export interface CostEntryRecord {
  id: string
  site_id: string
  work_date: string
  category: CostCategory
  description: string
  amount: number
  quantity: number | null
  unit: string | null
  status?: CostEntryStatus
  approved_by?: string | null
  approved_at?: string | null
  rejection_reason?: string | null
  created_by: string
  created_at: string
  sites?: { name: string } | { name: string }[] | null
  profiles?: { full_name: string } | { full_name: string }[] | null
  approver?: { full_name: string } | { full_name: string }[] | null
}

export interface CostEntryWithAuthor extends CostEntryRecord {
  authorName: string
  approvedByName?: string
}

export interface CostEntryWithSite extends CostEntryWithAuthor {
  siteName: string
}

export const COST_STATUS_META: Record<
  CostEntryStatus,
  { label: string; className: string }
> = {
  pending: {
    label: "Pending",
    className:
      "border-amber-500/35 bg-amber-500/15 text-amber-800 dark:text-amber-300",
  },
  approved: {
    label: "Approved",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  rejected: {
    label: "Rejected",
    className:
      "border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-400",
  },
}

export function isApprovedCostEntry(
  entry: Pick<CostEntryRecord, "status">
): boolean {
  return !entry.status || entry.status === "approved"
}

export const DAILY_TASK_STATUS_META: Record<
  DailyTaskStatus,
  { label: string; className: string }
> = {
  completed: {
    label: "Completed",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  in_progress: {
    label: "In Progress",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
}

export const COST_CATEGORY_META: Record<
  CostCategory,
  { label: string; color: string; className: string }
> = {
  labour: {
    label: "Labour",
    color: "#0ea5e9",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  material: {
    label: "Material",
    color: "#ea580c",
    className:
      "border-safety/35 bg-safety/15 text-safety",
  },
  equipment: {
    label: "Equipment",
    color: "#8b5cf6",
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400",
  },
  subcontractor: {
    label: "Subcontractor",
    color: "#10b981",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  other: {
    label: "Other",
    color: "#64748b",
    className:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
}

export interface IssueWithDetails extends IssueRecord {
  authorName: string
  siteName: string
  photoSignedUrl: string | null
}

export const SITE_STATUS_META: Record<
  SiteStatus,
  { label: string; className: string }
> = {
  active: {
    label: "Active",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  planning: {
    label: "Planning",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  on_hold: {
    label: "On Hold",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  completed: {
    label: "Completed",
    className:
      "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
  },
}

export const ISSUE_SEVERITY_META: Record<
  IssueSeverity,
  { label: string; className: string }
> = {
  critical: {
    label: "Critical",
    className:
      "border-red-500/35 bg-red-500/15 text-red-700 dark:text-red-400",
  },
  high: {
    label: "High",
    className:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
  medium: {
    label: "Medium",
    className:
      "border-safety/35 bg-safety/15 text-safety",
  },
  low: {
    label: "Low",
    className:
      "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-400",
  },
}

export const ISSUE_STATUS_META: Record<
  IssueStatus,
  { label: string; className: string }
> = {
  open: {
    label: "Open",
    className:
      "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400",
  },
  in_progress: {
    label: "In Progress",
    className:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  resolved: {
    label: "Resolved",
    className:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
}

export type IssueColorBucket = "high" | "medium" | "low"

export function getIssueColorBucket(severity: IssueSeverity): IssueColorBucket {
  if (severity === "critical" || severity === "high") return "high"
  if (severity === "medium") return "medium"
  return "low"
}

export const UPDATE_TYPE_META: Record<
  SiteUpdateType,
  { label: string; className: string }
> = {
  photo: {
    label: "Photo",
    className:
      "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  report: {
    label: "Daily Report",
    className:
      "border-navy/25 bg-navy/10 text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200",
  },
  document: {
    label: "Document",
    className:
      "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400",
  },
}

export function extractSiteName(
  sites: { name: string } | { name: string }[] | null | undefined
): string {
  if (!sites) return "Unknown site"
  if (Array.isArray(sites)) {
    return sites[0]?.name ?? "Unknown site"
  }
  return sites.name ?? "Unknown site"
}

export function getCurrentTimestampMs(): number {
  return Date.now()
}

export function formatRelativeTime(isoDate: string): string {
  const timestamp = new Date(isoDate).getTime()
  if (Number.isNaN(timestamp)) return "—"

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000))
  if (diffSeconds < 60) return "Just now"

  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `${diffMinutes}m ago`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 30) return `${diffDays}d ago`

  return new Date(isoDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function formatShortDate(dateValue: string | null): string {
  if (!dateValue) return "TBD"
  const parsed = new Date(dateValue)
  if (Number.isNaN(parsed.getTime())) return "TBD"
  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function extractAuthorName(
  profiles: { full_name: string } | { full_name: string }[] | null | undefined
): string {
  if (!profiles) return "Site Team"
  const raw = Array.isArray(profiles) ? profiles[0]?.full_name : profiles.full_name
  return raw?.trim() || "Site Team"
}

export function parseSiteFilePaths(fileUrl: string | null): string[] {
  if (!fileUrl) return []
  const trimmed = fileUrl.trim()
  if (!trimmed) return []

  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        )
      }
    } catch {
      // Fallback to treating it as a single path if JSON parsing fails.
    }
  }

  return [trimmed]
}

const IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
  "heif",
  "avif",
  "bmp",
  "svg",
])

export function isImagePath(pathOrUrl: string): boolean {
  const clean = pathOrUrl.split("?")[0] ?? pathOrUrl
  const ext = clean.split(".").pop()?.toLowerCase() ?? ""
  return IMAGE_EXTENSIONS.has(ext)
}

export function getFileDisplayName(pathOrUrl: string): string {
  const clean = pathOrUrl.split("?")[0] ?? pathOrUrl
  const basename = clean.split("/").pop() ?? clean
  // Strip "<timestamp>-<8charUuid>-" prefix added during upload when present.
  return basename.replace(/^\d{10,}-[a-zA-Z0-9]{6,12}-/, "")
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function roundCurrency(value: number | null | undefined): number {
  const num = Number(value ?? 0)
  if (!Number.isFinite(num)) return 0
  return Math.round((num + Number.EPSILON) * 100) / 100
}

export function sumRoundedCurrency(values: Iterable<number>): number {
  let totalPaise = 0
  for (const val of values) {
    const num = Number(val)
    if (Number.isFinite(num)) {
      totalPaise += Math.round((num + Number.EPSILON) * 100)
    }
  }
  return totalPaise / 100
}

export function formatInr(value: number | null | undefined): string {
  const rounded = roundCurrency(value)
  const hasPaise = Math.round(rounded * 100) % 100 !== 0
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(rounded)
}

export function formatPdfInr(value: number | null | undefined): string {
  const rounded = roundCurrency(value)
  const hasPaise = Math.round(rounded * 100) % 100 !== 0
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  }).format(rounded)
  return `INR ${formatted}`
}

export function toLocalIsoDate(dateInput: Date | string | number): string {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  if (Number.isNaN(d.getTime())) return ""
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/**
 * Returns an exact 7-calendar-day inclusive window ending on the reference date's
 * local calendar day (e.g., 7 Dec 00:00:00.000 through 13 Dec 23:59:59.999).
 */
export function getLast7DaysCalendarWindow(referenceMs: number): {
  rangeStart: Date
  rangeEnd: Date
  startIso: string
  endIso: string
} {
  const ref = new Date(referenceMs)
  const rangeEnd = new Date(
    ref.getFullYear(),
    ref.getMonth(),
    ref.getDate(),
    23,
    59,
    59,
    999
  )
  const rangeStart = new Date(
    ref.getFullYear(),
    ref.getMonth(),
    ref.getDate() - 6,
    0,
    0,
    0,
    0
  )
  return {
    rangeStart,
    rangeEnd,
    startIso: toLocalIsoDate(rangeStart),
    endIso: toLocalIsoDate(rangeEnd),
  }
}

export function getTodayIsoDate(): string {
  return toLocalIsoDate(new Date())
}

export const ENGINEER_PERMISSION_META: {
  key: EngineerPermissionKey
  label: string
  shortLabel: string
  description: string
}[] = [
  {
    key: "can_manage_costs",
    label: "Manage Costs",
    shortLabel: "Costs",
    description: "Add, edit, and delete own cost entries",
  },
  {
    key: "can_submit_reports",
    label: "Submit Daily Reports",
    shortLabel: "Reports",
    description: "Submit structured daily reports",
  },
  {
    key: "can_manage_daily_log",
    label: "Daily Work Log",
    shortLabel: "Daily Log",
    description: "Log, edit, and delete own daily work tasks",
  },
  {
    key: "can_upload_files",
    label: "Upload Photos & Files",
    shortLabel: "Files",
    description: "Upload site photos and engineering documents",
  },
  {
    key: "can_manage_issues",
    label: "Manage Issues",
    shortLabel: "Issues",
    description: "Create, edit, and delete own field & BIM issues",
  },
  {
    key: "can_update_progress",
    label: "Update Progress %",
    shortLabel: "Progress",
    description: "Update site completion percentage",
  },
]

export const ALL_PERMISSIONS_OFF: EngineerPermissions = {
  can_manage_costs: false,
  can_submit_reports: false,
  can_manage_daily_log: false,
  can_upload_files: false,
  can_manage_issues: false,
  can_update_progress: false,
}

export const ALL_PERMISSIONS_ON: EngineerPermissions = {
  can_manage_costs: true,
  can_submit_reports: true,
  can_manage_daily_log: true,
  can_upload_files: true,
  can_manage_issues: true,
  can_update_progress: true,
}

export const ENGINEER_PERMISSION_PRESETS: {
  id: string
  label: string
  permissions: EngineerPermissions
}[] = [
  {
    id: "cost",
    label: "Cost engineer",
    permissions: {
      ...ALL_PERMISSIONS_OFF,
      can_manage_costs: true,
    },
  },
  {
    id: "reporting",
    label: "Reporting engineer",
    permissions: {
      ...ALL_PERMISSIONS_OFF,
      can_submit_reports: true,
      can_manage_daily_log: true,
      can_upload_files: true,
    },
  },
  {
    id: "full",
    label: "Full site engineer",
    permissions: ALL_PERMISSIONS_ON,
  },
  {
    id: "view",
    label: "View only",
    permissions: ALL_PERMISSIONS_OFF,
  },
]

export function resolveEngineerPermissions(
  profile?: Partial<ProfileRecord> | null,
  isManager = false
): EngineerPermissions {
  if (profile?.role === "demo_manager") {
    return { ...ALL_PERMISSIONS_OFF }
  }
  if (isManager || profile?.role === "manager") {
    return { ...ALL_PERMISSIONS_ON }
  }
  return {
    can_manage_costs: Boolean(profile?.can_manage_costs),
    can_submit_reports: Boolean(profile?.can_submit_reports),
    can_manage_daily_log: Boolean(profile?.can_manage_daily_log),
    can_upload_files: Boolean(profile?.can_upload_files),
    can_manage_issues: Boolean(profile?.can_manage_issues),
    can_update_progress: Boolean(profile?.can_update_progress),
  }
}

export function hasAllEngineerPermissions(perms: EngineerPermissions): boolean {
  return ENGINEER_PERMISSION_META.every((item) => perms[item.key])
}

export function getEnabledPermissionBadges(
  perms: EngineerPermissions
): string[] {
  return ENGINEER_PERMISSION_META.filter((item) => perms[item.key]).map(
    (item) => item.shortLabel
  )
}

export function formatPermissionSummary(perms: EngineerPermissions): string {
  const enabled = getEnabledPermissionBadges(perms)
  if (enabled.length === 0) return "View only"
  return `Can edit: ${enabled.join(", ")}`
}

export function parseDailyReportData(raw: unknown): DailyReportData | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  const workCompleted =
    typeof r.work_completed === "string" ? r.work_completed.trim() : ""
  const reportDate =
    typeof r.report_date === "string" ? r.report_date.trim() : ""
  const weather = typeof r.weather === "string" ? r.weather.trim() : ""
  const materialsUsed =
    typeof r.materials_used === "string" ? r.materials_used.trim() : ""
  const delaysProblems =
    typeof r.delays_problems === "string" ? r.delays_problems.trim() : ""
  const workersCount =
    typeof r.workers_count === "number"
      ? r.workers_count
      : Number(r.workers_count ?? 0)

  if (
    !workCompleted &&
    !reportDate &&
    !weather &&
    !materialsUsed &&
    !delaysProblems
  ) {
    return null
  }

  return {
    report_date: reportDate,
    weather,
    workers_count: Number.isFinite(workersCount) ? Math.max(0, workersCount) : 0,
    work_completed: workCompleted,
    materials_used: materialsUsed,
    delays_problems: delaysProblems,
  }
}
