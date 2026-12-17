import {
  AlertTriangle,
  Box,
  Building2,
  ClipboardCheck,
  Compass,
  HardHat,
  IndianRupee,
  ShieldCheck,
  Users,
} from "lucide-react"
import { RestartTourButton } from "@/components/help/restart-tour-button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ENGINEER_PERMISSION_META } from "@/lib/sitesync"

const PERMISSION_PLAIN_DESCRIPTIONS: Record<string, string> = {
  can_manage_costs:
    "Lets an engineer add cost entries and edit or delete their own entries.",
  can_submit_reports:
    "Lets an engineer submit daily reports with weather, worker count, work done, and delays.",
  can_manage_daily_log:
    "Lets an engineer log daily tasks and update or delete their own tasks.",
  can_upload_files:
    "Lets an engineer upload site photos, files, and issue photos.",
  can_manage_issues:
    "Lets an engineer create issues, pin issues on 3D parts, and update their own issues.",
  can_update_progress:
    "Lets an engineer update the site completion percentage on the Overview tab.",
}

const JUMP_LINKS = [
  { href: "#what-is-sitesync", label: "What it is" },
  { href: "#for-managers", label: "For managers" },
  { href: "#for-engineers", label: "For engineers" },
  { href: "#pin-3d-issue", label: "3D issue pinning" },
  { href: "#costs-and-budget", label: "Costs & budget" },
  { href: "#permissions", label: "Permissions" },
]

export default function HelpPage() {
  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              Help &amp; Quick Guide
            </h2>
            <Badge
              variant="outline"
              className="border-safety/30 bg-safety/10 text-safety"
            >
              Guide
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Simple answers on how SiteSync BIM works for managers and site
            engineers.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <RestartTourButton />
        </div>
      </div>

      {/* Quick Jump Links (wraps cleanly on mobile) */}
      <nav
        aria-label="Help sections"
        className="flex flex-wrap items-center gap-2"
      >
        {JUMP_LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="inline-flex items-center rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-safety/50 hover:text-safety"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {/* 1. What is SiteSync BIM */}
      <Card id="what-is-sitesync" className="scroll-mt-20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="size-4 text-safety" />
            What is SiteSync BIM
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <p>
            SiteSync BIM is a construction tracking app for project managers and
            site engineers.
          </p>
          <p>
            It keeps daily work logs, site photos, expenses, issues, and 3D BIM
            building models together in one place. Everyone sees live updates on
            desktop or mobile.
          </p>
        </CardContent>
      </Card>

      {/* 2 & 3. For managers / For site engineers */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card id="for-managers" className="scroll-mt-20">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="size-4 text-safety" />
              For managers
            </CardTitle>
            <CardDescription>
              Oversee all sites, budgets, reports, and team access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Dashboard:</strong> Check
                every site&apos;s progress, budget used, and open or critical
                issues.
              </li>
              <li>
                <strong className="text-foreground">Sites &amp; 3D models:</strong>{" "}
                Create sites, set budgets, and upload `.ifc` 3D models on a
                site&apos;s 3D Model tab.
              </li>
              <li>
                <strong className="text-foreground">Team:</strong> Assign each
                engineer to a site and pick which tabs they can edit.
              </li>
              <li>
                <strong className="text-foreground">Reports:</strong> View
                progress and cost charts, and download a weekly PDF report.
              </li>
              <li>
                <strong className="text-foreground">Notifications:</strong>{" "}
                Watch the top-bar bell for live alerts on critical issues, daily
                reports, and budget warnings.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card id="for-engineers" className="scroll-mt-20">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <HardHat className="size-4 text-safety" />
              For site engineers
            </CardTitle>
            <CardDescription>
              Work on your assigned site from the field or office.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
              <li>
                <strong className="text-foreground">Start on your site:</strong>{" "}
                When you sign in, your assigned site opens automatically. If you
                are not assigned yet, ask your manager.
              </li>
              <li>
                <strong className="text-foreground">Use the tabs:</strong>{" "}
                Switch between Overview, Daily Log, Costs, Updates, Issues, and
                3D Model.
              </li>
              <li>
                <strong className="text-foreground">Know your access:</strong>{" "}
                You can always view your site. You can add or edit items only on
                tabs your manager turned on for you.
              </li>
              <li>
                <strong className="text-foreground">Replay the tour:</strong>{" "}
                Tap <strong className="text-foreground">Take the tour</strong>{" "}
                in the top bar anytime to see which tabs you can edit.
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      {/* 4. How to pin an issue on the 3D model */}
      <Card id="pin-3d-issue" className="scroll-mt-20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Box className="size-4 text-safety" />
            How to pin an issue on the 3D model
          </CardTitle>
          <CardDescription>
            Link a site problem directly to a beam, wall, column, or duct in 3D.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>
              Open your site and select the{" "}
              <strong className="text-foreground">3D Model</strong> tab.
            </li>
            <li>Wait for the building model to finish loading.</li>
            <li>
              Tap or click any 3D part in the model to highlight it and see its
              details.
            </li>
            <li>
              Tap{" "}
              <strong className="text-foreground">
                Create Issue on Element
              </strong>{" "}
              in the side panel. (Engineers need the{" "}
              <strong className="text-foreground">Manage Issues</strong>{" "}
              permission.)
            </li>
            <li>
              Enter a short title, pick a severity, add an optional photo, and
              save.
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/25 px-3.5 py-2.5 text-xs text-muted-foreground">
            <AlertTriangle className="size-4 shrink-0 text-safety" />
            <span>
              Pinned parts are colored by severity:{" "}
              <strong className="text-yellow-600 dark:text-yellow-400">
                Yellow
              </strong>{" "}
              = Low,{" "}
              <strong className="text-orange-600 dark:text-orange-400">
                Orange
              </strong>{" "}
              = Medium,{" "}
              <strong className="text-red-600 dark:text-red-400">Red</strong> =
              High or Critical.
            </span>
          </div>
        </CardContent>
      </Card>

      {/* 5. How costs and budget work */}
      <Card id="costs-and-budget" className="scroll-mt-20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <IndianRupee className="size-4 text-safety" />
            How costs and budget work
          </CardTitle>
          <CardDescription>
            Track site spending in INR (₹) against the site budget.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
            <li>
              <strong className="text-foreground">Set a budget:</strong> The
              manager sets the site&apos;s total budget on the{" "}
              <strong className="text-foreground">Costs</strong> tab.
            </li>
            <li>
              <strong className="text-foreground">Log expenses:</strong> Team
              members with{" "}
              <strong className="text-foreground">Manage Costs</strong>{" "}
              permission add entries under Labour, Material, Equipment,
              Subcontractor, or Other.
            </li>
            <li>
              <strong className="text-foreground">Automatic totals:</strong>{" "}
              Total Spent, Remaining Balance, and{" "}
              <strong className="text-foreground">Budget Used (%)</strong>{" "}
              update automatically with charts.
            </li>
            <li>
              <strong className="text-foreground">Budget alerts:</strong> When
              spending goes over <strong className="text-foreground">80%</strong>{" "}
              or <strong className="text-foreground">100%</strong> of the budget,
              the manager gets a live alert in the Notification Bell.
            </li>
          </ul>
        </CardContent>
      </Card>

      {/* 6. What each permission means */}
      <Card id="permissions" className="scroll-mt-20">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="size-4 text-safety" />
            What each permission means
          </CardTitle>
          <CardDescription>
            New engineers start with view-only access until the manager turns on
            permissions on the Team page.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ENGINEER_PERMISSION_META.map((perm) => (
              <div
                key={perm.key}
                className="rounded-lg border border-border/80 bg-muted/20 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">
                    {perm.label}
                  </span>
                  <Badge variant="secondary" className="text-[10px]">
                    {perm.shortLabel}
                  </Badge>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {PERMISSION_PLAIN_DESCRIPTIONS[perm.key] ?? perm.description}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs">
              <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <div>
                <p className="font-semibold text-foreground">Full access</p>
                <p className="mt-0.5 text-muted-foreground">
                  All six permissions are turned on for that engineer on their
                  assigned site. It does not grant manager-only Team or Reports
                  access.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-lg border border-border bg-muted/30 p-3.5 text-xs">
              <Compass className="mt-0.5 size-4 shrink-0 text-safety" />
              <div>
                <p className="font-semibold text-foreground">View only</p>
                <p className="mt-0.5 text-muted-foreground">
                  All six permissions are turned off. The engineer can read all
                  tabs on their assigned site, but cannot add, edit, or delete
                  entries.
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
