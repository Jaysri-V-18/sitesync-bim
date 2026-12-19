import {
  COST_CATEGORY_META,
  COST_STATUS_META,
  DAILY_TASK_STATUS_META,
  ISSUE_SEVERITY_META,
  ISSUE_STATUS_META,
  isApprovedCostEntry,
  parseDailyReportData,
  roundCurrency,
  SITE_STATUS_META,
  sumRoundedCurrency,
  toLocalIsoDate,
  type CostEntryWithAuthor,
  type DailyTaskWithAuthor,
  type IssueWithDetails,
  type SiteRecord,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"

type CellValue = string | number | null | undefined

function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return cleaned || "export"
}

function escapeCsvCell(value: CellValue): string {
  if (value === null || value === undefined) return ""
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function downloadCsvFile(
  filename: string,
  headers: string[],
  rows: CellValue[][]
): void {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ]
  const csvContent = "\uFEFF" + lines.join("\r\n")
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)

  const link = document.createElement("a")
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function buildCostExportRows(entries: CostEntryWithAuthor[]): {
  headers: string[]
  rows: CellValue[][]
  approvedTotal: number
} {
  const headers = [
    "Date",
    "Category",
    "Description",
    "Quantity",
    "Unit",
    "Amount",
    "Status",
    "Submitted By",
    "Approved By",
  ]

  const rows: CellValue[][] = entries.map((entry) => {
    const statusKey = entry.status ?? "approved"
    const catLabel = COST_CATEGORY_META[entry.category]?.label ?? entry.category
    const statusLabel = COST_STATUS_META[statusKey]?.label ?? statusKey
    const approverLabel =
      statusKey === "approved" || statusKey === "rejected"
        ? entry.approvedByName || (entry.approved_by ? "Manager" : "")
        : ""

    return [
      entry.work_date,
      catLabel,
      entry.description,
      entry.quantity !== null && entry.quantity !== undefined
        ? Number(entry.quantity)
        : "",
      entry.unit ?? "",
      roundCurrency(Number(entry.amount || 0)),
      statusLabel,
      entry.authorName,
      approverLabel,
    ]
  })

  const approvedTotal = sumRoundedCurrency(
    entries
      .filter(isApprovedCostEntry)
      .map((entry) => Number(entry.amount || 0))
  )

  return { headers, rows, approvedTotal }
}

/**
 * Exports filtered site cost entries as CSV with plain numeric amounts.
 */
export function exportCostsToCsv(
  siteName: string,
  entries: CostEntryWithAuthor[]
): void {
  const { headers, rows, approvedTotal } = buildCostExportRows(entries)
  const totalRow: CellValue[] = [
    "",
    "",
    "Total (Approved)",
    "",
    "",
    approvedTotal,
    "",
    "",
    "",
  ]
  const dateStamp = toLocalIsoDate(new Date())
  const filename = `${sanitizeFilenamePart(siteName)}-costs-${dateStamp}.csv`
  downloadCsvFile(filename, headers, [...rows, totalRow])
}

/**
 * Dynamically loads SheetJS (xlsx) on click and exports filtered site cost
 * entries as an .xlsx workbook with plain numeric cells and an approved total row.
 */
export async function exportCostsToExcel(
  siteName: string,
  entries: CostEntryWithAuthor[]
): Promise<void> {
  const XLSX = await import("xlsx")
  const { headers, rows, approvedTotal } = buildCostExportRows(entries)

  const totalRow: CellValue[] = [
    "",
    "",
    "Total (Approved)",
    "",
    "",
    approvedTotal,
    "",
    "",
    "",
  ]

  const worksheet = XLSX.utils.aoa_to_sheet([headers, ...rows, totalRow])
  worksheet["!cols"] = [
    { wch: 13 },
    { wch: 15 },
    { wch: 42 },
    { wch: 11 },
    { wch: 10 },
    { wch: 15 },
    { wch: 12 },
    { wch: 20 },
    { wch: 20 },
  ]

  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, "Costs")

  const dateStamp = toLocalIsoDate(new Date())
  const filename = `${sanitizeFilenamePart(siteName)}-costs-${dateStamp}.xlsx`
  XLSX.writeFile(workbook, filename)
}

/**
 * Exports daily work log tasks for a site as CSV.
 */
export function exportDailyTasksToCsv(
  siteName: string,
  tasks: DailyTaskWithAuthor[]
): void {
  const headers = [
    "Date",
    "Task Title",
    "Description",
    "Quantity",
    "Unit",
    "Status",
    "Logged By",
  ]

  const rows: CellValue[][] = tasks.map((task) => [
    task.work_date,
    task.task_title,
    task.description ?? "",
    task.quantity !== null && task.quantity !== undefined
      ? Number(task.quantity)
      : "",
    task.unit ?? "",
    DAILY_TASK_STATUS_META[task.status]?.label ?? task.status,
    task.authorName,
  ])

  const dateStamp = toLocalIsoDate(new Date())
  const filename = `${sanitizeFilenamePart(siteName)}-daily-log-${dateStamp}.csv`
  downloadCsvFile(filename, headers, rows)
}

/**
 * Exports the currently filtered issues view as CSV.
 */
export function exportIssuesToCsv(issues: IssueWithDetails[]): void {
  const headers = [
    "Title",
    "Site",
    "Severity",
    "Status",
    "BIM Element ID",
    "Reported By",
    "Created Date",
    "Description",
  ]

  const rows: CellValue[][] = issues.map((issue) => [
    issue.title,
    issue.siteName,
    ISSUE_SEVERITY_META[issue.severity]?.label ?? issue.severity,
    ISSUE_STATUS_META[issue.status]?.label ?? issue.status,
    issue.ifc_element_id ?? "",
    issue.authorName,
    toLocalIsoDate(issue.created_at),
    issue.description ?? "",
  ])

  const dateStamp = toLocalIsoDate(new Date())
  downloadCsvFile(`sitesync-issues-${dateStamp}.csv`, headers, rows)
}

interface ExportReportsCsvParams {
  sites: SiteRecord[]
  approvedCostEntries: CostEntryWithAuthor[]
  issues: IssueWithDetails[]
  updates: SiteUpdateWithFiles[]
  sevenDayStartIso: string
  sevenDayEndIso: string
  siteFilterLabel: string
}

/**
 * Exports the currently filtered Reports & Analytics summary as CSV with plain numbers.
 */
export function exportReportsSummaryToCsv({
  sites,
  approvedCostEntries,
  issues,
  updates,
  sevenDayStartIso,
  sevenDayEndIso,
  siteFilterLabel,
}: ExportReportsCsvParams): void {
  const headers = [
    "Site",
    "Status",
    "Progress %",
    "Budget",
    "Approved Spent",
    "Remaining",
    "Budget Used %",
    "Open Issues",
    "Critical Issues",
    "Daily Reports (7d)",
  ]

  let totalBudget = 0
  let totalSpent = 0
  let totalOpen = 0
  let totalCritical = 0
  let totalReports7d = 0

  const rows: CellValue[][] = sites.map((site) => {
    const budget = roundCurrency(Number(site.budget ?? 0))
    const spent = sumRoundedCurrency(
      approvedCostEntries
        .filter((c) => c.site_id === site.id)
        .map((c) => Number(c.amount || 0))
    )
    const remaining = roundCurrency(budget - spent)
    const budgetUsedPct =
      budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0

    const siteOpenIssues = issues.filter(
      (i) => i.site_id === site.id && i.status !== "resolved"
    )
    const criticalCount = siteOpenIssues.filter(
      (i) => i.severity === "critical"
    ).length

    const reports7d = updates.filter((u) => {
      if (u.site_id !== site.id || u.type !== "report") return false
      const parsed = parseDailyReportData(u.report_data)
      const day = parsed?.report_date || toLocalIsoDate(u.created_at)
      return day >= sevenDayStartIso && day <= sevenDayEndIso
    }).length

    totalBudget = sumRoundedCurrency([totalBudget, budget])
    totalSpent = sumRoundedCurrency([totalSpent, spent])
    totalOpen += siteOpenIssues.length
    totalCritical += criticalCount
    totalReports7d += reports7d

    return [
      site.name,
      SITE_STATUS_META[site.status]?.label ?? site.status,
      site.progress_percent,
      budget,
      spent,
      remaining,
      budgetUsedPct,
      siteOpenIssues.length,
      criticalCount,
      reports7d,
    ]
  })

  if (sites.length > 1) {
    const avgProgress = Math.round(
      sites.reduce((acc, s) => acc + s.progress_percent, 0) / sites.length
    )
    const totalRemaining = roundCurrency(totalBudget - totalSpent)
    const totalBudgetPct =
      totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 1000) / 10 : 0

    rows.push([
      "Total / Average",
      "",
      avgProgress,
      totalBudget,
      totalSpent,
      totalRemaining,
      totalBudgetPct,
      totalOpen,
      totalCritical,
      totalReports7d,
    ])
  }

  const dateStamp = toLocalIsoDate(new Date())
  const suffix =
    siteFilterLabel === "all" ? "all-sites" : sanitizeFilenamePart(siteFilterLabel)
  downloadCsvFile(`sitesync-reports-${suffix}-${dateStamp}.csv`, headers, rows)
}
