import { jsPDF } from "jspdf"
import {
  COST_CATEGORY_META,
  formatPdfInr,
  formatShortDate,
  isApprovedCostEntry,
  parseDailyReportData,
  roundCurrency,
  sumRoundedCurrency,
  toLocalIsoDate,
  type CostCategory,
  type CostEntryWithAuthor,
  type DailyTaskWithAuthor,
  type IssueWithDetails,
  type SiteRecord,
  type SiteUpdateWithFiles,
} from "@/lib/sitesync"

interface WeeklyPdfParams {
  site: SiteRecord
  companyName?: string
  updates: SiteUpdateWithFiles[]
  issues: IssueWithDetails[]
  dailyTasks?: DailyTaskWithAuthor[]
  costEntries?: CostEntryWithAuthor[]
  rangeStart: Date
  rangeEnd: Date
}

interface LoadedImageData {
  dataUrl: string
  format: "JPEG" | "PNG"
  width: number
  height: number
  caption: string
}

async function loadImageForPdf(
  url: string,
  caption: string
): Promise<LoadedImageData | null> {
  try {
    const response = await fetch(url)
    if (!response.ok) return null
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)

    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = () => reject(new Error("Image decode failed"))
        el.src = objectUrl
      })

      const maxDim = 900
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      )
      const width = Math.max(1, Math.round((img.naturalWidth || 640) * scale))
      const height = Math.max(1, Math.round((img.naturalHeight || 480) * scale))

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")
      if (!ctx) return null
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)

      return {
        dataUrl: canvas.toDataURL("image/jpeg", 0.85),
        format: "JPEG",
        width,
        height,
        caption,
      }
    } finally {
      URL.revokeObjectURL(objectUrl)
    }
  } catch {
    return null
  }
}

/**
 * Generates and downloads a weekly construction summary PDF for a single site
 * using jsPDF, including progress, daily reports, issues stats, open critical
 * issues, and up to 4 recent photos.
 */
export async function exportWeeklySiteSummaryPdf({
  site,
  companyName,
  updates,
  issues,
  dailyTasks = [],
  costEntries = [],
  rangeStart,
  rangeEnd,
}: WeeklyPdfParams): Promise<void> {
  const companyLabel = companyName?.trim() || "SiteSync BIM"
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 14
  const contentWidth = pageWidth - margin * 2
  let y = 0

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 16) {
      doc.addPage()
      y = 18
    }
  }

  const drawSectionHeading = (title: string) => {
    ensureSpace(14)
    doc.setFillColor(241, 245, 249)
    doc.roundedRect(margin, y, contentWidth, 8, 1.5, 1.5, "F")
    doc.setFillColor(234, 88, 12)
    doc.rect(margin, y, 2, 8, "F")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(10.5)
    doc.setTextColor(15, 41, 66)
    doc.text(title, margin + 5, y + 5.5)
    y += 12
  }

  // Header Banner
  doc.setFillColor(15, 41, 66)
  doc.rect(0, 0, pageWidth, 34, "F")
  doc.setFillColor(234, 88, 12)
  doc.rect(0, 34, pageWidth, 2, "F")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.setTextColor(255, 255, 255)
  doc.text(`${companyLabel} — Weekly Site Summary`, margin, 14)

  doc.setFont("helvetica", "normal")
  doc.setFontSize(10.5)
  doc.setTextColor(226, 232, 240)
  doc.text(site.name, margin, 22)

  const startIso = toLocalIsoDate(rangeStart)
  const endIso = toLocalIsoDate(rangeEnd)

  const isDateInPeriod = (dateStr: string | null | undefined): boolean => {
    if (!dateStr) return false
    const day = dateStr.trim().slice(0, 10)
    return day.length === 10 && day >= startIso && day <= endIso
  }

  const isTimestampInPeriod = (isoTs: string | null | undefined): boolean => {
    if (!isoTs) return false
    const day = toLocalIsoDate(isoTs)
    return day.length === 10 && day >= startIso && day <= endIso
  }

  // Strictly scope all records to the target site
  const siteUpdates = updates.filter((u) => u.site_id === site.id)
  const siteIssues = issues.filter((i) => i.site_id === site.id)
  const siteTasks = dailyTasks.filter((t) => t.site_id === site.id)
  const siteCosts = costEntries.filter(
    (c) => c.site_id === site.id && isApprovedCostEntry(c)
  )

  const rangeLabel = `${formatShortDate(`${startIso}T00:00:00`)} – ${formatShortDate(`${endIso}T00:00:00`)}`
  doc.setFontSize(9)
  doc.text(`Period: ${rangeLabel}`, margin, 28.5)
  doc.text(
    `Generated: ${formatShortDate(new Date().toISOString())}`,
    pageWidth - margin,
    28.5,
    { align: "right" }
  )

  y = 44

  // Site Snapshot & Progress Bar
  doc.setDrawColor(226, 232, 240)
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(margin, y, contentWidth, 26, 2, 2, "FD")

  doc.setFont("helvetica", "bold")
  doc.setFontSize(10)
  doc.setTextColor(15, 41, 66)
  doc.text("Project Overview & Current Progress", margin + 4, y + 7)

  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(71, 85, 105)
  doc.text(`Location: ${site.location}`, margin + 4, y + 13)
  doc.text(`Client: ${site.client}`, margin + 4, y + 18.5)
  doc.text(
    `Status: ${site.status.replace("_", " ").toUpperCase()}`,
    pageWidth - margin - 4,
    y + 13,
    { align: "right" }
  )

  doc.setFont("helvetica", "bold")
  doc.setFontSize(12)
  doc.setTextColor(234, 88, 12)
  doc.text(`${site.progress_percent}%`, pageWidth - margin - 4, y + 8, {
    align: "right",
  })

  // Progress bar
  const barX = margin + 4
  const barY = y + 21.5
  const barW = contentWidth - 8
  doc.setFillColor(226, 232, 240)
  doc.roundedRect(barX, barY, barW, 2.5, 1, 1, "F")
  doc.setFillColor(234, 88, 12)
  const fillW = Math.max(2, (barW * Math.min(100, Math.max(0, site.progress_percent))) / 100)
  doc.roundedRect(barX, barY, fillW, 2.5, 1, 1, "F")

  y += 33

  // Weekly Activity & Issue Metrics (strictly using the 7-day period)
  const issuesOpenedThisWeek = siteIssues.filter((i) =>
    isTimestampInPeriod(i.created_at)
  )
  const issuesResolvedThisWeek = siteIssues.filter(
    (i) =>
      i.status === "resolved" &&
      isTimestampInPeriod(i.resolved_at ?? i.created_at)
  )
  const openCriticalIssues = siteIssues.filter(
    (i) => i.status !== "resolved" && i.severity === "critical"
  )

  const reportsInRange = siteUpdates.filter((u) => {
    if (u.type !== "report") return false
    const parsed = parseDailyReportData(u.report_data)
    const reportDay = parsed?.report_date || toLocalIsoDate(u.created_at)
    return isDateInPeriod(reportDay)
  })

  drawSectionHeading("Weekly Activity & Issue Metrics")

  const metrics = [
    { label: "Daily Reports (7d)", value: String(reportsInRange.length) },
    { label: "Issues Opened (7d)", value: String(issuesOpenedThisWeek.length) },
    {
      label: "Issues Resolved (7d)",
      value: String(issuesResolvedThisWeek.length),
    },
    {
      label: "Open Critical Issues",
      value: String(openCriticalIssues.length),
      critical: openCriticalIssues.length > 0,
    },
  ]

  const cardGap = 3
  const cardW = (contentWidth - cardGap * 3) / 4
  ensureSpace(22)
  metrics.forEach((m, idx) => {
    const x = margin + idx * (cardW + cardGap)
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(x, y, cardW, 18, 1.5, 1.5, "FD")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(13)
    if (m.critical) {
      doc.setTextColor(220, 38, 38)
    } else {
      doc.setTextColor(15, 41, 66)
    }
    doc.text(m.value, x + 3, y + 8)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    doc.text(m.label, x + 3, y + 14)
  })
  y += 24

  // Cost Summary Section
  const budgetAmt = roundCurrency(site.budget ?? 0)
  const totalSpentAmt = sumRoundedCurrency(
    siteCosts.map((c) => Number(c.amount || 0))
  )
  const weeklySpentAmt = sumRoundedCurrency(
    siteCosts
      .filter((c) => isDateInPeriod(c.work_date))
      .map((c) => Number(c.amount || 0))
  )
  const budgetUsedPct =
    budgetAmt > 0 ? Math.round((totalSpentAmt / budgetAmt) * 1000) / 10 : 0
  const remainingAmt = roundCurrency(budgetAmt - totalSpentAmt)

  drawSectionHeading("Cost & Budget Summary")
  ensureSpace(26)

  const costCardWidths = [39, 39, 39, contentWidth - 3 * 39 - cardGap * 3]
  const costCards = [
    {
      label: "Budget",
      value: budgetAmt > 0 ? formatPdfInr(budgetAmt) : "Not set",
      critical: false,
    },
    { label: "Total Spent", value: formatPdfInr(totalSpentAmt), critical: false },
    { label: "Spent (7d)", value: formatPdfInr(weeklySpentAmt), critical: false },
    {
      label: budgetAmt > 0 ? `(${budgetUsedPct}% used)` : "No budget set",
      value:
        budgetAmt > 0
          ? `Remaining: ${formatPdfInr(remainingAmt)}`
          : "Remaining: —",
      critical: budgetAmt > 0 && budgetUsedPct > 100,
    },
  ]

  let cardCursorX = margin
  costCards.forEach((c, idx) => {
    const w = costCardWidths[idx]
    doc.setDrawColor(226, 232, 240)
    doc.setFillColor(248, 250, 252)
    doc.roundedRect(cardCursorX, y, w, 18, 1.5, 1.5, "FD")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(idx === 3 ? 8.8 : 9.5)
    if (c.critical) {
      doc.setTextColor(220, 38, 38)
    } else {
      doc.setTextColor(15, 41, 66)
    }
    doc.text(c.value, cardCursorX + 3, y + 8)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(100, 116, 139)
    doc.text(c.label, cardCursorX + 3, y + 14)
    cardCursorX += w + cardGap
  })
  y += 21

  if (siteCosts.length > 0) {
    const catValues: Record<CostCategory, number[]> = {
      labour: [],
      material: [],
      equipment: [],
      subcontractor: [],
      other: [],
    }
    for (const entry of siteCosts) {
      if (entry.category in catValues) {
        catValues[entry.category].push(Number(entry.amount || 0))
      }
    }
    const breakdownLine =
      "Category Breakdown (All Time): " +
      (Object.keys(catValues) as CostCategory[])
        .map(
          (cat) =>
            `${COST_CATEGORY_META[cat].label}: ${formatPdfInr(sumRoundedCurrency(catValues[cat]))}`
        )
        .join("  |  ")
    const wrappedBreakdown = doc.splitTextToSize(breakdownLine, contentWidth - 4)
    ensureSpace(wrappedBreakdown.length * 4 + 4)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(71, 85, 105)
    doc.text(wrappedBreakdown, margin + 2, y + 2)
    y += wrappedBreakdown.length * 4 + 4
  }

  // Last 7 Days of Daily Work Tasks
  const recentTasks = siteTasks.filter((t) => isDateInPeriod(t.work_date))

  drawSectionHeading(`Work Logged — Last 7 Days (${recentTasks.length})`)

  if (recentTasks.length === 0) {
    ensureSpace(10)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139)
    doc.text("No daily work tasks recorded in the last 7 days.", margin + 2, y + 4)
    y += 10
  } else {
    for (const task of recentTasks.slice(0, 15)) {
      const qtyPart =
        task.quantity !== null
          ? ` • ${task.quantity}${task.unit ? ` ${task.unit}` : ""}`
          : ""
      const header = `${formatShortDate(task.work_date)} • ${task.task_title} (${task.status === "completed" ? "Completed" : "In Progress"}${qtyPart}) — ${task.authorName}`
      const wrappedHdr = doc.splitTextToSize(header, contentWidth - 8)
      const wrappedDesc = task.description
        ? doc.splitTextToSize(task.description, contentWidth - 8)
        : []
      const boxH =
        6 + wrappedHdr.length * 4.2 + wrappedDesc.length * 3.8 + (wrappedDesc.length > 0 ? 2 : 0)
      ensureSpace(boxH)

      doc.setDrawColor(226, 232, 240)
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, "FD")

      doc.setFont("helvetica", "bold")
      doc.setFontSize(8.5)
      doc.setTextColor(15, 41, 66)
      doc.text(wrappedHdr, margin + 4, y + 5)

      if (wrappedDesc.length > 0) {
        doc.setFont("helvetica", "normal")
        doc.setFontSize(8)
        doc.setTextColor(71, 85, 105)
        doc.text(wrappedDesc, margin + 4, y + 5 + wrappedHdr.length * 4.2 + 0.5)
      }
      y += boxH + 2
    }
  }

  // Daily Reports Summary (strictly within the 7-day period)
  drawSectionHeading(`Daily Reports Summary (${reportsInRange.length})`)

  const reportsToPrint = reportsInRange.slice(0, 7)

  if (reportsToPrint.length === 0) {
    ensureSpace(10)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(9)
    doc.setTextColor(100, 116, 139)
    doc.text("No daily reports recorded in this 7-day period.", margin + 2, y + 4)
    y += 10
  } else {

    for (const report of reportsToPrint) {
      const parsed = parseDailyReportData(report.report_data)
      const headingLine = parsed
        ? `${formatShortDate(parsed.report_date || report.created_at)} • ${parsed.weather} • ${parsed.workers_count} workers (${report.authorName})`
        : `${formatShortDate(report.created_at)} • ${report.title} (${report.authorName})`

      const detailText = parsed
        ? `Work: ${parsed.work_completed} | Materials: ${parsed.materials_used} | Delays: ${parsed.delays_problems}`
        : report.description || report.title

      const wrapped = doc.splitTextToSize(detailText, contentWidth - 8)
      const blockHeight = 8 + wrapped.length * 4.2 + 4
      ensureSpace(blockHeight)

      doc.setDrawColor(226, 232, 240)
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(margin, y, contentWidth, blockHeight, 1.5, 1.5, "FD")

      doc.setFont("helvetica", "bold")
      doc.setFontSize(8.8)
      doc.setTextColor(15, 41, 66)
      doc.text(headingLine, margin + 4, y + 5.5)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(8.2)
      doc.setTextColor(71, 85, 105)
      doc.text(wrapped, margin + 4, y + 10.5)

      y += blockHeight + 2.5
    }
  }

  // Open Critical Issues
  drawSectionHeading(`Open Critical Issues (${openCriticalIssues.length})`)

  if (openCriticalIssues.length === 0) {
    ensureSpace(10)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.setTextColor(22, 163, 74)
    doc.text("No open critical issues on this site.", margin + 2, y + 4)
    y += 10
  } else {
    for (const issue of openCriticalIssues.slice(0, 10)) {
      const metaLine = `${issue.title} — ${issue.status.replace("_", " ").toUpperCase()} • ${formatShortDate(issue.created_at)}${issue.ifc_element_id ? ` • BIM ID: ${issue.ifc_element_id}` : ""}`
      const desc = issue.description ? issue.description : "No additional description."
      const titleLines = doc.splitTextToSize(metaLine, contentWidth - 8)
      const descLines = doc.splitTextToSize(desc, contentWidth - 8)
      const boxH = 5 + titleLines.length * 4.2 + descLines.length * 3.8 + 4
      ensureSpace(boxH)

      doc.setDrawColor(254, 202, 202)
      doc.setFillColor(254, 242, 242)
      doc.roundedRect(margin, y, contentWidth, boxH, 1.5, 1.5, "FD")

      doc.setFont("helvetica", "bold")
      doc.setFontSize(8.8)
      doc.setTextColor(185, 28, 28)
      doc.text(titleLines, margin + 4, y + 5.5)

      doc.setFont("helvetica", "normal")
      doc.setFontSize(8)
      doc.setTextColor(100, 116, 139)
      doc.text(descLines, margin + 4, y + 5.5 + titleLines.length * 4.2 + 1)

      y += boxH + 2.5
    }
  }

  // Up to 4 Recent Site Photos within the same 7-day period and site
  const photoCandidates: { url: string; caption: string }[] = []
  for (const upd of siteUpdates) {
    if (!isTimestampInPeriod(upd.created_at)) continue
    for (const f of upd.files) {
      if (f.isImage && f.signedUrl) {
        photoCandidates.push({
          url: f.signedUrl,
          caption: `${upd.title} (${formatShortDate(upd.created_at)})`,
        })
      }
      if (photoCandidates.length >= 4) break
    }
    if (photoCandidates.length >= 4) break
  }
  if (photoCandidates.length < 4) {
    for (const issue of siteIssues) {
      if (!isTimestampInPeriod(issue.created_at)) continue
      if (issue.photoSignedUrl) {
        photoCandidates.push({
          url: issue.photoSignedUrl,
          caption: `Issue: ${issue.title} (${formatShortDate(issue.created_at)})`,
        })
      }
      if (photoCandidates.length >= 4) break
    }
  }

  const loadedPhotos = (
    await Promise.all(
      photoCandidates.slice(0, 4).map((c) => loadImageForPdf(c.url, c.caption))
    )
  ).filter((item): item is LoadedImageData => item !== null)

  if (loadedPhotos.length > 0) {
    drawSectionHeading(`Recent Site Photos (${loadedPhotos.length})`)

    const cellGap = 4
    const cellW = (contentWidth - cellGap) / 2
    const cellImgH = 44

    for (let i = 0; i < loadedPhotos.length; i += 2) {
      ensureSpace(cellImgH + 14)
      for (let col = 0; col < 2; col++) {
        const photo = loadedPhotos[i + col]
        if (!photo) continue
        const x = margin + col * (cellW + cellGap)
        doc.setDrawColor(226, 232, 240)
        doc.roundedRect(x, y, cellW, cellImgH + 9, 1.5, 1.5, "S")

        const ratio = Math.min(cellW / photo.width, cellImgH / photo.height)
        const drawW = photo.width * ratio
        const drawH = photo.height * ratio
        const drawX = x + (cellW - drawW) / 2
        const drawY = y + (cellImgH - drawH) / 2

        doc.addImage(photo.dataUrl, photo.format, drawX, drawY, drawW, drawH)

        doc.setFont("helvetica", "normal")
        doc.setFontSize(7.5)
        doc.setTextColor(71, 85, 105)
        const caption = doc.splitTextToSize(photo.caption, cellW - 4)[0] ?? ""
        doc.text(caption, x + 2, y + cellImgH + 5.5)
      }
      y += cellImgH + 13
    }
  }

  // Footer on every page with workspace company name and page numbering
  const totalPages = doc.getNumberOfPages()
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum)
    doc.setDrawColor(226, 232, 240)
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(100, 116, 139)
    doc.text(`${companyLabel} • ${site.name}`, margin, pageHeight - 7)
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - margin,
      pageHeight - 7,
      { align: "right" }
    )
  }

  const safeName = site.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")
  doc.save(`sitesync-weekly-${safeName}.pdf`)
}
