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
  /** Screens linked through the phone-remote code, this one included (0 when the remote is off). */
  linkedScreens: number
  /** Sends this screen's layout and settings to the other linked screens. */
  onSendLayout: () => Promise<void>
}

export type TabProps = SettingsProps & { set: <K extends keyof PitPrefs>(key: K, value: PitPrefs[K]) => void }
