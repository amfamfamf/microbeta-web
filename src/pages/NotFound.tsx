import { Link } from 'react-router-dom'
import { LazyFallButton } from '../components/sensei/lazy'

/** Unknown route: the sensei fall, "Page not found", and a way home. */
export function NotFound() {
  return (
    <div className="fill-center">
    <div className="card center-text empty-card">
      <LazyFallButton className="ss-page" />
      <h2>Page not found</h2>
      <p className="muted">This link doesn’t go anywhere.</p>
      <Link to="/" className="btn">
        Go home
      </Link>
    </div>
    </div>
  )
}
