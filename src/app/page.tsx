import { Suspense } from "react"
import Image from "next/image"
import Link from "next/link"
import { connection } from "next/server"
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Box,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  HardHat,
  HelpCircle,
  LayoutDashboard,
  Layers,
  ShieldCheck,
  UserCheck,
} from "lucide-react"
import {
  BrowserFrame,
  CostBudgetPreview,
  EngineerPermissionsPreview,
} from "@/components/landing/action-previews"
import { TryDemoButton } from "@/components/landing/try-demo-button"
import { ThemeToggle } from "@/components/theme-toggle"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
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
      "Managers receive instant alerts for critical issues, daily reports, and budget thresholds, while engineers are notified on status updates.",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Site Access",
    description:
      "Granular per-engineer permissions and Row-Level Security keep project managers in control while scoping site engineers to their assigned sites.",
  },
] as const

const AUDIENCES = [
  {
    icon: Briefcase,
    title: "Project managers",
    description:
      "See every site's progress, budget used, and critical issues in one portfolio view—and export weekly client PDFs in one click.",
  },
  {
    icon: HardHat,
    title: "Site engineers",
    description:
      "Log daily work, snap site photos, submit daily reports, and pin defects on the 3D BIM model right from a phone on site.",
  },
  {
    icon: UserCheck,
    title: "Clients",
    description:
      "Stay updated with clear completion percentages, structured weekly PDF summaries with site photos, and transparent cost tracking.",
  },
] as const

const STEPS = [
  {
    step: "01",
    title: "Set up sites & upload IFC models",
    description:
      "Project managers register construction sites, upload the building's .ifc model, set budgets, and assign site engineers.",
  },
  {
    step: "02",
    title: "Capture field updates & 3D issues",
    description:
      "Site engineers submit daily work logs, costs, mobile progress photos, and defects pinned directly to 3D elements.",
  },
  {
    step: "03",
    title: "Track analytics, alerts & weekly PDFs",
    description:
      "Review progress trends, cost vs. budget charts, and real-time alerts, then export weekly PDF summaries.",
  },
] as const

const FAQS = [
  {
    question: "What is BIM?",
    answer:
      "BIM (Building Information Modeling) is a 3D digital model of a building stored in an .ifc file. In SiteSync BIM, you can view that 3D model in your browser, click walls or beams to inspect their details, and pin site issues directly onto them.",
  },
  {
    question: "Can engineers edit everything?",
    answer:
      "No. New engineers start with view-only access. The project manager chooses which of the six permissions (Costs, Reports, Daily Log, Photos & Files, Issues, and Progress) each engineer can edit.",
  },
  {
    question: "Does it work on a phone?",
    answer:
      "Yes. SiteSync BIM is built for mobile browsers as well as desktop, so engineers can log daily work, upload camera photos, check costs, and inspect 3D models right from the field.",
  },
  {
    question: "Is my data secure?",
    answer:
      "Yes. All logins use Supabase authentication, files live in private storage accessed via short-lived signed links, and database Row-Level Security ensures users only see and edit what their role allows.",
  },
] as const

async function AuthActionButtons({
  size = "default",
  includeDemo = false,
  align = "left",
}: {
  size?: "default" | "lg"
  includeDemo?: boolean
  align?: "left" | "center"
}) {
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
    <div
      className={
        align === "center"
          ? "flex flex-col items-center gap-3"
          : "flex flex-col items-start gap-3"
      }
    >
      <div
        className={
          align === "center"
            ? "flex flex-wrap items-center justify-center gap-2.5"
            : "flex flex-wrap items-center gap-2.5"
        }
      >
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
      {includeDemo && (
        <TryDemoButton
          size={size}
          showNote
          noteAlign={align === "center" ? "center" : "left"}
        />
      )}
    </div>
  )
}

function NavActionsFallback({ includeDemo = false }: { includeDemo?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-9 w-16 animate-pulse rounded-lg bg-muted" />
      <div className="h-9 w-20 animate-pulse rounded-lg bg-muted" />
      {includeDemo && (
        <div className="h-9 w-28 animate-pulse rounded-lg bg-muted" />
      )}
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
                SiteSync BIM brings project managers and field engineers together in one workspace — combining multi-site progress tracking, daily work &amp; cost logs, interactive 3D IFC models, and real-time issue alerts.
              </p>

              <div className="pt-1">
                <Suspense fallback={<NavActionsFallback includeDemo />}>
                  <AuthActionButtons size="lg" includeDemo />
                </Suspense>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground sm:text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  Client-side IFC parsing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 text-emerald-500" />
                  Daily costs &amp; budgets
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
                      <span className="text-muted-foreground">62 workers</span>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      Poured 42.5 m³ M40 concrete on Level 12 shear walls • Clear weather.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* See It In Action */}
        <section
          aria-labelledby="see-in-action-heading"
          className="border-b border-border bg-muted/20"
        >
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-semibold tracking-wider text-safety uppercase">
                See It In Action
              </p>
              <h2
                id="see-in-action-heading"
                className="text-2xl font-bold tracking-tight sm:text-3xl"
              >
                Everything your construction team sees on day one
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Real screens from the SiteSync BIM workspace—from portfolio tracking and 3D model pinning to daily budgets and engineer permissions.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {/* Card 1: Dashboard Screenshot */}
              <Card className="flex flex-col overflow-hidden">
                <CardContent className="flex-1 p-4 pb-3">
                  <BrowserFrame urlLabel="sitesync-bim.app/dashboard">
                    <div className="relative aspect-[16/10] w-full bg-muted">
                      <Image
                        src="/screenshots/dashboard.png"
                        alt="SiteSync BIM multi-site operations dashboard showing site cards and issue counts"
                        fill
                        loading="lazy"
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-cover object-top"
                      />
                    </div>
                  </BrowserFrame>
                </CardContent>
                <CardHeader className="pt-1 pb-4">
                  <CardTitle className="text-base">
                    One dashboard for every site
                  </CardTitle>
                </CardHeader>
              </Card>

              {/* Card 2: 3D Model Screenshot */}
              <Card className="flex flex-col overflow-hidden">
                <CardContent className="flex-1 p-4 pb-3">
                  <BrowserFrame urlLabel="sitesync-bim.app/sites/model">
                    <div className="relative aspect-[16/10] w-full bg-muted">
                      <Image
                        src="/screenshots/3d-model.png"
                        alt="SiteSync BIM 3D IFC viewer with issues pinned to building elements"
                        fill
                        loading="lazy"
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-cover object-top"
                      />
                    </div>
                  </BrowserFrame>
                </CardContent>
                <CardHeader className="pt-1 pb-4">
                  <CardTitle className="text-base">
                    Pin defects on the 3D model
                  </CardTitle>
                </CardHeader>
              </Card>

              {/* Card 3: Cost & Budget Preview (Code) */}
              <Card className="flex flex-col overflow-hidden">
                <CardContent className="flex-1 p-4 pb-3">
                  <CostBudgetPreview />
                </CardContent>
                <CardHeader className="pt-1 pb-4">
                  <CardTitle className="text-base">
                    Track daily cost against budget
                  </CardTitle>
                </CardHeader>
              </Card>

              {/* Card 4: Engineer Permissions Preview (Code) */}
              <Card className="flex flex-col overflow-hidden">
                <CardContent className="flex-1 p-4 pb-3">
                  <EngineerPermissionsPreview />
                </CardContent>
                <CardHeader className="pt-1 pb-4">
                  <CardTitle className="text-base">
                    Choose what each engineer can edit
                  </CardTitle>
                </CardHeader>
              </Card>
            </div>
          </div>
        </section>

        {/* Who Is It For */}
        <section
          aria-labelledby="who-is-it-for-heading"
          className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18"
        >
          <div className="mb-10 max-w-2xl space-y-2">
            <p className="text-xs font-semibold tracking-wider text-safety uppercase">
              Who Is It For
            </p>
            <h2
              id="who-is-it-for-heading"
              className="text-2xl font-bold tracking-tight sm:text-3xl"
            >
              Built for every stakeholder on a construction project
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {AUDIENCES.map((item) => {
              const Icon = item.icon
              return (
                <Card key={item.title} className="h-full">
                  <CardHeader>
                    <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                      <Icon className="size-5" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                    <CardDescription className="text-sm leading-relaxed">
                      {item.description}
                    </CardDescription>
                  </CardHeader>
                </Card>
              )
            })}
          </div>
        </section>

        {/* Capabilities */}
        <section className="border-t border-border bg-muted/20">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="mb-10 max-w-2xl space-y-2">
              <p className="text-xs font-semibold tracking-wider text-safety uppercase">
                Platform Capabilities
              </p>
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Built for real construction teams in the office and on site
              </h2>
              <p className="text-sm text-muted-foreground sm:text-base">
                Everything required to coordinate schedules, field inspections, budgets, and 3D building models across multiple active projects.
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
          </div>
        </section>

        {/* How It Works */}
        <section className="border-t border-border">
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

        {/* FAQ */}
        <section
          aria-labelledby="faq-heading"
          className="border-t border-border bg-muted/20"
        >
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-18">
            <div className="mb-8 max-w-2xl space-y-2">
              <p className="text-xs font-semibold tracking-wider text-safety uppercase">
                FAQ
              </p>
              <h2
                id="faq-heading"
                className="text-2xl font-bold tracking-tight sm:text-3xl"
              >
                Common questions
              </h2>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {FAQS.map((faq) => (
                <Card key={faq.question} className="h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <HelpCircle className="size-4 shrink-0 text-safety" />
                      <span>{faq.question}</span>
                    </CardTitle>
                    <CardDescription className="pt-1 text-sm leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </CardDescription>
                  </CardHeader>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Bottom Call-To-Action */}
        <section className="border-t border-border bg-gradient-to-b from-muted/20 to-navy/[0.07] dark:to-navy/35">
          <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6 sm:py-16">
            <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-card px-5 py-10 text-center shadow-sm sm:px-10 sm:py-12">
              <Badge
                variant="outline"
                className="border-safety/40 bg-safety/10 text-xs font-medium text-safety"
              >
                Ready to explore SiteSync BIM?
              </Badge>
              <h2 className="max-w-2xl text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Bring your sites, budgets, and 3D models into one workspace
              </h2>
              <p className="max-w-xl text-sm text-muted-foreground sm:text-base">
                Create your account in seconds, sign in to your team workspace, or jump straight into the live read-only site demo.
              </p>

              <div className="pt-1">
                <Suspense fallback={<NavActionsFallback includeDemo />}>
                  <AuthActionButtons size="lg" includeDemo align="center" />
                </Suspense>
              </div>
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
