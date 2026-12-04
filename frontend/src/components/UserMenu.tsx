/**
 * Your initials, at the right of the top bar, open the menu (SH10): your name and email, the theme
 * (SH7) and Sign out (SI4). It's Radix's dropdown menu, so it works with the keyboard like
 * everything else (QA2), with the theme as a radio group.
 */
import { useId, useState } from 'react';
import { DropdownMenu } from 'radix-ui';
import { Check, LogOut, Monitor, Moon, Sun, User, type LucideIcon } from 'lucide-react';
import { useMe } from '../api/me';
import { useSession } from '../auth/SessionProvider';
import { initials } from '../lib/initials';
import { chooseTheme, currentTheme, type Theme } from '../lib/theme';
import { Tooltip } from './Tooltip';
import s from './UserMenu.module.css';

const THEMES: [Theme, string, LucideIcon][] = [
  ['light', 'Light', Sun],
  ['dark', 'Dark', Moon],
  ['system', 'System', Monitor],
];

export function UserMenu() {
  const { data: me, isError } = useMe();
  const { signOut } = useSession();
  const [theme, setTheme] = useState(currentTheme);
  const themeLabel = useId();
  // Until the backend says who you are, there are no initials to show. If it can't say, as when
  // its database is out of reach, the menu still opens from a person icon in their place, so Sign out
  // is always there (SI4). The initials show once it answers.
  if (!me && !isError) return null;
  const name = me?.name ?? 'Your account';

  const choose = (value: string) => {
    chooseTheme(value as Theme);
    setTheme(value as Theme);
  };

  return (
    <DropdownMenu.Root>
      <Tooltip label={name} side="bottom">
        <DropdownMenu.Trigger className={s.initials}>
          {/* The initials picture you, as an avatar would: an image named after you, which names the
              button. As the button's own label, your name would hide its visible text, "RV". */}
          <span role="img" aria-label={name}>
            {me ? initials(me.name, me.email) : <User size={18} aria-hidden="true" />}
          </span>
        </DropdownMenu.Trigger>
      </Tooltip>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={s.menu} align="end" sideOffset={8}>
          {me && (
            <div className={s.who}>
              <p className={s.name}>{me.name}</p>
              {/* With no display name, the name is the email: it shows once. */}
              {me.email !== me.name && <p className={s.email}>{me.email}</p>}
            </div>
          )}
          <DropdownMenu.Label className={s.label} id={themeLabel}>
            Theme
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={theme} onValueChange={choose} aria-labelledby={themeLabel}>
            {THEMES.map(([value, label, Icon]) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className={s.item}
                // The menu stays open, so the others can be tried.
                onSelect={(event) => event.preventDefault()}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{label}</span>
                <DropdownMenu.ItemIndicator className={s.tick}>
                  <Check size={16} aria-hidden="true" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className={s.divider} />
          <DropdownMenu.Item className={s.item} onSelect={() => void signOut()}>
            <LogOut size={16} aria-hidden="true" />
            <span>Sign out</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
