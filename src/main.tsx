import '@fontsource-variable/climate-crisis'
import '@fontsource-variable/familjen-grotesk'
import './main.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import type { Catalog } from './catalog/parse.ts'
import catalog from './catalog/catalog.json'
import { PhotoPage } from './views/PhotoPage.tsx'

// The build has already checked the Catalog, so visitors don't download the checker.
const published = catalog as unknown as Catalog

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PhotoPage catalog={published} />
  </StrictMode>,
)
