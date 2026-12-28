import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './theme/themeRuntime.css'
import App from './App.jsx'
import { initializeSiteTheme } from './theme/siteThemeStartup.js'
import { disableWritingAssistance } from './utils/writingAssistance.js'

disableWritingAssistance(document)

initializeSiteTheme().then((initialTheme) => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App initialTheme={initialTheme} />
    </StrictMode>,
  )
})
