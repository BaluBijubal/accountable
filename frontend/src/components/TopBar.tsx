import { TopSearch } from './TopSearch';
import { UserMenu } from './UserMenu';
import s from './TopBar.module.css';

/**
 * The bar across the top of every screen once you're signed in, beside the rail (SH8): the search
 * on the left, and your initials, which open the menu, on the right.
 */
export function TopBar() {
  return (
    <header className={s.bar}>
      <TopSearch />
      <UserMenu />
    </header>
  );
}
