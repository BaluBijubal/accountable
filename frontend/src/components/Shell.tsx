import { Link, Outlet, useMatch } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Building2, Briefcase, LayoutDashboard, SquareKanban, Users, type LucideIcon } from 'lucide-react';
import { prefetchSection } from '../api/prefetch';
import { useMediaQuery } from '../lib/useMediaQuery';
import { BackendDown } from './BackendDown';
import { Mark } from './Mark';
import { Messages } from './Messages';
import { ThemeToggle } from './ThemeToggle';
import { Tooltip } from './Tooltip';
import s from './Shell.module.css';

export const SECTIONS: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/organizations', label: 'Organizations', icon: Building2 },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/deals', label: 'Deals', icon: Briefcase },
  { to: '/pipeline', label: 'Pipeline', icon: SquareKanban },
];

/** The Midnight rail, with the light and dark toggle at its foot, and the page beside it (SH1, SH3, SH7). */
export function Shell() {
  // Below 1360px the rail shrinks to its icons, and the names become tooltips.
  const narrow = useMediaQuery('(max-width: 1359px)');
  return (
    <>
      <div className={s.shell}>
        <aside className={s.rail}>
          <Link to="/" className={s.brand} aria-label="Accountable, go to the Dashboard">
            <Mark />
            <span className={s.label}>Accountable</span>
          </Link>
          <nav aria-label="Sections">
            <ul className={s.nav}>
              {SECTIONS.map(({ to, label, icon: Icon }) => (
                <li key={to}>
                  <NavItem to={to} label={label} icon={Icon} narrow={narrow} />
                </li>
              ))}
            </ul>
          </nav>
          <div className={s.foot}>
            <ThemeToggle narrow={narrow} />
          </div>
        </aside>
        <main className={s.main} id="main">
          <Outlet />
        </main>
      </div>
      {/* Outside the grid, so they never take a row of it. */}
      <Messages />
      <BackendDown />
    </>
  );
}

function NavItem({ to, label, icon: Icon, narrow }: { to: string; label: string; icon: LucideIcon; narrow: boolean }) {
  // A section stays current on its record pages, so Organizations is current on /organizations/12.
  const active = useMatch({ path: to, end: to === '/' }) !== null;
  const qc = useQueryClient();
  // The section's data starts loading as the link is pointed at, pressed or focused.
  const prefetch = () => void prefetchSection(qc, to);
  return (
    <Tooltip label={label} side="right" enabled={narrow}>
      <Link
        to={to}
        className={active ? `${s.link} ${s.on}` : s.link}
        aria-current={active ? 'page' : undefined}
        onPointerEnter={prefetch}
        onPointerDown={prefetch}
        onFocus={prefetch}
      >
        <Icon size={18} aria-hidden="true" />
        <span className={s.label}>{label}</span>
      </Link>
    </Tooltip>
  );
}
