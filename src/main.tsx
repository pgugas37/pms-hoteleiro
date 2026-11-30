// Fonte dentro do app (abre igual sem internet). Archivo variável: peso 100–900 e largura 62–125%.
import '@fontsource-variable/archivo/standard.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'
import './index.css'
import { exposeTestHelpers } from '@/offline/connectivity'
import { captureInstallPrompt } from '@/pwa/install'

captureInstallPrompt()
exposeTestHelpers()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
