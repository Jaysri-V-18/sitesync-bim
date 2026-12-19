"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  AlertTriangle,
  Box,
  Building2,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  User,
  Users,
} from "lucide-react"
import { cn } from "@/lib/utils"
import {
  ALL_PERMISSIONS_OFF,
  isManagerNavigationRole,
  maskEmail,
  resolveEngineerPermissions,
  type EngineerPermissions,
  type ProfileRecord,
  type UserRole,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { GuidedTour } from "@/components/guided-tour"
import { NotificationsBell } from "@/components/notifications-bell"
import { ThemeToggle } from "@/components/theme-toggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Separator } from "@/components/ui/separator"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  managerOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Sites", href: "/sites", icon: Building2 },
  { label: "Approvals", href: "/approvals", icon: ClipboardCheck, managerOnly: true },
  { label: "Team", href: "/team", icon: Users, managerOnly: true },
  { label: "Issues", href: "/issues", icon: AlertTriangle },
  { label: "Reports", href: "/reports", icon: FileText, managerOnly: true },
  { label: "Help", href: "/help", icon: CircleHelp },
  { label: "Settings", href: "/settings", icon: Settings },
]

function getTourNavAttr(href: string): string | undefined {
  if (href === "/team") return "nav-team"
  if (href === "/reports") return "nav-reports"
  if (href === "/help") return "nav-help"
  return undefined
}

function isActiveRoute(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/" || pathname === "/dashboard"
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

function getSectionTitle(pathname: string): string {
  const match = NAV_ITEMS.find((item) => isActiveRoute(pathname, item.href))
  return match?.label ?? "Dashboard"
}

interface SidebarNavProps {
  collapsed?: boolean
  role: UserRole | null
  pendingApprovalsCount?: number
  onNavigate?: () => void
}

function BrandMark({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/dashboard"
      className={cn(
        "flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-sidebar-accent/50",
        collapsed && "justify-center px-0"
      )}
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-safety text-safety-foreground shadow-sm">
        <Box className="size-5 stroke-[2.2]" />
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold tracking-tight text-white">
              SiteSync
            </span>
            <span className="rounded bg-safety/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-safety uppercase">
              BIM
            </span>
          </div>
          <span className="text-[11px] text-sidebar-foreground/65">
            Field &amp; 3D Control
          </span>
        </div>
      )}
    </Link>
  )
}

function SidebarNav({
  collapsed = false,
  role,
  pendingApprovalsCount = 0,
  onNavigate,
}: SidebarNavProps) {
  const pathname = usePathname()
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.managerOnly || isManagerNavigationRole(role)
  )

  return (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1 px-2.5">
      {!collapsed && (
        <span className="px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-sidebar-foreground/50 uppercase">
          Workspace
        </span>
      )}
      {visibleItems.map((item) => {
        const Icon = item.icon
        const active = isActiveRoute(pathname, item.href)
        const badgeCount =
          item.href === "/approvals" && pendingApprovalsCount > 0
            ? pendingApprovalsCount
            : 0

        const linkContent = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            data-tour={getTourNavAttr(item.href)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              collapsed && "justify-center px-0 py-2.5"
            )}
          >
            {active && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full bg-safety"
              />
            )}
            <Icon
              className={cn(
                "size-4 shrink-0 transition-colors",
                active
                  ? "text-safety"
                  : "text-sidebar-foreground/70 group-hover:text-sidebar-accent-foreground"
              )}
            />
            {!collapsed && <span className="flex-1">{item.label}</span>}
            {!collapsed && badgeCount > 0 && (
              <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-safety px-1.5 text-[11px] font-bold text-safety-foreground tabular-nums">
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
            {collapsed && badgeCount > 0 && (
              <span
                aria-label={`${badgeCount} pending approvals`}
                className="absolute top-1.5 right-2 size-2 rounded-full bg-safety"
              />
            )}
          </Link>
        )

        if (collapsed) {
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger render={linkContent} />
              <TooltipContent side="right" sideOffset={8}>
                {badgeCount > 0 ? `${item.label} (${badgeCount})` : item.label}
              </TooltipContent>
            </Tooltip>
          )
        }

        return linkContent
      })}
    </nav>
  )
}

interface UserSummary {
  id: string | null
  name: string
  email: string
  role: UserRole | null
  roleLabel: string
  initials: string
  assignedSiteId: string | null
  permissions: EngineerPermissions
}

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim()
  if (!source) return "SS"
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function formatRoleLabel(role: string | undefined): string {
  if (role === "manager") return "Manager"
  if (role === "demo_manager") return "Manager (Demo)"
  return "Site Engineer"
}

function TopBarSectionTitle() {
  const pathname = usePathname()
  return (
    <h1 className="text-base font-semibold tracking-tight text-foreground">
      {getSectionTitle(pathname)}
    </h1>
  )
}

function SidebarNavFallback({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="flex flex-col gap-1 px-2.5">
      {NAV_ITEMS.map((item) => (
        <div
          key={item.href}
          className={cn(
            "h-9 rounded-lg bg-sidebar-accent/30",
            collapsed ? "mx-auto w-9" : "w-full"
          )}
        />
      ))}
    </div>
  )
}

/**
 * Application shell providing the left construction-themed navigation sidebar,
 * responsive mobile drawer, top bar with theme toggle, and user menu.
 */
const TOUR_STORAGE_PREFIX = "sitesync_tour_seen_"

interface TourControllerProps {
  userSummary: UserSummary
  onCloseMobileDrawer: () => void
}

function TourController({
  userSummary,
  onCloseMobileDrawer,
}: TourControllerProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [tourOpen, setTourOpen] = React.useState(false)
  const [pendingTourStart, setPendingTourStart] = React.useState(false)
  const autoCheckDoneForUserRef = React.useRef<string | null>(null)

  const markTourSeen = React.useCallback((userId: string | null) => {
    if (!userId || typeof window === "undefined") return
    try {
      window.localStorage.setItem(`${TOUR_STORAGE_PREFIX}${userId}`, "true")
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }, [])

  const handleCloseTour = React.useCallback(() => {
    markTourSeen(userSummary.id)
    setTourOpen(false)
    setPendingTourStart(false)
  }, [markTourSeen, userSummary.id])

  const handleStartTour = React.useCallback(() => {
    onCloseMobileDrawer()
    if (!userSummary.role) return

    if (isManagerNavigationRole(userSummary.role) && pathname !== "/dashboard") {
      setPendingTourStart(true)
      router.push("/dashboard")
      return
    }

    if (
      userSummary.role === "engineer" &&
      userSummary.assignedSiteId &&
      !pathname.startsWith(`/sites/${userSummary.assignedSiteId}`)
    ) {
      setPendingTourStart(true)
      router.push(`/sites/${userSummary.assignedSiteId}`)
      return
    }

    setTourOpen(true)
  }, [
    onCloseMobileDrawer,
    pathname,
    router,
    userSummary.assignedSiteId,
    userSummary.role,
  ])

  React.useEffect(() => {
    function onStartTourEvent() {
      handleStartTour()
    }
    window.addEventListener("sitesync:start-tour", onStartTourEvent)
    return () =>
      window.removeEventListener("sitesync:start-tour", onStartTourEvent)
  }, [handleStartTour])

  // Complete a deferred tour start once navigation lands on the target page
  React.useEffect(() => {
    if (!pendingTourStart || !userSummary.role) return
    const readyForManager =
      isManagerNavigationRole(userSummary.role) && pathname === "/dashboard"
    const readyForEngineer =
      userSummary.role === "engineer" &&
      (!userSummary.assignedSiteId ||
        pathname.startsWith(`/sites/${userSummary.assignedSiteId}`))

    if (readyForManager || readyForEngineer) {
      const timer = window.setTimeout(() => {
        setPendingTourStart(false)
        setTourOpen(true)
      }, 350)
      return () => window.clearTimeout(timer)
    }
  }, [pathname, pendingTourStart, userSummary.assignedSiteId, userSummary.role])

  // Auto-start guided tour once on first login
  React.useEffect(() => {
    if (!userSummary.id || !userSummary.role) return
    if (autoCheckDoneForUserRef.current === userSummary.id) return
    if (typeof window === "undefined") return

    let alreadySeen = false
    try {
      alreadySeen =
        window.localStorage.getItem(`${TOUR_STORAGE_PREFIX}${userSummary.id}`) ===
        "true"
    } catch {
      alreadySeen = false
    }

    if (alreadySeen) {
      autoCheckDoneForUserRef.current = userSummary.id
      return
    }

    const onTourLandingRoute =
      isManagerNavigationRole(userSummary.role)
        ? pathname === "/dashboard"
        : userSummary.assignedSiteId
          ? pathname.startsWith(`/sites/${userSummary.assignedSiteId}`)
          : pathname === "/sites"

    if (!onTourLandingRoute) return

    autoCheckDoneForUserRef.current = userSummary.id
    const timer = window.setTimeout(() => {
      setTourOpen(true)
    }, 550)

    return () => window.clearTimeout(timer)
  }, [pathname, userSummary.assignedSiteId, userSummary.id, userSummary.role])

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-tour="take-tour-btn"
        onClick={handleStartTour}
        disabled={!userSummary.role}
        aria-label="Take the tour"
        className="h-8 gap-1.5 px-2.5 text-xs font-medium"
      >
        <Compass className="size-3.5 text-safety" />
        <span className="hidden sm:inline">Take the tour</span>
        <span className="sm:hidden">Tour</span>
      </Button>

      <GuidedTour
        open={tourOpen}
        onClose={handleCloseTour}
        role={
          userSummary.role
            ? isManagerNavigationRole(userSummary.role)
              ? "manager"
              : "engineer"
            : null
        }
        assignedSiteId={userSummary.assignedSiteId}
        permissions={userSummary.permissions}
      />
    </>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const supabase = React.useMemo(() => createClient(), [])
  const [collapsed, setCollapsed] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [pendingApprovalsCount, setPendingApprovalsCount] = React.useState(0)
  const [companyName, setCompanyName] = React.useState("SiteSync BIM")
  const [userSummary, setUserSummary] = React.useState<UserSummary>({
    id: null,
    name: "Account",
    email: "",
    role: null,
    roleLabel: "Authenticated",
    initials: "SS",
    assignedSiteId: null,
    permissions: ALL_PERMISSIONS_OFF,
  })

  React.useEffect(() => {
    let active = true

    async function loadUser() {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!active || !user) return

      const metaName =
        typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : ""
      const metaRole =
        typeof user.user_metadata?.role === "string"
          ? user.user_metadata.role
          : undefined

      const { data: rawProfile, error: profileError } = await supabase
        .from("profiles")
        .select(
          "full_name, role, assigned_site_id, can_manage_costs, can_submit_reports, can_manage_daily_log, can_upload_files, can_manage_issues, can_update_progress"
        )
        .eq("id", user.id)
        .maybeSingle()

      let profile = rawProfile as Partial<ProfileRecord> | null
      let permissionsMigrated = !profileError
      if (profileError) {
        const { data: fallbackProfile } = await supabase
          .from("profiles")
          .select("full_name, role, assigned_site_id")
          .eq("id", user.id)
          .maybeSingle()
        profile = fallbackProfile as Partial<ProfileRecord> | null
        permissionsMigrated = false
      }

      if (!active) return

      const email = user.email ?? ""
      const rawRole = profile?.role ?? metaRole
      const resolvedRole: UserRole =
        rawRole === "manager"
          ? "manager"
          : rawRole === "demo_manager"
            ? "demo_manager"
            : "engineer"
      const name = profile?.full_name || metaName || email.split("@")[0] || "User"
      const roleLabel = formatRoleLabel(resolvedRole)
      const initials = getInitials(name, email)
      const assignedSiteId = profile?.assigned_site_id ?? null
      const resolvedPermissions = resolveEngineerPermissions(
        profile,
        resolvedRole === "manager" ||
          (resolvedRole === "engineer" && !permissionsMigrated)
      )

      setUserSummary({
        id: user.id,
        name,
        email: resolvedRole === "demo_manager" ? maskEmail(email) : email,
        role: resolvedRole,
        roleLabel,
        initials,
        assignedSiteId,
        permissions: resolvedPermissions,
      })
    }

    void loadUser()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session?.user) {
        router.push("/login")
        return
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        void loadUser()
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [router, supabase])

  const closeMobileDrawer = React.useCallback(() => {
    setMobileOpen(false)
  }, [])

  React.useEffect(() => {
    let active = true

    async function loadCompanyName() {
      const { data, error } = await supabase
        .from("app_settings")
        .select("company_name")
        .eq("id", 1)
        .maybeSingle()

      if (!active || error) return
      const trimmed = data?.company_name?.trim()
      if (trimmed) {
        setCompanyName(trimmed)
      }
    }

    void loadCompanyName()

    function onSettingsUpdated() {
      void loadCompanyName()
    }
    window.addEventListener("sitesync:app-settings-updated", onSettingsUpdated)

    return () => {
      active = false
      window.removeEventListener(
        "sitesync:app-settings-updated",
        onSettingsUpdated
      )
    }
  }, [supabase])

  React.useEffect(() => {
    if (!isManagerNavigationRole(userSummary.role) || !userSummary.id) {
      return
    }

    let active = true

    async function loadPendingCount() {
      const { count, error } = await supabase
        .from("cost_entries")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")

      if (!active) return
      if (!error) {
        setPendingApprovalsCount(count ?? 0)
      }
    }

    void loadPendingCount()

    function onApprovalsUpdated() {
      void loadPendingCount()
    }
    window.addEventListener("sitesync:cost-approvals-updated", onApprovalsUpdated)

    const channel = supabase
      .channel(`approvals-count-${userSummary.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userSummary.id}`,
        },
        () => {
          void loadPendingCount()
        }
      )
      .subscribe()

    return () => {
      active = false
      window.removeEventListener(
        "sitesync:cost-approvals-updated",
        onApprovalsUpdated
      )
      void supabase.removeChannel(channel)
    }
  }, [supabase, userSummary.id, userSummary.role])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push("/login")
    router.refresh()
  }

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex",
          collapsed ? "w-[68px]" : "w-64"
        )}
      >
        <div className="flex h-16 items-center border-b border-sidebar-border px-3">
          <BrandMark collapsed={collapsed} />
        </div>

        <div className="flex-1 overflow-y-auto py-4">
          <React.Suspense fallback={<SidebarNavFallback collapsed={collapsed} />}>
            <SidebarNav
              collapsed={collapsed}
              role={userSummary.role}
              pendingApprovalsCount={pendingApprovalsCount}
            />
          </React.Suspense>
        </div>

        <div className="border-t border-sidebar-border p-2.5">
          <Button
            variant="ghost"
            size={collapsed ? "icon" : "sm"}
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "w-full text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
              !collapsed && "justify-between px-3"
            )}
          >
            {!collapsed && <span className="text-xs">Collapse sidebar</span>}
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex items-center gap-3">
            {/* Mobile Navigation Drawer */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger
                render={
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Open navigation menu"
                    className="md:hidden"
                  />
                }
              >
                <Menu className="size-5" />
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-68 border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
              >
                <SheetHeader className="flex h-16 justify-center border-b border-sidebar-border px-3">
                  <SheetTitle className="sr-only">SiteSync BIM Navigation</SheetTitle>
                  <BrandMark />
                </SheetHeader>
                <div className="py-4">
                  <React.Suspense fallback={<SidebarNavFallback />}>
                    <SidebarNav
                      role={userSummary.role}
                      pendingApprovalsCount={pendingApprovalsCount}
                      onNavigate={() => setMobileOpen(false)}
                    />
                  </React.Suspense>
                </div>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 text-sm">
              <span className="hidden max-w-44 truncate font-medium text-muted-foreground sm:inline">
                {companyName}
              </span>
              <span className="hidden text-muted-foreground/50 sm:inline">/</span>
              <React.Suspense
                fallback={
                  <h1 className="text-base font-semibold tracking-tight text-foreground">
                    Workspace
                  </h1>
                }
              >
                <TopBarSectionTitle />
              </React.Suspense>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <React.Suspense
              fallback={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled
                  aria-label="Take the tour"
                  className="h-8 gap-1.5 px-2.5 text-xs font-medium"
                >
                  <Compass className="size-3.5 text-safety" />
                  <span className="hidden sm:inline">Take the tour</span>
                  <span className="sm:hidden">Tour</span>
                </Button>
              }
            >
              <TourController
                userSummary={userSummary}
                onCloseMobileDrawer={closeMobileDrawer}
              />
            </React.Suspense>
            <div data-tour="notifications-bell">
              <NotificationsBell userId={userSummary.id} />
            </div>
            <ThemeToggle />

            <Separator orientation="vertical" className="mx-0.5 h-5" />

            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    variant="ghost"
                    className="h-9 gap-2 rounded-lg px-2 hover:bg-accent"
                  />
                }
              >
                <Avatar size="sm" className="size-7">
                  <AvatarFallback className="bg-navy text-[11px] font-semibold text-navy-foreground dark:bg-safety dark:text-safety-foreground">
                    {userSummary.initials}
                  </AvatarFallback>
                </Avatar>
                <div className="hidden flex-col items-start text-left sm:flex">
                  <span className="text-xs leading-none font-medium text-foreground">
                    {userSummary.name}
                  </span>
                  <span className="mt-0.5 text-[11px] leading-none text-muted-foreground">
                    {userSummary.roleLabel}
                  </span>
                </div>
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">
                        {userSummary.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {userSummary.email || userSummary.roleLabel}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem render={<Link href="/settings" />}>
                    <User className="size-4" />
                    <span>Profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem render={<Link href="/settings" />}>
                    <Settings className="size-4" />
                    <span>Workspace Settings</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
                  <LogOut className="size-4" />
                  <span>Sign out</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto">
          {userSummary.role === "demo_manager" && (
            <div
              role="status"
              className="border-b border-amber-500/35 bg-amber-500/12 px-4 py-2 text-center text-xs font-medium text-amber-950 dark:bg-amber-500/15 dark:text-amber-200"
            >
              You are viewing a read-only manager demo.
            </div>
          )}
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
