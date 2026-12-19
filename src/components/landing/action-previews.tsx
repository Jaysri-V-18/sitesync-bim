import { IndianRupee, Lock, ShieldCheck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

interface BrowserFrameProps {
  urlLabel: string
  children: React.ReactNode
}

/**
 * Clean browser-style window frame for product screenshots on the landing page.
 */
export function BrowserFrame({ urlLabel, children }: BrowserFrameProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background shadow-sm">
      <div className="flex items-center gap-2 border-b border-border/80 bg-muted/50 px-3 py-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="size-2.5 rounded-full bg-red-400/80" />
          <span className="size-2.5 rounded-full bg-amber-400/80" />
          <span className="size-2.5 rounded-full bg-emerald-400/80" />
        </div>
        <div className="ml-2 flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border/70 bg-background/80 px-2.5 py-0.5 text-[11px] text-muted-foreground">
          <Lock className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="truncate font-mono">{urlLabel}</span>
        </div>
      </div>
      {children}
    </div>
  )
}

const SAMPLE_COST_BARS = [
  { label: "Lab", heightPct: 48, amount: "₹11.2L", accent: false },
  { label: "Mat", heightPct: 92, amount: "₹31.4L", accent: true },
  { label: "Eqp", heightPct: 58, amount: "₹13.8L", accent: false },
  { label: "Sub", heightPct: 72, amount: "₹15.5L", accent: true },
  { label: "Oth", heightPct: 24, amount: "₹2.5L", accent: false },
] as const

/**
 * Code-rendered preview of the cost & budget tracking card.
 */
export function CostBudgetPreview() {
  return (
    <div className="flex h-full flex-col justify-between gap-4 rounded-xl border border-border bg-background p-4 shadow-sm">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-md bg-safety/15 text-safety">
              <IndianRupee className="size-4" />
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">
                Site Cost &amp; Budget
              </p>
              <p className="text-[11px] text-muted-foreground">
                Allocated budget: ₹1,20,00,000
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-400"
          >
            On track
          </Badge>
        </div>

        {/* Budget Progress Bar at 62% */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">Budget progress</span>
            <span className="font-semibold tabular-nums text-foreground">
              62%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Sample budget used"
            aria-valuenow={62}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full w-[62%] rounded-full bg-safety" />
          </div>
        </div>

        {/* Three Summary Numbers */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2">
            <span className="block text-[10px] text-muted-foreground">
              Total spent
            </span>
            <span className="mt-0.5 block text-xs font-bold tabular-nums text-foreground sm:text-sm">
              ₹74.4L
            </span>
          </div>
          <div className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2">
            <span className="block text-[10px] text-muted-foreground">
              Remaining
            </span>
            <span className="mt-0.5 block text-xs font-bold tabular-nums text-foreground sm:text-sm">
              ₹45.6L
            </span>
          </div>
          <div className="rounded-lg border border-border/70 bg-muted/30 px-2.5 py-2">
            <span className="block text-[10px] text-muted-foreground">
              Budget used
            </span>
            <span className="mt-0.5 block text-xs font-bold tabular-nums text-safety sm:text-sm">
              62%
            </span>
          </div>
        </div>
      </div>

      {/* Tiny Bar Chart */}
      <div className="rounded-lg border border-border/70 bg-muted/20 px-3 pt-2.5 pb-2">
        <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Spend by category</span>
          <span className="font-medium text-foreground">INR (₹)</span>
        </div>
        <div className="grid h-20 grid-cols-5 items-end gap-2.5">
          {SAMPLE_COST_BARS.map((bar) => (
            <div
              key={bar.label}
              className="flex h-full flex-col items-center justify-end gap-1"
            >
              <span className="text-[9px] font-medium tabular-nums text-muted-foreground">
                {bar.amount}
              </span>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className={cn(
                    "w-full max-w-7 rounded-t-sm transition-all",
                    bar.accent
                      ? "bg-safety"
                      : "bg-navy/85 dark:bg-slate-400/80"
                  )}
                  style={{ height: `${bar.heightPct}%` }}
                />
              </div>
              <span className="text-[10px] font-medium text-muted-foreground">
                {bar.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const SAMPLE_ENGINEERS = [
  {
    name: "Engineer A",
    tag: "Site lead",
    toggles: [
      { label: "Costs", enabled: true },
      { label: "Reports", enabled: true },
      { label: "Photos", enabled: false },
      { label: "Issues", enabled: true },
    ],
  },
  {
    name: "Engineer B",
    tag: "Field reporting",
    toggles: [
      { label: "Costs", enabled: false },
      { label: "Reports", enabled: true },
      { label: "Photos", enabled: true },
      { label: "Issues", enabled: false },
    ],
  },
] as const

function PreviewSwitch({
  enabled,
  label,
}: {
  enabled: boolean
  label: string
}) {
  return (
    <span
      role="img"
      aria-label={`${label}: ${enabled ? "enabled" : "disabled"}`}
      className={cn(
        "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border border-transparent transition-colors",
        enabled ? "bg-safety" : "bg-muted-foreground/30"
      )}
    >
      <span
        className={cn(
          "block size-3 rounded-full bg-white shadow-xs transition-transform",
          enabled ? "translate-x-3.5" : "translate-x-0.5"
        )}
      />
    </span>
  )
}

/**
 * Code-rendered preview of per-engineer permissions management.
 */
export function EngineerPermissionsPreview() {
  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-border bg-background p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-md bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
            <ShieldCheck className="size-4" />
          </div>
          <div>
            <p className="text-xs font-semibold text-foreground">
              Team Access Controls
            </p>
            <p className="text-[11px] text-muted-foreground">
              Per-engineer edit switches
            </p>
          </div>
        </div>
        <Badge variant="outline" className="text-[10px]">
          Manager only
        </Badge>
      </div>

      <div className="space-y-3">
        {SAMPLE_ENGINEERS.map((eng) => (
          <div
            key={eng.name}
            className="rounded-lg border border-border/80 bg-muted/25 p-3"
          >
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-navy text-[10px] font-semibold text-white dark:bg-safety">
                  {eng.name.slice(-1)}
                </span>
                <span className="text-xs font-semibold text-foreground">
                  {eng.name}
                </span>
              </div>
              <Badge variant="secondary" className="text-[10px]">
                {eng.tag}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {eng.toggles.map((toggle) => (
                <div
                  key={toggle.label}
                  className="flex items-center justify-between rounded-md border border-border/70 bg-card px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-medium text-foreground">
                    {toggle.label}
                  </span>
                  <PreviewSwitch
                    enabled={toggle.enabled}
                    label={`${eng.name} ${toggle.label}`}
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
