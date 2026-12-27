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
