import { Settings } from "lucide-react"
import { EmptySection } from "@/components/empty-section"

export default function SettingsPage() {
  return (
    <EmptySection
      title="Settings"
      description="Configure organization details, team roles, and Supabase storage integrations."
      icon={Settings}
      emptyTitle="Workspace settings"
      emptyDescription="Organization preferences, role permissions, and IFC viewer defaults will be configured here."
    />
  )
}
