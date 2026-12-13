import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

interface EmptySectionProps {
  title: string
  description: string
  badge?: string
  icon: LucideIcon
  emptyTitle: string
  emptyDescription: string
}

/**
 * Shared empty-state shell for top-level workspace sections before data is connected.
 */
export function EmptySection({
  title,
  description,
  badge,
  icon: Icon,
  emptyTitle,
  emptyDescription,
}: EmptySectionProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            {badge && (
              <Badge
                variant="outline"
                className="border-safety/30 bg-safety/10 text-safety"
              >
                {badge}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        </div>
      </div>

      <Card className="border border-dashed border-border bg-card/60">
        <CardHeader className="items-center pt-10 text-center">
          <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
            <Icon className="size-6" />
          </div>
          <CardTitle className="text-lg">{emptyTitle}</CardTitle>
          <CardDescription className="max-w-md">
            {emptyDescription}
          </CardDescription>
        </CardHeader>
        <CardContent className="pb-10" />
      </Card>
    </div>
  )
}
