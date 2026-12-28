import type { ToolId } from '../../shared/types'

const SHAPES: Record<ToolId, string> = {
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  volume: 'M4 9v6h4l5 4V5L8 9zM17 9a4 4 0 0 1 0 6',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4M9 2h6',
  awake: 'M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 5h-2M8 2v3M13 2v3',
  system: 'M5 20v-7M12 20V4M19 20v-10',
  repos:
    'M6 8v8M6 8a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6 21a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM18 9c0 5-6 4-11 7',
  clips: 'M8 5H5v16h14V5h-3M8 3h8v5H8z',
  light:
    'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M19 5l-1 1M6 18l-1 1',
  ports: 'M12 21V4M9 7l3-4 3 4M12 17l-5-3v-3M12 14l5-3V8',
  edge: 'M3 4h18v16H3zM17 8v8',
  codes: 'M4 7h9M4 12h5M4 17h9M17 5v14M15 5h4M15 19h4',
  mixer: 'M5 3v18M12 3v18M19 3v18M3 15h4M10 8h4M17 13h4',
  spaces: 'M3 4h9v16H3zM12 4h9v8h-9zM12 12h9v8h-9z',
  top: 'M9 3h6l-1 7 4 4H6l4-4zM12 14v7',
  focus: 'M8 8h8v8H8zM3 7V3h4M17 3h4v4M21 17v4h-4M7 21H3v-4',
  socket: 'M8 3v5M16 3v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v3',
  colour: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  shot: 'M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  read: 'M5 8V5h14v3M12 5v14M9 19h6',
  shelf: 'M3 6h6l2 3h10v11H3z',
  event: 'M4 6h16v15H4zM4 11h16M8 3v4M16 3v4',
  alerts: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4',
  away: 'M2 12c4-8 16-8 20 0-4 8-16 8-20 0zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  bluetooth: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h4v7H4zM16 14h4v7h-4z',
  battery: 'M3 7h15v10H3zM21 11v2M6 10v4',
  off: 'M12 3v8M7 6a8 8 0 1 0 10 0',
  lid: 'M5 4h14v11H5zM2 19h20',
  clean: 'M5 7h14l-1 14H6zM3 7h18M9 4h6',
  mode: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6',
  island: 'M7 8h10a4 4 0 0 1 0 8H7a4 4 0 0 1 0-8z'
}

export function ToolIcon({ tool }: { tool: ToolId }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={SHAPES[tool]} />
    </svg>
  )
}
