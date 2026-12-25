// Props shared by the settings dialog and its tabs.
import type { PitPrefs } from '@/lib/settings'
import type { SourceStatus } from '@/lib/types'

export interface SettingsProps {
  open: boolean
  onClose: () => void
  prefs: PitPrefs
  onChange: (p: PitPrefs) => void
  team: number | null
  season: number
  eventCode: string
  demo: boolean
  ftcEvents: SourceStatus
  onSwitchTeam: (team: number | null) => void
  changeEventHref: string
}

export type TabProps = SettingsProps & { set: <K extends keyof PitPrefs>(key: K, value: PitPrefs[K]) => void }
