"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Shield,
  User,
} from "lucide-react"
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
import { createClient } from "@/lib/supabase/client"

const DEMO_EMAIL = (process.env.NEXT_PUBLIC_DEMO_EMAIL?.trim() ?? "").toLowerCase()

interface ProfileSettingsFormProps {
  userId: string
  email: string
  initialFullName: string
  role: "manager" | "engineer"
  assignedSiteId: string | null
  assignedSiteName: string | null
  serverIsDemoAccount?: boolean
}

/**
 * Settings view with the "My profile" section (display name & password updates)
 * and a strict read-only lock for the configured demo account.
 */
export function ProfileSettingsForm({
  userId,
  email,
  initialFullName,
  role,
  assignedSiteId,
  assignedSiteName,
  serverIsDemoAccount = false,
}: ProfileSettingsFormProps) {
  const router = useRouter()
  const isDemoAccount =
    serverIsDemoAccount ||
    Boolean(DEMO_EMAIL && email.trim().toLowerCase() === DEMO_EMAIL)

  // Display name state
  const [displayName, setDisplayName] = React.useState(initialFullName)
  const [savedName, setSavedName] = React.useState(initialFullName)
  const [savingName, setSavingName] = React.useState(false)
  const [nameError, setNameError] = React.useState<string | null>(null)
  const [nameSuccess, setNameSuccess] = React.useState<string | null>(null)

  // Password state
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [savingPassword, setSavingPassword] = React.useState(false)
  const [passwordError, setPasswordError] = React.useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = React.useState<string | null>(
    null
  )

  async function handleSaveDisplayName(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()
    if (isDemoAccount) return

    setNameError(null)
    setNameSuccess(null)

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
            "Database policy blocked profile update. Run supabase/profile-self-update-migration.sql in your Supabase SQL Editor first."
          )
        } else {
          setNameError(profileError.message)
        }
        return
      }

      const { error: authError } = await supabase.auth.updateUser({
        data: { full_name: trimmed },
      })

      if (authError) {
        setNameError(authError.message)
        return
      }

      setDisplayName(trimmed)
      setSavedName(trimmed)
      setNameSuccess("Display name updated.")
      toast.success("Display name updated")
      router.refresh()
    } catch {
      setNameError("Unable to update display name right now. Please try again.")
    } finally {
      setSavingName(false)
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isDemoAccount) return

    setPasswordError(null)
    setPasswordSuccess(null)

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
        return
      }

      setNewPassword("")
      setConfirmPassword("")
      setPasswordSuccess("Password updated successfully.")
      toast.success("Password updated successfully")
    } catch {
      setPasswordError("Unable to change password right now. Please try again.")
    } finally {
      setSavingPassword(false)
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
          Manage your profile details and account security.
        </p>
      </div>

      {/* Account Overview */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4 text-safety" />
            Account Overview
          </CardTitle>
          <CardDescription>
            Signed-in workspace identity and role
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">
              Email
            </span>
            <p className="mt-0.5 truncate text-sm font-medium text-foreground">
              {email || "Not available"}
            </p>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
            <span className="block text-[11px] font-medium text-muted-foreground">
              Role
            </span>
            <div className="mt-1">
              <Badge
                variant="outline"
                className={
                  role === "manager"
                    ? "border-navy/30 bg-navy/10 text-navy dark:border-slate-500/30 dark:bg-slate-500/15 dark:text-slate-200"
                    : "border-safety/30 bg-safety/10 text-safety"
                }
              >
                {role === "manager" ? "Manager" : "Site Engineer"}
              </Badge>
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-muted/25 p-3">
            <span className="text-[11px] font-medium text-muted-foreground">
              Site Access
            </span>
            {role === "manager" ? (
              <p className="mt-0.5 text-sm font-medium text-foreground">
                All sites
              </p>
            ) : assignedSiteId && assignedSiteName ? (
              <Link
                href={`/sites/${assignedSiteId}`}
                className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium text-safety hover:underline"
              >
                <Building2 className="size-3.5 shrink-0" />
                <span className="truncate">{assignedSiteName}</span>
              </Link>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">
                Unassigned
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* My Profile Section */}
      <section aria-labelledby="my-profile-heading" className="space-y-4">
        <div>
          <h3
            id="my-profile-heading"
            className="text-lg font-semibold tracking-tight text-foreground"
          >
            My profile
          </h3>
          <p className="text-sm text-muted-foreground">
            Update how your name appears across reports, logs, and issues, or change your password.
          </p>
        </div>

        {isDemoAccount ? (
          <Card className="border-amber-500/35 bg-amber-500/[0.05]">
            <CardContent className="flex items-start gap-3 p-5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-400">
                <Lock className="size-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  The demo account can&apos;t be changed.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Display name and password controls are disabled for the shared read-only demo account. Sign up with your own email to customize your profile.
                </p>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Display Name Card */}
            <Card>
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="size-4 text-safety" />
                  Display name
                </CardTitle>
                <CardDescription>
                  Shown next to your updates, daily tasks, costs, and issues
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-5">
                <form onSubmit={handleSaveDisplayName} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="profile-display-name">Display name</Label>
                    <Input
                      id="profile-display-name"
                      type="text"
                      required
                      maxLength={80}
                      placeholder="Your full name"
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value)
                        setNameSuccess(null)
                      }}
                      className="h-10"
                    />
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

                  {nameSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>{nameSuccess}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={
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

            {/* Change Password Card */}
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
                    <Label htmlFor="settings-new-password">New password</Label>
                    <Input
                      id="settings-new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={6}
                      placeholder="At least 6 characters"
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value)
                        setPasswordSuccess(null)
                      }}
                      className="h-10"
                    />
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
                      placeholder="Re-enter your new password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value)
                        setPasswordSuccess(null)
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

                  {passwordSuccess && (
                    <div
                      role="status"
                      className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="size-4 shrink-0" />
                      <span>{passwordSuccess}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={savingPassword || !newPassword || !confirmPassword}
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
          </div>
        )}
      </section>
    </div>
  )
}
