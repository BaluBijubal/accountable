import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithApp } from '../test/render';
import { ThemeToggle } from './ThemeToggle';

const html = document.documentElement;
const icon = (button: HTMLElement) => button.querySelector('svg')?.getAttribute('class');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ThemeToggle (SH7)', () => {
  it('offers dark mode, with a moon, while the page is light', () => {
    renderWithApp(<ThemeToggle narrow={false} />);
    const toggle = screen.getByRole('button', { name: 'Dark mode' });
    expect(toggle).toHaveTextContent('Dark mode');
    expect(icon(toggle)).toMatch(/lucide-moon/);
  });

  it('offers light mode, with a sun, when the page is already dark', () => {
    html.dataset.theme = 'dark';
    renderWithApp(<ThemeToggle narrow={false} />);
    expect(icon(screen.getByRole('button', { name: 'Light mode' }))).toMatch(/lucide-sun/);
  });

  it('switches to dark mode when pressed, remembers it, and then offers light mode', async () => {
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle narrow={false} />);
    await user.click(screen.getByRole('button', { name: 'Dark mode' }));
    expect(html).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('accountable-theme')).toBe('dark');
    expect(icon(screen.getByRole('button', { name: 'Light mode' }))).toMatch(/lucide-sun/);

    await user.click(screen.getByRole('button', { name: 'Light mode' }));
    expect(html).not.toHaveAttribute('data-theme');
    expect(localStorage.getItem('accountable-theme')).toBe('light');
    expect(screen.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });

  it('works from the keyboard with Enter and Space (QA2)', async () => {
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle narrow={false} />);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Dark mode' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(html).toHaveAttribute('data-theme', 'dark');
    await user.keyboard(' ');
    expect(html).not.toHaveAttribute('data-theme');
  });

  it('names itself beside its icon on a wide screen, with no tooltip', async () => {
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle narrow={false} />);
    await user.tab();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('shows its name as a tooltip when the rail is narrow', async () => {
    const user = userEvent.setup();
    renderWithApp(<ThemeToggle narrow />);
    await user.tab();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Dark mode');
  });
});
