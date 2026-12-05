import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import stylesheetUrl from './index.css?url'

// Keep the initial glass loader visible while the application and its styles load in parallel.
const stylesheetReady = new Promise((resolve) => {
  const stylesheet = document.createElement('link')
  stylesheet.rel = 'stylesheet'
  stylesheet.href = stylesheetUrl
  stylesheet.addEventListener('load', resolve, { once: true })
  stylesheet.addEventListener('error', resolve, { once: true })
  document.head.append(stylesheet)
})

Promise.all([import('./App.jsx'), stylesheetReady]).then(([{ default: App }]) => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
