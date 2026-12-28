import { useEffect, useState } from 'react'
import type { Clip, State } from '../../shared/types'
import { Pin } from './blocks'
import { act } from './hooks'
import { BinIcon, FileIcon, SearchIcon, SwitchIcon } from './icons'

const SHOWN = 4

export function ClipFace({ clip }: { clip: Clip }): React.JSX.Element {
  const [image, setImage] = useState<string | null>(null)
  useEffect(() => {
    if (clip.kind === 'text') return
    let gone = false
    void window.api.picture(`clip:${clip.id}`).then((found) => !gone && setImage(found))
    return () => {
      gone = true
    }
  }, [clip.id, clip.kind])
  return (
    <>
      {image ? <img src={image} alt="" /> : clip.kind === 'files' && FileIcon}
      <span>{clip.text}</span>
    </>
  )
}

export default function Clipboard({ state }: { state: State }): React.JSX.Element {
  const { on, list } = state.clips
  return (
    <section data-drag className={`m clipboard ${on ? 'on' : ''}`} aria-label="Clipboard">
      <h2>Clipboard</h2>
      <div className="paper">
        {list.slice(0, SHOWN).map((clip) => (
          <button
            key={clip.id}
            type="button"
            title="Copy again"
            onClick={() => act({ do: 'copy', id: clip.id })}
          >
            <ClipFace clip={clip} />
          </button>
        ))}
      </div>
      <div className="ways">
        <button
          type="button"
          aria-label="Search the clipboard"
          title={state.keys.clips ? 'Search the clipboard (Ctrl+Alt+V)' : 'Search the clipboard'}
          disabled={!list.length}
          onClick={() => act({ do: 'pick', what: 'clips' })}
        >
          {SearchIcon}
        </button>
        <button
          type="button"
          aria-label="Forget everything"
          title="Forget everything"
          disabled={!list.length}
          onClick={() => act({ do: 'forget' })}
        >
          {BinIcon}
        </button>
        <button
          type="button"
          aria-label="Remember what I copy"
          title={on ? 'Stop remembering' : 'Remember what I copy'}
          aria-pressed={on}
          onClick={() => act({ do: 'clips' })}
        >
          {SwitchIcon}
        </button>
      </div>
      <Pin tool="clips" state={state} />
    </section>
  )
}
