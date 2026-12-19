"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Bell,
  Building2,
  CheckCircle2,
  CircleHelp,
  ClipboardCheck,
  Compass,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Palette,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  Users,
} from "lucide-react"
import { useTheme } from "next-themes"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_NOTIFICATION_PREFERENCES,
  ENGINEER_PERMISSION_META,
  isManagerNavigationRole,
  type AppSettingsRecord,
  type EngineerPermissions,
  type NotificationPreferences,
  type UserRole,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

const DEMO_EMAIL = (process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? "").toLowerCase()
const DEMO_MANAGER_EMAIL = (
  process.env.NEXT_PUBLIC_DEMO_MANAGER_EMAIL?.trim() ?? ""
).toLowerCase()
const subscribeNoop = () => () => {}

type SettingsSectionKey =
  | "profile"
  | "security"
  | "appearance"
  | "notifications"
  | "help"
  | "workspace"
  | "team"

interface ProfileSettingsFormProps {
  userId: string
  email: string
  initialFullName: string
  role: UserRole
  assignedSiteId: string | null
  assignedSiteName: string | null
  permissions: EngineerPermissions
  initialNotifications?: NotificationPreferences
  initialAppSettings?: AppSettingsRecord
  pendingApprovalsCount?: number
  serverIsDemoAccount?: boolean
  migrationNotice?: string | null
}

function getPasswordStrength(password: string): {
  label: string
  hint: string
  barClass: string
  widthClass: string
} {
  if (!password) {
    return {
      label: "Enter at least 6 characters",
      hint: "Mix uppercase, lowercase, numbers, or symbols for a stronger password.",
      barClass: "bg-muted-foreground/30",
      widthClass: "w-0",
    }
  }
  if (password.length < 6) {
    return {
      label: "Too short",
      hint: "Password must be at least 6 characters long.",
      barClass: "bg-red-500",
      widthClass: "w-1/4",
    }
  }

  let score = 1
  if (password.length >= 10) score += 1
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1

  if (score <= 1) {
    return {
      label: "Weak",
      hint: "Try adding uppercase letters, numbers, or making it 10+ characters.",
      barClass: "bg-orange-500",
      widthClass: "w-2/4",
    }
  }
  if (score === 2) {
    return {
      label: "Good",
      hint: "Add a symbol or extra characters to make it even stronger.",
      barClass: "bg-amber-500",
      widthClass: "w-3/4",
    }
  }
  return {
    label: "Strong",
    hint: "Strong password with good length and character variety.",
    barClass: "bg-emerald-500",
    widthClass: "w-full",
  }
}

function SettingSwitch({
  checked,
  disabled,
  label,
  onCheckedChange,
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onCheckedChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-safety" : "bg-muted-foreground/30"
      )}
    >
      <span
        className={cn(
          "pointer-events-none block size-4 rounded-full bg-white shadow-xs transition-transform",
          checked ? "translate-x-4" : "translate-x-0"
        )}
      />
    </button>
  )
}

/**
 * Full multi-section Settings workspace for SiteSync BIM:
 * My profile, Security, Appearance, Notifications, Help, plus manager-only
 * Workspace settings and Team/Approvals shortcuts.
 */
export function ProfileSettingsForm({
  userId,
  email,
  initialFullName,
  role,
  assignedSiteId,
  assignedSiteName,
  permissions,
  initialNotifications = DEFAULT_NOTIFICATION_PREFERENCES,
  initialAppSettings = DEFAULT_APP_SETTINGS,
  pendingApprovalsCount = 0,
  serverIsDemoAccount = false,
  migrationNotice = null,
}: ProfileSettingsFormProps) {
  const router = useRouter()
  const { theme, setTheme } = useTheme()
  const mounted = React.useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  )

  const isManager = isManagerNavigationRole(role)
  const isDemoAccount =
    serverIsDemoAccount ||
    role === "demo_manager" ||
    Boolean(DEMO_EMAIL && email.trim().toLowerCase() === DEMO_EMAIL) ||
    Boolean(
      DEMO_MANAGER_EMAIL &&
        email.trim().toLowerCase() === DEMO_MANAGER_EMAIL
    )

  const [activeSection, setActiveSection] =
    React.useState<SettingsSectionKey>("profile")

  // My profile: display name
  const [displayName, setDisplayName] = React.useState(initialFullName)
  const [savedName, setSavedName] = React.useState(initialFullName)
  const [savingName, setSavingName] = React.useState(false)
  const [nameError, setNameError] = React.useState<string | null>(null)

  // Security: password & sign out
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [savingPassword, setSavingPassword] = React.useState(false)
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [signingOut, setSigningOut] = React.useState(false)

  // Notifications preferences
  const [notifPrefs, setNotifPrefs] = React.useState<NotificationPreferences>(
    () => ({
      ...initialNotifications,
      notify_critical_issues: isManager
        ? true
        : initialNotifications.notify_critical_issues,
    })
  )
  const [savingNotifs, setSavingNotifs] = React.useState(false)
  const [notifsError, setNotifsError] = React.useState<string | null>(null)

  // Workspace settings (manager-only)
  const [companyName, setCompanyName] = React.useState(
    initialAppSettings.company_name || "SiteSync BIM"
  )
  const [warnPercent, setWarnPercent] = React.useState(
    String(initialAppSettings.budget_warn_percent ?? 80)
  )
  const [limitPercent, setLimitPercent] = React.useState(
    String(initialAppSettings.budget_limit_percent ?? 100)
  )
  const [savingWorkspace, setSavingWorkspace] = React.useState(false)
  const [workspaceError, setWorkspaceError] = React.useState<string | null>(
    null
  )

  const sections = React.useMemo(() => {
    const base: {
      id: SettingsSectionKey
      label: string
      icon: React.ComponentType<{ className?: string }>
    }[] = [
      { id: "profile", label: "My profile", icon: User },
      { id: "security", label: "Security", icon: KeyRound },
      { id: "appearance", label: "Appearance", icon: Palette },
      { id: "notifications", label: "Notifications", icon: Bell },
      { id: "help", label: "Help", icon: CircleHelp },
    ]
    if (isManager) {
      base.push(
        { id: "workspace", label: "Workspace", icon: SlidersHorizontal },
        { id: "team", label: "Team", icon: Users }
      )
    }
    return base
  }, [isManager])

  const strength = React.useMemo(
    () => getPasswordStrength(newPassword),
    [newPassword]
  )

  async function handleSaveDisplayName(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    if (isDemoAccount) return

    setNameError(null)
    const trimmed = displayName.trim()
    if (!trimmed) {
      setNameError("Please enter a display name.")
      return
    }

    setSavingName(true)
    try {
      const supabase = createClient()
      const { error: profileError } = await supabase
        .from("profiles")
        .update({ full_name: trimmed })
        .eq("id", userId)

      if (profileError) {
        const lower = profileError.message.toLowerCase()
        if (lower.includes("row-level security") || lower.includes("policy")) {
          setNameError(
            "Database policy blocked profile update. Run supabase/settings-migration.sql in your Supabase SQL Editor first."
          )
        } else {
          setNameError(profileError.message)
        }
        toast.error("Could not save display name")
        return
      }

      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: trimmed },
      })

      if (authError) {
        setNameError(authError.message)
        toast.error(authError.message)
        return
      }

      setDisplayName(trimmed)
      setSavedName(trimmed)
      toast.success("Display name saved")
      router.refresh()
    } catch {
      setNameError("Unable to update display name right now. Please try again.")
      toast.error("Unable to update display name")
    } finally {
      setSavingName(false)
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isDemoAccount) return

    setPasswordError(null)

    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters long.")
      return
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(
        "Passwords do not match. Please enter the new password twice."
      )
      return
    }

    setSavingPassword(true)
    try {
      const supabase = createClient()
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (updateError) {
        setPasswordError(updateError.message)
        toast.error(updateError.message)
        return
      }

      setNewPassword("")
      setConfirmPassword("")
      toast.success("Password updated")
    } catch {
      setPasswordError("Unable to change password right now. Please try again.")
      toast.error("Unable to change password")
    } finally {
      setSavingPassword(false)
    }
  }

  async function handleSignOut() {
    setSigningOut(true)
    try {
      const supabase = createClient()
      await supabase.auth.signOut()
      router.push("/login")
      router.refresh()
    } catch {
      toast.error("Unable to sign out right now.")
      setSigningOut(false)
    }
  }

  function handleSelectTheme(nextTheme: "light" | "dark" | "system") {
    if (isDemoAccount) return
    setTheme(nextTheme)
    const label =
      nextTheme === "light"
        ? "Light"
        : nextTheme === "dark"
          ? "Dark"
          : "System"
    toast.success(`Theme set to ${label}`)
  }

  async function handleSaveNotifications(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    if (isDemoAccount) return

    setNotifsError(null)
    setSavingNotifs(true)
    try {
      const supabase = createClient()
      const payload: NotificationPreferences = {
        ...notifPrefs,
        notify_critical_issues: isManager
          ? true
          : notifPrefs.notify_critical_issues,
      }

      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", userId)

      if (error) {
        const lower = error.message.toLowerCase()
        if (lower.includes("column") || lower.includes("policy")) {
          setNotifsError(
            "Run supabase/settings-migration.sql in your Supabase SQL Editor to enable notification preference columns."
          )
        } else {
          setNotifsError(error.message)
        }
        toast.error("Could not save notification preferences")
        return
      }

      toast.success("Notification preferences saved")
      router.refresh()
    } catch {
      setNotifsError("Failed to save notification preferences.")
      toast.error("Failed to save notification preferences")
    } finally {
      setSavingNotifs(false)
    }
  }

  async function handleSaveWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isManager || isDemoAccount) return

    setWorkspaceError(null)
    const trimmedCompany = companyName.trim()
    if (!trimmedCompany) {
      setWorkspaceError("Company name cannot be empty.")
      return
    }

    const parsedWarn = Math.round(Number(warnPercent))
    const parsedLimit = Math.round(Number(limitPercent))
    if (
      !Number.isFinite(parsedWarn) ||
      parsedWarn < 1 ||
      parsedWarn > 100
    ) {
      setWorkspaceError("Warning threshold must be between 1% and 100%.")
      return
    }
    if (
      !Number.isFinite(parsedLimit) ||
      parsedLimit < parsedWarn ||
      parsedLimit > 200
    ) {
      setWorkspaceError(
        "Limit threshold must be between the warning threshold and 200%."
      )
      return
    }

    setSavingWorkspace(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("app_settings").upsert(
        {
          id: 1,
          company_name: trimmedCompany,
          budget_warn_percent: parsedWarn,
          budget_limit_percent: parsedLimit,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      )

      if (error) {
        setWorkspaceError(
          error.message.toLowerCase().includes("app_settings")
            ? "Run supabase/settings-migration.sql in your Supabase SQL Editor to enable workspace settings."
            : error.message
        )
        toast.error("Could not save workspace settings")
        return
      }

      setCompanyName(trimmedCompany)
      setWarnPercent(String(parsedWarn))
      setLimitPercent(String(parsedLimit))
      toast.success("Workspace settings saved")
      window.dispatchEvent(new Event("sitesync:app-settings-updated"))
      router.refresh()
    } catch {
      setWorkspaceError("Failed to save workspace settings.")
      toast.error("Failed to save workspace settings")
    } finally {
      setSavingWorkspace(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          Settings
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your profile, security, theme, notifications, and workspace preferences.
        </p>
      </div>

      {migrationNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{migrationNotice}</span>
        </div>
      )}

      {isDemoAccount && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3.5"
        >
          <Lock className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="space-y-0.5">
            <p className="text-sm font-semibold text-foreground">
              The demo account can&apos;t be changed.
            </p>
            <p className="text-xs text-muted-foreground">
              You can browse all settings here, while editing controls are disabled for the shared read-only demo account.
            </p>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Mobile Tabs (< md) */}
        <nav
          aria-label="Settings sections"
          className="flex gap-1.5 overflow-x-auto pb-1 md:hidden"
        >
          {sections.map((section) => {
            const Icon = section.icon
            const active = activeSection === section.id
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => setActiveSection(section.id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "border-safety bg-safety text-safety-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                <span>{section.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Desktop Left Section List (md+) */}
        <aside className="hidden w-56 shrink-0 md:block">
          <nav
            aria-label="Settings sections"
            className="flex flex-col gap-1 rounded-xl border border-border bg-card p-2"
          >
            {sections.map((section) => {
              const Icon = section.icon
              const active = activeSection === section.id
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  className={cn(
                    "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                    active
                      ? "bg-navy/10 text-foreground dark:bg-safety/15"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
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
                      "size-4 shrink-0",
                      active ? "text-safety" : "text-muted-foreground"
                    )}
                  />
                  <span>{section.label}</span>
                </button>
              )
            })}
          </nav>
        </aside>

        {/* Right Section Content */}
        <div className="min-w-0 flex-1 space-y-6">
          {/* 1. MY PROFILE */}
          {activeSection === "profile" && (
            <>
              <Card>
                <CardHeader className="border-b border-border/70 pb-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <User className="size-4 text-safety" />
                    My profile
                  </CardTitle>
                  <CardDescription>
                    Your workspace identity, role, and assigned construction site
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5 pt-5">
                  <form onSubmit={handleSaveDisplayName} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="profile-display-name">
                          Display name
                        </Label>
                        <Input
                          id="profile-display-name"
                          type="text"
                          required
                          maxLength={80}
                          disabled={isDemoAccount || savingName}
                          placeholder="Your full name"
                          value={displayName}
                          onChange={(e) => {
                            setDisplayName(e.target.value)
                            setNameError(null)
                          }}
                          className="h-10"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="profile-email">Email (read-only)</Label>
                        <Input
                          id="profile-email"
                          type="email"
                          value={email}
                          disabled
                          readOnly
                          className="h-10 bg-muted/40"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
                        <span className="block text-[11px] font-medium text-muted-foreground">
                          Role
                        </span>
                        <div className="mt-1">
                          <Badge
                            variant="outline"
                            className={
                              isManager
                                ? "border-navy/30 bg-navy/10 text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                                : "border-safety/30 bg-safety/10 text-safety"
                            }
                          >
                            {role === "demo_manager"
                              ? "Manager (Demo)"
                              : isManager
                                ? "Manager"
                                : "Site Engineer"}
                          </Badge>
                        </div>
                      </div>

                      <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
                        <span className="block text-[11px] font-medium text-muted-foreground">
                          Assigned site
                        </span>
                        {isManager ? (
                          <p className="mt-1 text-sm font-medium text-foreground">
                            All sites (Manager)
                          </p>
                        ) : assignedSiteId && assignedSiteName ? (
                          <Link
                            href={`/sites/${assignedSiteId}`}
                            className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-safety hover:underline"
                          >
                            <Building2 className="size-3.5 shrink-0" />
                            <span className="truncate">{assignedSiteName}</span>
                          </Link>
                        ) : (
                          <p className="mt-1 text-sm text-muted-foreground">
                            Not assigned yet
                          </p>
                        )}
                      </div>
                    </div>

                    {nameError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{nameError}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        isDemoAccount ||
                        savingName ||
                        !displayName.trim() ||
                        displayName.trim() === savedName.trim()
                      }
                      className="h-10 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90 sm:w-auto"
                    >
                      {savingName ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        "Save display name"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {!isManager && (
                <Card>
                  <CardHeader className="border-b border-border/70 pb-4">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <ShieldCheck className="size-4 text-safety" />
                      My edit permissions
                    </CardTitle>
                    <CardDescription>
                      Your manager controls these.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-2.5 pt-5 sm:grid-cols-2">
                    {ENGINEER_PERMISSION_META.map((perm) => {
                      const enabled = permissions[perm.key]
                      return (
                        <div
                          key={perm.key}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border/75 bg-muted/20 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground">
                              {perm.label}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {perm.description}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className={
                              enabled
                                ? "shrink-0 border-emerald-500/35 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-400"
                                : "shrink-0 text-[10px] text-muted-foreground"
                            }
                          >
                            {enabled ? "Can edit" : "View only"}
                          </Badge>
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* 2. SECURITY */}
          {activeSection === "security" && (
            <>
              <Card>
                <CardHeader className="border-b border-border/70 pb-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <KeyRound className="size-4 text-safety" />
                    Change password
                  </CardTitle>
                  <CardDescription>
                    Enter your new password twice to update your login credentials
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-5">
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="settings-new-password">
                        New password
                      </Label>
                      <Input
                        id="settings-new-password"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={6}
                        disabled={isDemoAccount || savingPassword}
                        placeholder="At least 6 characters"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value)
                          setPasswordError(null)
                        }}
                        className="h-10"
                      />

                      {/* Strength Indicator */}
                      <div className="space-y-1 pt-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-muted-foreground">
                            Strength:
                          </span>
                          <span className="font-medium text-foreground">
                            {strength.label}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              strength.barClass,
                              strength.widthClass
                            )}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {strength.hint}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="settings-confirm-password">
                        Confirm new password
                      </Label>
                      <Input
                        id="settings-confirm-password"
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={6}
                        disabled={isDemoAccount || savingPassword}
                        placeholder="Re-enter your new password"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value)
                          setPasswordError(null)
                        }}
                        className="h-10"
                      />
                    </div>

                    {passwordError && (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                      >
                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                        <span>{passwordError}</span>
                      </div>
                    )}

                    <Button
                      type="submit"
                      disabled={
                        isDemoAccount ||
                        savingPassword ||
                        !newPassword ||
                        !confirmPassword
                      }
                      className="h-10 w-full gap-1.5 bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90 sm:w-auto"
                    >
                      {savingPassword ? (
                        <>
                          <Loader2 className="size-4 animate-spin" />
                          <span>Updating password...</span>
                        </>
                      ) : (
                        "Update password"
                      )}
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Shield className="size-4 text-safety" />
                    Session
                  </CardTitle>
                  <CardDescription>
                    Sign out of SiteSync BIM on this browser
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="h-10 w-full gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 sm:w-auto"
                  >
                    {signingOut ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <LogOut className="size-4" />
                    )}
                    <span>Sign out</span>
                  </Button>
                </CardContent>
              </Card>
            </>
          )}

          {/* 3. APPEARANCE */}
          {activeSection === "appearance" && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Palette className="size-4 text-safety" />
                  Appearance
                </CardTitle>
                <CardDescription>
                  Choose how SiteSync BIM looks on this device
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 pt-5 sm:grid-cols-3">
                {(
                  [
                    {
                      value: "light",
                      label: "Light",
                      description: "Bright surface for outdoor & office use",
                      icon: Sun,
                    },
                    {
                      value: "dark",
                      label: "Dark",
                      description: "Low-glare dark mode for evening checks",
                      icon: Moon,
                    },
                    {
                      value: "system",
                      label: "System",
                      description: "Match your phone or computer setting",
                      icon: Laptop,
                    },
                  ] as const
                ).map((option) => {
                  const Icon = option.icon
                  const isSelected = mounted && theme === option.value
                  return (
                    <button
                      key={option.value}
                      type="button"
                      disabled={isDemoAccount}
                      onClick={() => handleSelectTheme(option.value)}
                      className={cn(
                        "flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                        isSelected
                          ? "border-safety bg-safety/10 ring-1 ring-safety/40"
                          : "border-border bg-card hover:bg-muted/40"
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div className="flex size-8 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                          <Icon className="size-4" />
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="size-4 text-safety" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {option.label}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {option.description}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </CardContent>
            </Card>
          )}

          {/* 4. NOTIFICATIONS */}
          {activeSection === "notifications" && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Bell className="size-4 text-safety" />
                  Notification preferences
                </CardTitle>
                <CardDescription>
                  Choose which live in-app alerts appear in your Notification Bell
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <form onSubmit={handleSaveNotifications} className="space-y-4">
                  <div className="space-y-2.5">
                    {(
                      [
                        {
                          key: "notify_critical_issues",
                          label: "Critical issues",
                          description: isManager
                            ? "Always enabled for managers so urgent safety & BIM issues are never missed."
                            : "Alerts when a critical-severity issue is reported.",
                          lockedForManager: true,
                        },
                        {
                          key: "notify_daily_reports",
                          label: "Daily reports",
                          description:
                            "Alerts when site engineers submit structured daily site reports.",
                          lockedForManager: false,
                        },
                        {
                          key: "notify_issue_status",
                          label: "Issue status changes",
                          description:
                            "Alerts when an issue on your assigned site moves to In Progress or Resolved.",
                          lockedForManager: false,
                        },
                        {
                          key: "notify_budget_alerts",
                          label: "Budget alerts",
                          description:
                            "Alerts when approved spending crosses your site budget warning or limit threshold.",
                          lockedForManager: false,
                        },
                        {
                          key: "notify_cost_approvals",
                          label: "Cost approvals",
                          description: isManager
                            ? "Grouped alerts when site engineers submit pending cost entries."
                            : "Alerts when your submitted cost entry is approved or rejected.",
                          lockedForManager: false,
                        },
                      ] as {
                        key: keyof NotificationPreferences
                        label: string
                        description: string
                        lockedForManager: boolean
                      }[]
                    ).map((item) => {
                      const locked = isManager && item.lockedForManager
                      const checked = locked ? true : notifPrefs[item.key]

                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-4 rounded-xl border border-border/80 bg-muted/20 p-3.5"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-foreground">
                                {item.label}
                              </span>
                              {locked && (
                                <Badge variant="secondary" className="text-[10px]">
                                  Required for managers
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {item.description}
                            </p>
                          </div>

                          <SettingSwitch
                            checked={checked}
                            disabled={isDemoAccount || savingNotifs || locked}
                            label={item.label}
                            onCheckedChange={(next) =>
                              setNotifPrefs((prev) => ({
                                ...prev,
                                [item.key]: next,
                              }))
                            }
                          />
                        </div>
                      )
                    })}
                  </div>

                  {notifsError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{notifsError}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isDemoAccount || savingNotifs}
                    className="h-10 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90 sm:w-auto"
                  >
                    {savingNotifs ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Saving preferences...</span>
                      </>
                    ) : (
                      "Save notification preferences"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* 5. HELP */}
          {activeSection === "help" && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <CircleHelp className="size-4 text-safety" />
                  Help &amp; Guided Tour
                </CardTitle>
                <CardDescription>
                  Replay the interactive walkthrough or read quick guides for your role
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 pt-5 sm:grid-cols-2">
                <div className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-muted/20 p-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Interactive guided tour
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Walk through your main workspace screens and see what you can view or edit.
                    </p>
                  </div>
                  <Button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(new Event("sitesync:start-tour"))
                    }
                    className="h-9 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90 sm:w-auto"
                  >
                    <Compass className="size-4" />
                    <span>Take the tour again</span>
                  </Button>
                </div>

                <div className="flex flex-col justify-between gap-4 rounded-xl border border-border/80 bg-muted/20 p-4">
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-foreground">
                      Help &amp; Quick Guide
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Plain-language guides for 3D issue pinning, budgets, and team permissions.
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={<Link href="/help" />}
                    className="h-9 w-full gap-1.5 sm:w-auto"
                  >
                    <CircleHelp className="size-4 text-safety" />
                    <span>Open Help page</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 6. WORKSPACE (MANAGER ONLY) */}
          {activeSection === "workspace" && isManager && (
            <Card>
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <SlidersHorizontal className="size-4 text-safety" />
                  Workspace Settings
                </CardTitle>
                <CardDescription>
                  Customize your company name (shown in the top bar and weekly PDF) and budget alert thresholds
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <form onSubmit={handleSaveWorkspace} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="workspace-company-name">Company name</Label>
                    <Input
                      id="workspace-company-name"
                      type="text"
                      required
                      maxLength={80}
                      disabled={isDemoAccount || savingWorkspace}
                      placeholder="e.g., Apex Civil Infra Pvt. Ltd."
                      value={companyName}
                      onChange={(e) => {
                        setCompanyName(e.target.value)
                        setWorkspaceError(null)
                      }}
                      className="h-10"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Displayed in the top navigation bar and in the header and footer of exported weekly PDFs.
                    </p>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="workspace-warn-pct">
                        Budget warning threshold (%)
                      </Label>
                      <Input
                        id="workspace-warn-pct"
                        type="number"
                        min={1}
                        max={100}
                        required
                        disabled={isDemoAccount || savingWorkspace}
                        value={warnPercent}
                        onChange={(e) => {
                          setWarnPercent(e.target.value)
                          setWorkspaceError(null)
                        }}
                        className="h-10"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Default is 80%. Triggers a warning alert when approved spend crosses this %.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="workspace-limit-pct">
                        Budget limit threshold (%)
                      </Label>
                      <Input
                        id="workspace-limit-pct"
                        type="number"
                        min={1}
                        max={200}
                        required
                        disabled={isDemoAccount || savingWorkspace}
                        value={limitPercent}
                        onChange={(e) => {
                          setLimitPercent(e.target.value)
                          setWorkspaceError(null)
                        }}
                        className="h-10"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Default is 100%. Triggers a critical over-budget alert when exceeded.
                      </p>
                    </div>
                  </div>

                  {workspaceError && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" />
                      <span>{workspaceError}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isDemoAccount || savingWorkspace}
                    className="h-10 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90 sm:w-auto"
                  >
                    {savingWorkspace ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Saving workspace...</span>
                      </>
                    ) : (
                      "Save workspace settings"
                    )}
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}

          {/* 7. TEAM SHORTCUT (MANAGER ONLY) */}
          {activeSection === "team" && isManager && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Card className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="mb-1 flex size-9 items-center justify-center rounded-lg bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
                    <Users className="size-4" />
                  </div>
                  <CardTitle className="text-base">Team Management</CardTitle>
                  <CardDescription>
                    Assign site engineers to construction sites and toggle their six edit permissions.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    nativeButton={false}
                    render={<Link href="/team" />}
                    className="h-9 w-full bg-navy text-navy-foreground hover:bg-navy/90 dark:bg-safety dark:text-safety-foreground dark:hover:bg-safety/90"
                  >
                    Open Team page
                  </Button>
                </CardContent>
              </Card>

              <Card className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="mb-1 flex items-center justify-between">
                    <div className="flex size-9 items-center justify-center rounded-lg bg-safety/15 text-safety">
                      <ClipboardCheck className="size-4" />
                    </div>
                    {pendingApprovalsCount > 0 && (
                      <Badge className="bg-safety text-safety-foreground">
                        {pendingApprovalsCount} pending
                      </Badge>
                    )}
                  </div>
                  <CardTitle className="text-base">Cost Approvals</CardTitle>
                  <CardDescription>
                    Review, approve, or reject pending cost entries submitted by engineers across all sites.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={<Link href="/approvals" />}
                    className="h-9 w-full"
                  >
                    Open Approvals page
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
