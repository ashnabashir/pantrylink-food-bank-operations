import { Link } from 'react-router-dom'
import { Home } from 'lucide-react'

export function NotFound() {
  return <div className="not-found"><span>404</span><h1>Page not found</h1><p>The pantry workspace does not have this page.</p><Link className="button button-primary" to="/"><Home /> Return to dashboard</Link></div>
}
