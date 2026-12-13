import Link from "next/link"
import { ArrowLeft, Compass, Home } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <Card className="w-full max-w-md border-border text-center shadow-sm">
        <CardHeader className="items-center pb-2">
          <div className="mb-2 flex size-12 items-center justify-center rounded-xl bg-navy/10 text-navy dark:bg-safety/15 dark:text-safety">
            <Compass className="size-6" />
          </div>
          <p className="font-mono text-xs font-semibold tracking-wider text-safety uppercase">
            404 — Page Not Found
          </p>
          <CardTitle className="text-xl">
            We couldn&apos;t find that page
          </CardTitle>
          <CardDescription>
            The construction site, report, or route you requested does not exist or may have been moved.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-center gap-2.5 pt-4">
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/" />}
            className="gap-1.5"
          >
            <Home className="size-4" />
            <span>Home</span>
          </Button>
          <Button
            nativeButton={false}
            render={<Link href="/dashboard" />}
            className="gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
          >
            <ArrowLeft className="size-4" />
            <span>Go to Dashboard</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
