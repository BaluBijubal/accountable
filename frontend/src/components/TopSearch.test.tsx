import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { SearchResults } from '../api/types';
import { fakeApi, type FakeRequest } from '../test/fakeApi';
import { renderWithApp } from '../test/render';
import { PLACEHOLDER, TopSearch } from './TopSearch';

const FOUND: SearchResults = {
  organizations: [
    { id: 4, name: 'Acme Logistics', industry: 'Logistics' },
    { id: 9, name: 'Northern Acme', industry: null },
  ],
  contacts: [
    { id: 12, name: 'Ada Acme', organization_name: 'Acme Logistics' },
    { id: 13, name: 'Acme Solo', organization_name: null },
  ],
  deals: [
    { id: 30, name: 'Acme renewal', organization_name: 'Acme Logistics', stage: 'proposal' },
    { id: 31, name: 'Acme pilot', organization_name: null, stage: 'won' },
  ],
};
const NOTHING: SearchResults = { organizations: [], contacts: [], deals: [] };

const box = () => screen.getByRole('combobox', { name: 'Search' });
const results = () => screen.findByRole('listbox', { name: 'Search results' });
const searches = (requests: FakeRequest[]) =>
  requests.filter((r) => r.path.startsWith('/api/search')).map((r) => r.path);

/** Each result in a group, as its name and its detail. */
function group(name: string) {
  return within(screen.getByRole('group', { name }))
    .getAllByRole('option')
    .map((option) => Array.from(option.children, (part) => part.textContent));
}

function renderSearch(routes: Parameters<typeof fakeApi>[0] = {}) {
  const requests = fakeApi({ 'GET /api/search': FOUND, ...routes });
  const user = userEvent.setup({ delay: null });
  return { requests, user, ...renderWithApp(<TopSearch />) };
}

describe('the top bar search (SH9)', () => {
  it('says what it searches, and starts with its results closed', () => {
    renderSearch();
    expect(box()).toHaveAttribute('placeholder', 'Search organizations, contacts and deals');
    expect(PLACEHOLDER).toBe('Search organizations, contacts and deals');
    expect(box()).toHaveAttribute('aria-expanded', 'false');
    expect(box()).not.toHaveAttribute('aria-controls');
  });

  it('asks once the typing stops, for the trimmed text', async () => {
    const { user, requests } = renderSearch();
    await user.type(box(), '  acme ');
    expect(searches(requests)).toEqual([]);
    await results();
    expect(searches(requests)).toEqual(['/api/search?q=acme']);
    expect(box()).toHaveAttribute('aria-expanded', 'true');
    const popup = document.getElementById(box().getAttribute('aria-controls')!);
    expect(popup).toContainElement(await results());
    expect(popup).not.toHaveAttribute('role');
  });

  it('shows Organizations, Contacts and Deals, each result with its detail', async () => {
    const { user } = renderSearch();
    await user.type(box(), 'acme');
    await results();
    expect(group('Organizations')).toEqual([['Acme Logistics', 'Logistics'], ['Northern Acme']]);
    expect(group('Contacts')).toEqual([['Ada Acme', 'Acme Logistics'], ['Acme Solo']]);
    expect(group('Deals')).toEqual([
      ['Acme renewal', 'Acme Logistics · Proposal'],
      ['Acme pilot', 'Won'],
    ]);
  });

  it('leaves out a group with no results', async () => {
    const { user } = renderSearch({ 'GET /api/search': { ...NOTHING, contacts: FOUND.contacts } });
    await user.type(box(), 'acme');
    await results();
    expect(screen.getAllByRole('group')).toHaveLength(1);
    expect(screen.getByRole('group', { name: 'Contacts' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Organizations' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Deals' })).not.toBeInTheDocument();
  });

  it('opens a result when it is clicked, and clears the box', async () => {
    const { user, router } = renderSearch();
    await user.type(box(), 'acme');
    await user.click(within(await results()).getByRole('option', { name: /Ada Acme/ }));
    expect(router.state.location.pathname).toBe('/contacts/12');
    expect(box()).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('moves through the results with the arrow keys, and Enter opens the one picked', async () => {
    const { user, router } = renderSearch();
    await user.type(box(), 'acme');
    const list = await results();
    const picked = () => within(list).getByRole('option', { selected: true });
    expect(picked()).toHaveTextContent('Acme Logistics');
    await user.keyboard('{ArrowDown}');
    expect(picked()).toHaveTextContent('Northern Acme');
    expect(box()).toHaveAttribute('aria-activedescendant', picked().id);
    expect(box()).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(router.state.location.pathname).toBe('/organizations/9');
    expect(box()).toHaveValue('');
  });

  it('picks the first result again each time the results open', async () => {
    const { user } = renderSearch();
    await user.type(box(), 'acme');
    await results();
    await user.keyboard('{ArrowDown}');
    await user.keyboard('{Escape}');
    await user.type(box(), ' ');
    const picked = within(await results()).getByRole('option', { selected: true });
    expect(picked).toHaveTextContent('Acme Logistics');
    expect(box()).toHaveAttribute('aria-activedescendant', picked.id);
  });

  it('closes the results with Escape, keeping the text, and opens them again on typing', async () => {
    const { user } = renderSearch();
    await user.type(box(), 'acme');
    await results();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(box()).toHaveValue('acme');
    expect(box()).toHaveAttribute('aria-expanded', 'false');
    await user.type(box(), ' ');
    expect(await results()).toBeInTheDocument();
  });

  it('says No matches for "acme" when nothing matches', async () => {
    const { user } = renderSearch({ 'GET /api/search': NOTHING });
    await user.type(box(), 'acme');
    expect(await screen.findByText('No matches for "acme"')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('names no active result once the next text matches nothing', async () => {
    const { user } = renderSearch({ 'GET /api/search?q=acme': FOUND, 'GET /api/search?q=acmez': NOTHING });
    await user.type(box(), 'acme');
    await results();
    expect(box()).toHaveAttribute('aria-activedescendant');
    await user.type(box(), 'z');
    await screen.findByText('No matches for "acmez"');
    expect(box()).not.toHaveAttribute('aria-activedescendant');
  });

  it('asks nothing and shows nothing for text that is only spaces', async () => {
    const { user, requests } = renderSearch();
    await user.type(box(), '   ');
    await act(() => new Promise((resolve) => setTimeout(resolve, 250)));
    expect(searches(requests)).toEqual([]);
    expect(box()).toHaveAttribute('aria-expanded', 'false');
  });

  it('shows only the answer for the latest text, even when an older one comes last', async () => {
    let answerFirst!: () => void;
    const held = new Promise<void>((resolve) => (answerFirst = resolve));
    const { user, requests } = renderSearch({
      'GET /api/search?q=ac': async () => {
        await held;
        return { ...NOTHING, organizations: [{ id: 1, name: 'Acorn Dental', industry: null }] };
      },
      'GET /api/search?q=acme': FOUND,
    });
    await user.type(box(), 'ac');
    await waitFor(() => expect(searches(requests)).toEqual(['/api/search?q=ac']));
    await user.type(box(), 'me');
    await screen.findByRole('option', { name: /^Acme Logistics/ });
    answerFirst();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(screen.queryByRole('option', { name: /^Acorn Dental/ })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: /^Acme Logistics/ })).toBeInTheDocument();
  });
});
