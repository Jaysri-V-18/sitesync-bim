import { Box } from "lucide-react"
import { ThemeToggle } from "@/components/theme-toggle"
import { Card, CardContent } from "@/components/ui/card"

interface AuthShellProps {
  title: string
  subtitle: string
  children: React.ReactNode
}

/**
 * Centered authentication layout for /login and /signup routes.
 */
export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-background px-4 py-10 text-foreground">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-safety text-safety-foreground shadow-sm">
            <Box className="size-6 stroke-[2.2]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xl font-bold tracking-tight text-foreground">
              SiteSync
            </span>
            <span className="rounded bg-safety/15 px-1.5 py-0.5 text-xs font-bold tracking-wider text-safety uppercase">
              BIM
            </span>
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
        </div>

        <Card className="border border-border bg-card shadow-sm">
          <CardContent className="p-6">{children}</CardContent>
        </Card>
      </div>
    </div>
  )
}
