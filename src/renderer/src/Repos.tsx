import type { State } from '../../shared/types'
import { unsaved } from '../../shared/unsaved'
import { Pin } from './blocks'
import { act } from './hooks'
import { SearchIcon, UnsavedIcon } from './icons'
import { WAY_FACES } from './ways'

const TURN = 30
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }

export default function Repos({ state }: { state: State }): React.JSX.Element {
  const { list, at, ways, work } = state.repos
  const repo = list[at]
  const status = repo && work[repo.path]
  const facts = [status?.branch, unsaved(status)].filter(Boolean).join(' · ')
  const count = list.filter(({ path }) => unsaved(work[path])).length
  const turn = (by: number): void => act({ do: 'repo', at: at + by })
  return (
    <section data-drag className={`m repos ${repo ? 'on' : ''}`} aria-label="Repos">
      <h2>Repos</h2>
      <div className="screen">
        <div style={{ translate: `0 ${at * -100}%` }}>
          {list.map(({ path, name, group }) => (
            <span key={path} title={path}>
              <b>{name}</b>
              <small>{group}</small>
            </span>
          ))}
        </div>
      </div>
      <div
        className="knob"
        role="slider"
        tabIndex={0}
        aria-label="Choose a repo"
        title="Next repo"
        aria-valuemin={1}
        aria-valuemax={list.length}
        aria-valuenow={at + 1}
        aria-valuetext={repo?.name}
        style={{ rotate: `${at * TURN - 60}deg` }}
        onClick={() => turn(1)}
        onWheel={(event) => turn(Math.sign(event.deltaY))}
        onKeyDown={(event) => {
          const by = STEPS[event.key]
          if (!by) return
          event.preventDefault()
          turn(by)
        }}
      />
      <p>{facts}</p>
      <div className="ways">
        {ways.map((way) => (
          <button
            key={way}
            type="button"
            aria-label={WAY_FACES[way].label}
            title={WAY_FACES[way].label}
            disabled={!repo}
            onClick={() => act({ do: 'open-repo', path: repo.path, way })}
          >
            {WAY_FACES[way].icon}
          </button>
        ))}
      </div>
      <div className="ways top-ways">
        <button
          type="button"
          aria-label="Unsaved work"
          title="Unsaved work"
          disabled={!count}
          onClick={() => act({ do: 'pick', what: 'work' })}
        >
          {UnsavedIcon}
          {count > 0 && <sup>{count}</sup>}
        </button>
        <button
          type="button"
          aria-label="Search repos"
          title={state.keys.repos ? 'Search repos (Ctrl+Alt+R)' : 'Search repos'}
          disabled={!repo}
          onClick={() => act({ do: 'pick', what: 'repos' })}
        >
          {SearchIcon}
        </button>
      </div>
      <Pin tool="repos" state={state} />
    </section>
  )
}
