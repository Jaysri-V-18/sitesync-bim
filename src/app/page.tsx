import { Suspense } from "react"
import Link from "next/link"
import { connection } from "next/server"
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Box,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  LayoutDashboard,
  Layers,
  ShieldCheck,
} from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { createClient } from "@/lib/supabase/server"

const FEATURES = [
  {
    icon: LayoutDashboard,
    title: "Multi-Site Dashboard",
    description:
      "Monitor project progress, active sites, open vs. critical issue counts, and a unified live activity stream across all locations.",
  },
  {
    icon: Box,
    title: "Interactive 3D BIM (IFC) Viewer",
    description:
      "Upload IFC models per site and inspect element properties, isolate components, toggle wireframe, and slice sections right in the browser.",
  },
  {
    icon: AlertTriangle,
    title: "Issues Pinned to the Model",
    description:
      "Log defects directly on selected 3D elements, color-coded by severity (critical/high red, medium orange, low yellow) with click-to-focus zoom.",
  },
  {
    icon: ClipboardCheck,
    title: "Daily Reports & Field Photos",
    description:
      "Capture mobile camera photos and structured daily logs (manpower, weather, work completed, materials, delays) and export weekly PDF summaries.",
  },
  {
    icon: BellRing,
    title: "Live Real-time Notifications",
    description:
      "Managers receive instant alerts for critical issues and daily reports, while engineers are notified immediately when issue statuses update.",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Site Access",
    description:
      "Row-Level Security keeps project managers across the full portfolio while scoping site engineers strictly to their assigned construction sites.",
  },
] as const

const STEPS = [
  {
    step: "01",
    title: "Set up sites & upload IFC models",
    description:
      "Project managers register construction sites, upload the building's .ifc model, and assign site engineers from the Team directory.",
  },
  {
    step: "02",
    title: "Capture field updates & 3D issues",
    description:
      "Site engineers submit daily reports, mobile progress photos, and defects pinned directly to BIM elements in the 3D viewer.",
  },
  {
    step: "03",
    title: "Track analytics, alerts & weekly PDFs",
    description:
      "Review progress trends and issue velocity on the Reports dashboard, receive real-time alerts, and export weekly PDF summaries.",
  },
] as const

async function AuthActionButtons({ size = "default" }: { size?: "default" | "lg" }) {
  await connection()
  let isAuthenticated = false

  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    isAuthenticated = Boolean(user)
  } catch {
    isAuthenticated = false
  }

  if (isAuthenticated) {
    return (
      <Button
        size={size}
        nativeButton={false}
        render={<Link href="/dashboard" />}
        className="gap-2 bg-safety text-safety-foreground hover:bg-safety/90"
      >
        <span>Go to dashboard</span>
        <ArrowRight className="size-4" />
      </Button>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Button
        size={size}
        variant="outline"
        nativeButton={false}
        render={<Link href="/login" />}
      >
        Login
      </Button>
      <Button
        size={size}
        nativeButton={false}
        render={<Link href="/signup" />}
        className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
      >
        <span>Sign up</span>
        <ArrowRight className="size-4" />
      </Button>
    </div>
  )
}

function NavActionsFallback() {
  return (
    <div className="flex items-center gap-2">
      <div className="h-9 w-16 animate-pulse rounded-lg bg-muted" />
      <div className="h-9 w-20 animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/90 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-safety text-safety-foreground shadow-sm">
              <Box className="size-5 stroke-[2.2]" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold tracking-tight text-foreground">
                SiteSync
              </span>
              <span className="rounded bg-safety/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-safety uppercase">
                BIM
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Suspense fallback={<NavActionsFallback />}>
              <AuthActionButtons />
            </Suspense>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-navy/[0.06] via-background to-background dark:from-navy/40">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-7">
              <Badge
                variant="outline"
                className="gap-1.5 border-safety/40 bg-safety/10 px-3 py-1 text-xs font-medium text-safety"
              >
                <Building2 className="size-3.5" />
                Multi-Site Construction &amp; 3D BIM Operations
              </Badge>

              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
                Keep every construction site synced from field photos to{" "}
                <span className="text-safety">3D BIM</span>.
              </h1>

              <p className="max-w-xl text-base text-muted-foreground sm:text-lg">
                SiteSync BIM brings project managers and field engineers together in one workspace — combining multi-site progress tracking, daily site reports, interactive IFC 3D models, and real-time issue alerts.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Suspense fallback={<NavActionsFallback />}>
                  <AuthActionButtons size="lg" />
                </Suspense>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  Client-side IFC parsing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  Mobile camera uploads
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  Weekly PDF summaries
                </span>
              </div>
            </div>

            {/* Hero Architectural Card */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-lg">
                <div className="mb-4 flex items-center justify-between border-b border-border/70 pb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="size-4 text-safety" />
                    <span className="text-sm font-semibold">
                      Live Site Operations
                    </span>
                  </div>
                  <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    Synced
                  </Badge>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="rounded-xl border border-border/80 bg-muted/35 p-3">
                    <div className="flex items-center justify-between font-medium">
                      <span>Chennai Metro Tower</span>
                      <span className="text-safety">68%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
                      <div className="h-full w-[68%] rounded-full bg-safety" />
                    </div>
                  </div>

                  <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-red-700 dark:text-red-400">
                        Critical BIM Issue Pinned
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        IFC Wall
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      Shear wall reinforcement splice clearance check — visible in 3D viewer.
                    </p>
                  </div>

                  <div className="rounded-xl border border-border/80 bg-muted/35 p-3">
                    <div className="flex items-center justify-between font-medium">
                      <span>Daily Report Submitted</span>
                      <span className="text-muted-foreground">42 workers</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      Poured 38 m³ M40 concrete on Level 6 deck • Clear weather.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="text-xs font-semibold tracking-wider text-safety uppercase">
              Platform Capabilities
            </p>
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Built for real construction teams in the office and on site
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Everything required to coordinate schedules, field inspections, and 3D building models across multiple active projects.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <Card key={feature.title} className="h-full">
                  <CardHeader>
                    <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                      <Icon className="size-5" />
                    </div>
                    <CardTitle className="text-base">{feature.title}</CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {feature.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              )
            })}
          </div>
        </section>

        {/* How It Works */}
        <section className="border-t border-border bg-muted/25">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-semibold tracking-wider text-safety uppercase">
                How It Works
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                From IFC upload to weekly executive PDF in three steps
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="rounded-xl border border-border bg-card p-6"
                >
                  <span className="inline-flex rounded-md bg-safety/15 px-2.5 py-1 font-mono text-xs font-bold text-safety">
                    Step {item.step}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card/60 py-6 text-center text-xs text-muted-foreground">
        SiteSync BIM — Multi-Site Construction &amp; 3D IFC Management
      </footer>
    </div>
  )
}
