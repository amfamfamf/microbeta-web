// The real SenseiClimb in the preview card. render.mjs forces prefers-reduced-motion, so it draws its one still frame.
import { createRoot } from 'react-dom/client'
import { SenseiClimb } from '../../src/components/sensei/SenseiClimb'
import '../../src/styles/tokens.css'

createRoot(document.getElementById('art')!).render(<SenseiClimb />)
// render.mjs waits for this flag (fonts loaded, frame drawn).
document.fonts.ready.then(() => requestAnimationFrame(() => document.body.setAttribute('data-ready', '1')))
