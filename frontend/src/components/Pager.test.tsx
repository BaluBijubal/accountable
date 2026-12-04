import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Pager } from './Pager';

function renderPager(page: number, total: number) {
  const onPage = vi.fn();
  render(<Pager page={page} total={total} pageSize={25} onPage={onPage} />);
  return { onPage, pager: screen.getByRole('navigation', { name: 'Pages' }) };
}

const pageButtons = (pager: HTMLElement) =>
  within(pager)
    .getAllByRole('button', { name: /^Page / })
    .map((button) => button.textContent);

describe('Pager (TB4)', () => {
  it('shows which rows are on screen out of how many', () => {
    const { pager } = renderPager(2, 2340);
    expect(pager).toHaveTextContent('26–50 of 2,340');
  });

  it('marks the current page, and shows the first, the last and the neighbours with gaps between', () => {
    const { pager } = renderPager(10, 2340);
    expect(pageButtons(pager)).toEqual(['1', '9', '10', '11', '94']);
    expect(within(pager).getAllByText('…')).toHaveLength(2);
    expect(within(pager).getByRole('button', { name: 'Page 10' })).toHaveAttribute('aria-current', 'page');
    expect(within(pager).getByRole('button', { name: 'Page 9' })).not.toHaveAttribute('aria-current');
  });

  it('goes to the page whose number is pressed, and to the previous and next pages', async () => {
    const user = userEvent.setup({ delay: null });
    const { onPage, pager } = renderPager(10, 2340);
    await user.click(within(pager).getByRole('button', { name: 'Page 94' }));
    await user.click(within(pager).getByRole('button', { name: 'Previous' }));
    await user.click(within(pager).getByRole('button', { name: 'Next' }));
    expect(onPage.mock.calls).toEqual([[94], [9], [11]]);
  });

  it('turns Previous off on the first page', () => {
    const { pager } = renderPager(1, 60);
    expect(pager).toHaveTextContent('1–25 of 60');
    expect(within(pager).getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(within(pager).getByRole('button', { name: 'Next' })).toBeEnabled();
    expect(pageButtons(pager)).toEqual(['1', '2', '3']);
  });

  it('turns Next off on the last page', () => {
    const { pager } = renderPager(3, 60);
    expect(pager).toHaveTextContent('51–60 of 60');
    expect(within(pager).getByRole('button', { name: 'Next' })).toBeDisabled();
    expect(within(pager).getByRole('button', { name: 'Previous' })).toBeEnabled();
  });

  it('shows only the count when everything fits on one page', () => {
    const { pager } = renderPager(1, 7);
    expect(pager).toHaveTextContent('1–7 of 7');
    expect(within(pager).queryByRole('button')).not.toBeInTheDocument();
  });

  it('says No results when there are none', () => {
    const { pager } = renderPager(1, 0);
    expect(pager).toHaveTextContent('No results');
    expect(within(pager).queryByRole('button')).not.toBeInTheDocument();
  });
});
