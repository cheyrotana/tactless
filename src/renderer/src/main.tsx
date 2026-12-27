import '@fontsource-variable/gabarito'
import '@fontsource/noto-sans-khmer/700.css'
import './main.css'
import { createRoot } from 'react-dom/client'
import type { State, View } from '../../shared/types'
import App from './App'

const view = (new URLSearchParams(location.search).get('view') ?? 'panel') as View
document.documentElement.dataset.view = view

void window.api
  .state()
  .then((state: State) =>
    createRoot(document.getElementById('root')!).render(<App view={view} first={state} />)
  )
