"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  AlertTriangle,
  Box,
  Building2,
  ChevronDown,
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
import { createClient } from "@/lib/supabase/client"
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
  { label: "Team", href: "/team", icon: Users, managerOnly: true },
  { label: "Issues", href: "/issues", icon: AlertTriangle },
  { label: "Reports", href: "/reports", icon: FileText, managerOnly: true },
  { label: "Settings", href: "/settings", icon: Settings },
]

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
  role: "manager" | "engineer" | null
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
  onNavigate,
}: SidebarNavProps) {
  const pathname = usePathname()
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.managerOnly || role === "manager"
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

        const linkContent = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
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
            {!collapsed && <span>{item.label}</span>}
          </Link>
        )

        if (collapsed) {
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger render={linkContent} />
              <TooltipContent side="right" sideOffset={8}>
                {item.label}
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
  role: "manager" | "engineer" | null
  roleLabel: string
  initials: string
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
  return role === "manager" ? "Manager" : "Site Engineer"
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
export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const supabase = React.useMemo(() => createClient(), [])
  const [collapsed, setCollapsed] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [userSummary, setUserSummary] = React.useState<UserSummary>({
    id: null,
    name: "Account",
    email: "",
    role: null,
    roleLabel: "Authenticated",
    initials: "SS",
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

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, role")
        .eq("id", user.id)
        .maybeSingle()

      if (!active) return

      const email = user.email ?? ""
      const resolvedRole: "manager" | "engineer" =
        (profile?.role ?? metaRole) === "manager" ? "manager" : "engineer"
      const name = profile?.full_name || metaName || email.split("@")[0] || "User"
      const roleLabel = formatRoleLabel(resolvedRole)
      const initials = getInitials(name, email)

      setUserSummary((prev) => {
        if (
          prev.id === user.id &&
          prev.name === name &&
          prev.email === email &&
          prev.role === resolvedRole
        ) {
          return prev
        }
        return {
          id: user.id,
          name,
          email,
          role: resolvedRole,
          roleLabel,
          initials,
        }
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
            <SidebarNav collapsed={collapsed} role={userSummary.role} />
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
                      onNavigate={() => setMobileOpen(false)}
                    />
                  </React.Suspense>
                </div>
              </SheetContent>
            </Sheet>

            <div className="flex items-center gap-2 text-sm">
              <span className="hidden font-medium text-muted-foreground sm:inline">
                SiteSync BIM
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

          <div className="flex items-center gap-2.5">
            <NotificationsBell userId={userSummary.id} />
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
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
