"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Popover } from "@base-ui/react/popover"
import { Bell, CheckCheck, Circle } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  formatRelativeTime,
  type NotificationRecord,
} from "@/lib/sitesync"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

interface NotificationsBellProps {
  userId: string | null
}

let browserSupabase: ReturnType<typeof createClient> | null = null
function getBrowserSupabase() {
  if (!browserSupabase) {
    browserSupabase = createClient()
  }
  return browserSupabase
}

/**
 * Top-bar notification bell displaying unread badge count, live Supabase Realtime
 * updates, click-to-open navigation, and "Mark all as read".
 */
export function NotificationsBell({ userId }: NotificationsBellProps) {
  const router = useRouter()
  const [notifications, setNotifications] = React.useState<NotificationRecord[]>(
    []
  )
  const [open, setOpen] = React.useState(false)
  const [markingAll, setMarkingAll] = React.useState(false)

  React.useEffect(() => {
    if (!userId) return

    const supabase = getBrowserSupabase()
    let active = true

    async function fetchInitialNotifications() {
      const { data, error } = await supabase
        .from("notifications")
        .select("id, user_id, title, message, link, is_read, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(25)

      if (!active || error || !data) return
      setNotifications(data as NotificationRecord[])
    }

    void fetchInitialNotifications()

    const channel = supabase
      .channel(`notifications-realtime-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const incoming = payload.new as NotificationRecord
          setNotifications((prev) => {
            if (prev.some((item) => item.id === incoming.id)) return prev
            return [incoming, ...prev].slice(0, 30)
          })
          toast(incoming.title, {
            description: incoming.message,
          })
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const updated = payload.new as NotificationRecord
          setNotifications((prev) =>
            prev.map((item) => (item.id === updated.id ? updated : item))
          )
        }
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const removedId = (payload.old as { id?: string } | null)?.id
          if (!removedId) return
          setNotifications((prev) =>
            prev.filter((item) => item.id !== removedId)
          )
        }
      )
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [userId])

  const visibleNotifications = React.useMemo(
    () => (userId ? notifications : []),
    [userId, notifications]
  )

  const unreadCount = React.useMemo(
    () => visibleNotifications.filter((n) => !n.is_read).length,
    [visibleNotifications]
  )

  async function handleNotificationClick(notification: NotificationRecord) {
    setOpen(false)

    if (!notification.is_read) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item
        )
      )
      const supabase = getBrowserSupabase()
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notification.id)
    }

    if (notification.link) {
      router.push(notification.link)
    }
  }

  async function handleMarkAllAsRead() {
    if (!userId || unreadCount === 0) return
    setMarkingAll(true)
    setNotifications((prev) =>
      prev.map((item) => ({ ...item, is_read: true }))
    )
    try {
      const supabase = getBrowserSupabase()
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false)

      if (error) {
        toast.error(error.message)
      }
    } finally {
      setMarkingAll(false)
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : "Notifications"
            }
            className="relative size-9 rounded-lg hover:bg-accent"
          />
        }
      >
        <Bell className="size-4.5 text-foreground" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-safety px-1 text-[10px] font-bold leading-none text-safety-foreground shadow-xs">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner
          align="end"
          side="bottom"
          sideOffset={8}
          className="isolate z-50 outline-none"
        >
          <Popover.Popup className="w-80 overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none sm:w-96 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95">
            <div className="flex items-center justify-between border-b border-border/70 px-3 py-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span>Notifications</span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-safety/15 px-1.5 py-0.5 text-[11px] font-semibold text-safety">
                    {unreadCount} new
                  </span>
                )}
              </div>

              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markingAll}
                  onClick={handleMarkAllAsRead}
                  className="inline-flex items-center gap-1 text-xs font-medium text-safety hover:underline disabled:opacity-50"
                >
                  <CheckCheck className="size-3.5" />
                  <span>Mark all as read</span>
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {visibleNotifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                  You&apos;re all caught up. Critical issues, daily reports, and status updates will appear here live.
                </div>
              ) : (
                <div className="divide-y divide-border/60">
                  {visibleNotifications.map((notification) => (
                    <button
                      key={notification.id}
                      type="button"
                      onClick={() => handleNotificationClick(notification)}
                      className={cn(
                        "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/70",
                        !notification.is_read && "bg-safety/5"
                      )}
                    >
                      <span className="mt-1.5 shrink-0">
                        <Circle
                          className={cn(
                            "size-2",
                            notification.is_read
                              ? "fill-transparent text-transparent"
                              : "fill-safety text-safety"
                          )}
                        />
                      </span>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-xs",
                              notification.is_read
                                ? "font-medium text-foreground"
                                : "font-semibold text-foreground"
                            )}
                          >
                            {notification.title}
                          </span>
                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {formatRelativeTime(notification.created_at)}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {notification.message}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
