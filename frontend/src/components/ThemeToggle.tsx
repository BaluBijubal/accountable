import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { currentTheme, switchTheme } from '../lib/theme';
import { Tooltip } from './Tooltip';
import s from './Shell.module.css';

/**
 * The light and dark toggle at the foot of the rail (SH7), styled like a section. It names the
 * mode it switches to: a moon and "Dark mode" in light mode, a sun and "Light mode" in dark mode.
 * When the rail is narrow, the name shows as a tooltip, like the sections'.
 */
export function ThemeToggle({ narrow }: { narrow: boolean }) {
  const [theme, setTheme] = useState(currentTheme);
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'dark' ? 'Dark mode' : 'Light mode';
  const Icon = next === 'dark' ? Moon : Sun;
  const toggle = () => {
    switchTheme(next);
    setTheme(next);
  };
  return (
    <Tooltip label={label} side="right" enabled={narrow}>
      <button type="button" className={`${s.link} ${s.toggle}`} onClick={toggle}>
        <Icon size={18} aria-hidden="true" />
        <span className={s.label}>{label}</span>
      </button>
    </Tooltip>
  );
}
