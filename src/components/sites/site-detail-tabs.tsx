"use client"

import * as React from "react"
import {
  AlertTriangle,
  Box,
  ClipboardList,
  FileText,
  IndianRupee,
  Info,
} from "lucide-react"
import type { BimFocusRequest } from "@/components/sites/ifc-viewer-canvas"
import { SiteCostsTab } from "@/components/sites/site-costs-tab"
import { SiteDailyLogTab } from "@/components/sites/site-daily-log-tab"
import { SiteIssuesTab } from "@/components/sites/site-issues-tab"
import { SiteModelTab } from "@/components/sites/site-model-tab"
import { SiteOverviewTab } from "@/components/sites/site-overview-tab"
import { SiteUpdatesTab } from "@/components/sites/site-updates-tab"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type {
  CostEntryWithAuthor,
  DailyTaskWithAuthor,
  EngineerPermissions,
  IssueWithDetails,
  ProfileRecord,
  SiteRecord,
  SiteSummary,
  SiteUpdateWithFiles,
} from "@/lib/sitesync"

export type SiteTabKey =
  | "overview"
  | "daily-log"
  | "costs"
  | "updates"
  | "issues"
  | "model"

interface SiteDetailTabsProps {
  site: SiteRecord
  currentUserId: string
  updates: SiteUpdateWithFiles[]
  issues: IssueWithDetails[]
  dailyTasks: DailyTaskWithAuthor[]
  costEntries: CostEntryWithAuthor[]
  workCostMigrationNotice?: string | null
  openIssuesCount: number
  isManager: boolean
  canViewAllTeam?: boolean
  isDemoManager?: boolean
  permissions: EngineerPermissions
  engineers: ProfileRecord[]
  sitesList: SiteSummary[]
  currentUserProfile: ProfileRecord | null
  ifcSignedUrl: string | null
  renderedAtMs: number
  initialTab?: SiteTabKey
  initialFocusElementId?: string | null
}

/**
 * Tabbed workspace for a single construction site: Overview, Updates, Issues, and 3D Model.
 */
export function SiteDetailTabs({
  site,
  currentUserId,
  updates,
  issues,
  dailyTasks,
  costEntries,
  workCostMigrationNotice = null,
  openIssuesCount,
  isManager,
  canViewAllTeam = isManager,
  isDemoManager = false,
  permissions,
  engineers,
  sitesList,
  currentUserProfile,
  ifcSignedUrl,
  renderedAtMs,
  initialTab = "overview",
  initialFocusElementId = null,
}: SiteDetailTabsProps) {
  const [activeTab, setActiveTab] = React.useState<SiteTabKey>(initialTab)
  const [hasOpenedModel, setHasOpenedModel] = React.useState<boolean>(
    initialTab === "model"
  )
  const [focusRequest, setFocusRequest] =
    React.useState<BimFocusRequest | null>(
      initialFocusElementId
        ? { ifcElementId: initialFocusElementId, nonce: 1 }
        : null
    )

  function handleTabChange(nextValue: string) {
    if (
      nextValue === "overview" ||
      nextValue === "daily-log" ||
      nextValue === "costs" ||
      nextValue === "updates" ||
      nextValue === "issues" ||
      nextValue === "model"
    ) {
      setActiveTab(nextValue)
      if (nextValue === "model") {
        setHasOpenedModel(true)
      }
    }
  }

  function handleFocusElement(ifcElementId: string) {
    setHasOpenedModel(true)
    setActiveTab("model")
    setFocusRequest((prev) => ({
      ifcElementId,
      nonce: (prev?.nonce ?? 0) + 1,
    }))
  }

  return (
    <Tabs
      value={activeTab}
      onValueChange={handleTabChange}
      className="w-full space-y-5"
    >
      <div className="overflow-x-auto pb-1">
        <TabsList
          data-tour="site-tabs-list"
          className="h-10 w-full min-w-max justify-start sm:w-fit"
        >
          <TabsTrigger
            value="overview"
            data-tour="tab-overview"
            className="px-3.5"
          >
            <Info className="size-4" />
            <span>Overview</span>
          </TabsTrigger>
          <TabsTrigger
            value="daily-log"
            data-tour="tab-daily-log"
            className="px-3.5"
          >
            <ClipboardList className="size-4" />
            <span>Daily Log</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
            >
              {dailyTasks.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="costs" data-tour="tab-costs" className="px-3.5">
            <IndianRupee className="size-4" />
            <span>Costs</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
            >
              {costEntries.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="updates"
            data-tour="tab-updates"
            className="px-3.5"
          >
            <FileText className="size-4" />
            <span>Updates</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
            >
              {updates.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="issues" data-tour="tab-issues" className="px-3.5">
            <AlertTriangle className="size-4" />
            <span>Issues</span>
            <Badge
              variant="secondary"
              className="ml-0.5 h-5 px-1.5 text-[11px] tabular-nums"
            >
              {openIssuesCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="model" data-tour="tab-model" className="px-3.5">
            <Box className="size-4" />
            <span>3D Model</span>
          </TabsTrigger>
        </TabsList>
      </div>

      <TabsContent value="overview">
        <SiteOverviewTab
          key={`${site.id}-${site.progress_percent}`}
          site={site}
          openIssuesCount={openIssuesCount}
          updatesCount={updates.length}
          isManager={isManager}
          canViewAllTeam={canViewAllTeam}
          canUpdateProgress={permissions.can_update_progress}
          engineers={engineers}
          sitesList={sitesList}
          currentUserProfile={currentUserProfile}
          renderedAtMs={renderedAtMs}
        />
      </TabsContent>

      <TabsContent value="daily-log">
        <SiteDailyLogTab
          siteId={site.id}
          siteName={site.name}
          currentUserId={currentUserId}
          isManager={isManager}
          canManageDailyLog={permissions.can_manage_daily_log}
          tasks={dailyTasks}
          costs={costEntries}
          migrationNotice={workCostMigrationNotice}
        />
      </TabsContent>

      <TabsContent value="costs">
        <SiteCostsTab
          siteId={site.id}
          siteName={site.name}
          initialBudget={Number(site.budget ?? 0)}
          currentUserId={currentUserId}
          isManager={isManager}
          readOnlyDemo={isDemoManager}
          canManageCosts={permissions.can_manage_costs}
          costs={costEntries}
          migrationNotice={workCostMigrationNotice}
        />
      </TabsContent>

      <TabsContent value="updates">
        <SiteUpdatesTab
          siteId={site.id}
          currentUserId={currentUserId}
          canSubmitReports={permissions.can_submit_reports}
          canUploadFiles={permissions.can_upload_files}
          updates={updates}
        />
      </TabsContent>

      <TabsContent value="issues">
        <SiteIssuesTab
          siteId={site.id}
          currentUserId={currentUserId}
          isManager={isManager}
          canManageIssues={permissions.can_manage_issues}
          canUploadFiles={permissions.can_upload_files}
          issues={issues}
          hasIfcModel={Boolean(ifcSignedUrl)}
          onFocusElement={handleFocusElement}
        />
      </TabsContent>

      <TabsContent value="model" keepMounted={hasOpenedModel}>
        {hasOpenedModel && (
          <SiteModelTab
            siteId={site.id}
            siteName={site.name}
            currentUserId={currentUserId}
            ifcFileUrl={site.ifc_file_url}
            ifcSignedUrl={ifcSignedUrl}
            isManager={isManager}
            canManageIssues={permissions.can_manage_issues}
            canUploadFiles={permissions.can_upload_files}
            issues={issues}
            focusRequest={focusRequest}
            isActiveTab={activeTab === "model"}
          />
        )}
      </TabsContent>
    </Tabs>
  )
}
