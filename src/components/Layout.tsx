import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  BarChart3,
  Boxes,
  CalendarDays,
  ChevronLeft,
  ClipboardList,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  PanelsTopLeft,
  PackageOpen,
  Settings,
  ShieldCheck,
  Users,
  Warehouse,
  ShoppingBasket,
  ContactRound,
  MapPinned,
  ShieldPlus,
  Database,
  Siren,
  CalendarRange,
  Handshake,
  Network,
  ClipboardCheck,
  MessageSquareWarning,
  ChartNoAxesCombined,
  CalendarClock,
  X,
} from 'lucide-react'
import { usePantry } from '../data/PantryContext'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/warehouse', label: 'Warehouse & safety', icon: Warehouse },
  { to: '/donors', label: 'Donors & donations', icon: HeartHandshake },
  { to: '/supply', label: 'Supply workspace', icon: ShoppingBasket },
  { to: '/households', label: 'Households', icon: Users },
  { to: '/client-services', label: 'Client services', icon: ContactRound },
  { to: '/field-operations', label: 'Mobile & partners', icon: MapPinned },
  { to: '/distributions', label: 'Distributions', icon: PackageOpen },
  { to: '/appointments', label: 'Appointments', icon: CalendarDays },
  { to: '/volunteers', label: 'Volunteers', icon: ClipboardList },
  { to: '/shift-scheduling', label: 'Shift scheduling', icon: CalendarClock },
  { to: '/workforce-compliance', label: 'Workforce & compliance', icon: ShieldPlus },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/operations', label: 'Operations center', icon: PanelsTopLeft },
  { to: '/data-governance', label: 'Data & governance', icon: Database },
  { to: '/continuity', label: 'Nutrition & continuity', icon: Siren },
  { to: '/service-planning', label: 'Service planning', icon: CalendarRange },
  { to: '/procurement-stewardship', label: 'Procurement & stewardship', icon: Handshake },
  { to: '/network-impact', label: 'Network & impact', icon: Network },
  { to: '/assurance', label: 'Operational assurance', icon: ClipboardCheck },
  { to: '/case-resolution', label: 'Cases & complaints', icon: MessageSquareWarning },
  { to: '/access-analytics', label: 'Access & analytics', icon: ChartNoAxesCombined },
  { to: '/settings', label: 'Settings & audit', icon: Settings },
]

export function Layout() {
  const { state } = usePantry()
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <header className="mobile-header">
        <button className="icon-button" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu /></button>
        <Brand compact />
      </header>
      {open && <button className="nav-scrim" onClick={() => setOpen(false)} aria-label="Close navigation" />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-top">
          <Brand compact={collapsed} />
          <button className="icon-button mobile-close" onClick={() => setOpen(false)} aria-label="Close navigation"><X /></button>
        </div>
        <nav aria-label="Primary navigation">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}
              title={collapsed ? label : undefined}
            >
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="safety-note">
            <ShieldCheck />
            <div><strong>Local demo</strong><span>Data stays in this browser.</span></div>
          </div>
          <button className="collapse-button" onClick={() => setCollapsed((value) => !value)}>
            <ChevronLeft />
            <span>{collapsed ? 'Expand' : 'Collapse sidebar'}</span>
          </button>
        </div>
      </aside>
      <main id="main-content" tabIndex={-1}>
        <div className="topbar">
          <div><span className="status-dot" /> Operations online</div>
          <span>{state.settings.pantryName}</span>
        </div>
        <div className="page"><Outlet /></div>
      </main>
    </div>
  )
}
function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand">
      <span className="brand-mark"><HeartHandshake /></span>
      {!compact && <div><strong>PantryLink</strong><span>Community operations</span></div>}
    </div>
  )
}
