import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import NewVersion from './NewVersion.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NewVersion />
    <App />
  </StrictMode>,
)
