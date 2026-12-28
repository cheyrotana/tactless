import type { ReactNode } from 'react'

const solid = (shape: ReactNode): React.JSX.Element => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {shape}
  </svg>
)
const line = (shape: ReactNode): React.JSX.Element => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {shape}
  </svg>
)

export const PlayIcon = solid(<path d="M6 3v18l15-9z" />)
export const PauseIcon = solid(
  <>
    <rect x="4" y="3" width="6" height="18" rx="2" />
    <rect x="14" y="3" width="6" height="18" rx="2" />
  </>
)
export const NextIcon = solid(
  <>
    <path d="M4 4v16l12-8z" />
    <rect x="17" y="4" width="4" height="16" rx="1.500" />
  </>
)
export const PrevIcon = solid(
  <>
    <path d="M20 4v16L8 12z" />
    <rect x="3" y="4" width="4" height="16" rx="1.500" />
  </>
)
export const SpeakerIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor" />
    <path
      d="M17 8a6 6 0 0 1 0 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
)
export const MutedIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor" />
    <path
      d="M17 9.500l5 5M22 9.500l-5 5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.600"
      strokeLinecap="round"
    />
  </svg>
)
export const DesktopIcon = solid(
  <>
    <path
      fillRule="evenodd"
      d="M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm9 3v5h6V6z"
    />
    <rect x="7" y="19" width="10" height="3" rx="1.500" />
  </>
)
export const CloseIcon = line(<path d="M6 6l12 12M18 6L6 18" />)
export const MinimiseIcon = line(<path d="M5 17h14" />)
export const ClockIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="currentColor" />
    <path
      d="M12 7v5l3 2"
      fill="none"
      stroke="var(--c)"
      strokeWidth="2.600"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
)
export const RecordIcon = solid(
  <path
    fillRule="evenodd"
    d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"
  />
)
export const SwitchIcon = solid(
  <path
    fillRule="evenodd"
    d="M8 6h8a6 6 0 0 1 0 12H8A6 6 0 0 1 8 6zm8 2.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z"
  />
)
export const BinIcon = solid(
  <>
    <rect x="2" y="4" width="20" height="3.500" rx="1.700" />
    <rect x="8.500" y="1.500" width="7" height="4" rx="1.500" />
    <path d="M4 9.500h16l-1.500 11.300a2 2 0 0 1-2 1.700h-9a2 2 0 0 1-2-1.700z" />
  </>
)
export const TickIcon = line(<path d="M4 13l5 5L20 6" />)
export const UndoIcon = line(<path d="M8 4L3 9l5 5M4 9h10a6 6 0 0 1 0 12h-3" />)
export const SearchIcon = line(
  <>
    <circle cx="10" cy="10" r="6.500" />
    <path d="M15 15l6 6" />
  </>
)
export const FolderIcon = solid(
  <path d="M2 6a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" />
)
export const LayersIcon = solid(
  <>
    <rect x="2" y="3" width="20" height="8" rx="3" />
    <rect x="2" y="13" width="20" height="8" rx="3" opacity=".6" />
  </>
)
export const CopyIcon = solid(
  <>
    <rect x="8" y="2" width="14" height="15" rx="3" opacity=".5" />
    <rect x="2" y="7" width="14" height="15" rx="3" />
  </>
)
export const HourglassIcon = solid(
  <path d="M5 2h14a1.500 1.500 0 0 1 0 3h-1c0 4-2 5.500-4 7 2 1.500 4 3 4 7h1a1.500 1.500 0 0 1 0 3H5a1.500 1.500 0 0 1 0-3h1c0-4 2-5.500 4-7-2-1.500-4-3-4-7H5a1.500 1.500 0 0 1 0-3z" />
)
export const WarningIcon = solid(
  <path
    fillRule="evenodd"
    d="M10.300 3.500a2 2 0 0 1 3.400 0l8.500 14.500a2 2 0 0 1-1.700 3h-17a2 2 0 0 1-1.700-3zM10.500 9v5h3V9zm0 6.500v3h3v-3z"
  />
)
export const InstallerIcon = line(<path d="M12 2v11M7 9l5 5 5-5M3 20h18" />)
export const FileIcon = solid(
  <path d="M4 3a2 2 0 0 1 2-2h8l6 6v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
)
export const IslandIcon = solid(
  <path
    fillRule="evenodd"
    d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm4.500 3a2 2 0 0 0 0 4h7a2 2 0 0 0 0-4z"
  />
)
export const HideIcon = line(
  <>
    <path d="M2 12c3-5 6.500-7 10-7s7 2 10 7c-3 5-6.500 7-10 7s-7-2-10-7z" strokeWidth="2.600" />
    <path d="M4 21L20 3" />
  </>
)
export const CodeIcon = line(<path d="M8 6l-6 6 6 6M16 6l6 6-6 6" />)
export const TerminalIcon = line(<path d="M4 5l7 7-7 7M13 19h7" />)
export const CursorIcon = solid(<path d="M5 2l15 11-7 1.500L9.500 21z" />)
export const ClaudeIcon = line(<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9" />)
export const AppIcon = solid(
  <path
    fillRule="evenodd"
    d="M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 6v9h14V9z"
  />
)
export const UnsavedIcon = line(<path d="M12 16V4M6 9l6-6 6 6M4 21h16" />)
export const BoltIcon = solid(<path d="M13 1L4 14h6l-1 9 10-14h-7z" />)
export const DriveIcon = solid(
  <path
    fillRule="evenodd"
    d="M7 4h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zm10 9a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"
  />
)
export const MonitorIcon = solid(
  <>
    <rect x="2" y="3" width="20" height="14" rx="3" />
    <rect x="7" y="19" width="10" height="3" rx="1.500" />
  </>
)
export const HeadphonesIcon = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M4 14a8 8 0 0 1 16 0" fill="none" stroke="currentColor" strokeWidth="3" />
    <rect x="2" y="13" width="6" height="9" rx="3" />
    <rect x="16" y="13" width="6" height="9" rx="3" />
  </svg>
)
export const NetworkIcon = solid(
  <>
    <rect x="8" y="2" width="8" height="7" rx="2" />
    <rect x="2" y="15" width="8" height="7" rx="2" />
    <rect x="14" y="15" width="8" height="7" rx="2" />
    <path d="M10.500 8h3v3H19v5h-3v-2H8v2H5v-5h5.500z" />
  </>
)
export const PlugIcon = solid(
  <path d="M7 2h3v5h4V2h3v5h2v5a7 7 0 0 1-5.500 6.800V22h-3v-3.200A7 7 0 0 1 5 12V7h2z" />
)
export const HandIcon = solid(
  <path d="M8 12V4.500a1.500 1.500 0 0 1 3 0V10h.5V3a1.500 1.500 0 0 1 3 0v7h.5V5a1.500 1.500 0 0 1 3 0v10a7 7 0 0 1-7 7c-3 0-4.500-1.500-6-4l-3-5a1.600 1.600 0 0 1 2.700-1.700z" />
)
export const MicIcon = line(
  <path d="M12 3.500v8M8.500 7v4a3.500 3.500 0 0 0 7 0V7a3.500 3.500 0 0 0-7 0M4.500 11.500a7.500 7.500 0 0 0 15 0M12 19v3" />
)
export const BellIcon = solid(
  <path d="M12 2a7 7 0 0 1 7 7v5l2 4H3l2-4V9a7 7 0 0 1 7-7zM9 20h6a3 3 0 0 1-6 0z" />
)
export const CalendarIcon = solid(
  <path
    fillRule="evenodd"
    d="M7 2h3v2h4V2h3v2h1a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h1zM6 10v9h12v-9z"
  />
)
export const EyeIcon = solid(
  <path
    fillRule="evenodd"
    d="M12 5c5 0 9 4 10.500 7-1.500 3-5.500 7-10.500 7S3 15 1.500 12C3 9 7 5 12 5zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"
  />
)
export const PushpinIcon = solid(<path d="M8 2h8l-1 7 4 4v2h-5.500v7h-3v-7H5v-2l4-4z" />)
export const DropIcon = solid(
  <path d="M12 2c4 5 7 8.500 7 12.500a7 7 0 0 1-14 0C5 10.500 8 7 12 2z" />
)
export const CameraIcon = line(<path d="M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M12 9v6M9 12h6" />)
export const TextIcon = line(<path d="M5 8V5h14v3M12 5v14M9 19h6" />)
export const PenIcon = solid(<path d="M16 2l6 6L8 22H2v-6z" />)
export const MoonIcon = solid(<path d="M20 14.500A9 9 0 0 1 9.500 4a9 9 0 1 0 10.500 10.500z" />)
export const BatteryIcon = solid(
  <path
    fillRule="evenodd"
    d="M4 6h14a3 3 0 0 1 3 3v.5h2v5h-2v.5a3 3 0 0 1-3 3H4a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3zm0 3v6h8V9z"
  />
)
export const PowerIcon = line(<path d="M12 3v9M6.500 7a8 8 0 1 0 11 0" />)
export const LaptopIcon = solid(
  <>
    <rect x="4" y="4" width="16" height="11" rx="2" />
    <rect x="1" y="17" width="22" height="3.500" rx="1.700" />
  </>
)
export const UpdateIcon = line(<path d="M20 12a8 8 0 1 1-2.500-5.800M20 2v5.500h-5.500" />)
export const SunIcon = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="5" fill="currentColor" />
    <path
      d="M12 1.500v2.500M12 20v2.500M1.500 12H4M20 12h2.500M4.600 4.600l1.700 1.700M17.700 17.700l1.700 1.700M4.600 19.400l1.700-1.700M17.700 6.300l1.700-1.700"
      stroke="currentColor"
      strokeWidth="2.600"
      strokeLinecap="round"
    />
  </svg>
)
export const ModeIcon = solid(
  <>
    <circle cx="7" cy="7" r="5" />
    <circle cx="17" cy="7" r="5" opacity=".55" />
    <circle cx="7" cy="17" r="5" opacity=".55" />
    <circle cx="17" cy="17" r="5" />
  </>
)
export const ClipboardIcon = solid(
  <path
    fillRule="evenodd"
    d="M9 2h6a1.500 1.500 0 0 1 1.500 1.500H18a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5.500a2 2 0 0 1 2-2h1.500A1.500 1.500 0 0 1 9 2zM8 10v2.500h8V10zm0 5v2.500h5V15z"
  />
)
