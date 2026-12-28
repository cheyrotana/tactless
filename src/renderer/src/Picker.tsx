import { useEffect, useRef, useState } from 'react'
import { DEEDS, deedName } from '../../shared/hands'
import { matches } from '../../shared/match'
import type { Action, Picking, State } from '../../shared/types'
import { unsaved } from '../../shared/unsaved'
import { ClipFace } from './Clipboard'
import { act } from './hooks'
import { SearchIcon } from './icons'
import { WAY_FACES } from './ways'

const MOST = 60
const LABELS: Record<Picking, string> = {
  repos: 'Search repos',
  work: 'Search unsaved work',
  clips: 'Search the clipboard',
  apps: 'Search apps',
  deeds: 'Search what it does'
}

type Row = { key: string; press: Action; face: React.ReactNode }

export default function Picker({ state }: { state: State }): React.JSX.Element {
  return <List key={state.picker.turn} state={state} />
}

function List({ state }: { state: State }): React.JSX.Element {
  const { repos, clips, picker } = state
  const forRepos = picker.what === 'repos' || picker.what === 'work'
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const [way, setWay] = useState(repos.way)
  const chosen = useRef<HTMLDivElement>(null)

  const findRepos = (): Row[] =>
    repos.list
      .filter(({ path }) => picker.what === 'repos' || unsaved(repos.work[path]))
      .filter(({ group, name }) => matches(query, `${group} ${name}`))
      .slice(0, MOST)
      .map(({ path, name, group }) => ({
        key: path,
        press: { do: 'open-repo', path, way: way! },
        face: (
          <>
            <span>{name}</span>
            <small>{group}</small>
            <i>{unsaved(repos.work[path])}</i>
          </>
        )
      }))
  const findClips = (): Row[] =>
    clips.list
      .filter(({ text }) => matches(query, text))
      .slice(0, MOST)
      .map((clip) => ({
        key: String(clip.id),
        press: { do: 'copy', id: clip.id },
        face: <ClipFace clip={clip} />
      }))
  const findApps = (): Row[] =>
    state.apps
      .filter(({ name, title }) => matches(query, `${name} ${title}`))
      .slice(0, MOST)
      .map(({ name, title }) => ({
        key: name,
        press: { do: 'awake-during', app: name },
        face: (
          <>
            <span>{name}</span>
            <small>{title}</small>
          </>
        )
      }))
  const findDeeds = (): Row[] =>
    [...Object.keys(DEEDS), ...state.programs]
      .filter((deed) => matches(query, deedName(deed)))
      .slice(0, MOST)
      .map((deed) => ({
        key: deed,
        press: { do: 'take-deed', deed },
        face: <span>{deedName(deed)}</span>
      }))
  const find = {
    repos: findRepos,
    work: findRepos,
    clips: findClips,
    apps: findApps,
    deeds: findDeeds
  }
  const rows = find[picker.what]()
  const index = Math.min(at, rows.length - 1)

  useEffect(() => {
    chosen.current?.scrollIntoView({ block: 'nearest' })
  }, [index])

  const key = (event: React.KeyboardEvent): void => {
    if (event.key === 'Escape') act({ do: 'close-picker' })
    else if (event.key === 'ArrowDown') setAt(Math.min(rows.length - 1, index + 1))
    else if (event.key === 'ArrowUp') setAt(Math.max(0, index - 1))
    else if (event.key === 'Enter') {
      if (rows[index]) act(rows[index].press)
    } else if (event.key === 'Tab' && forRepos) {
      const { ways } = repos
      const by = event.shiftKey ? ways.length - 1 : 1
      setWay(ways[(ways.indexOf(way!) + by) % ways.length])
    } else return
    event.preventDefault()
  }

  return (
    <div className={`picker for-${picker.what}`} onKeyDown={key}>
      <label>
        {SearchIcon}
        <input
          autoFocus
          value={query}
          aria-label={LABELS[picker.what]}
          role="combobox"
          aria-expanded
          aria-controls="found"
          aria-activedescendant={rows[index] ? `row-${index}` : undefined}
          spellCheck={false}
          onChange={(event) => {
            setQuery(event.target.value)
            setAt(0)
          }}
        />
        {forRepos &&
          repos.ways.map((each) => (
            <button
              key={each}
              type="button"
              tabIndex={-1}
              aria-label={WAY_FACES[each].label}
              title={`${WAY_FACES[each].label} (Tab)`}
              aria-pressed={each === way}
              onClick={() => setWay(each)}
            >
              {WAY_FACES[each].icon}
            </button>
          ))}
      </label>
      <div className="found" id="found" role="listbox">
        {rows.map(({ key, press, face }, i) => (
          <div
            key={key}
            id={`row-${i}`}
            ref={i === index ? chosen : undefined}
            role="option"
            aria-selected={i === index}
            onMouseMove={() => setAt(i)}
            onClick={() => act(press)}
          >
            {face}
          </div>
        ))}
      </div>
    </div>
  )
}
