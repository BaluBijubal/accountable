import { describe, expect, it } from 'vitest';
import { pageCount, pageNumbers, pagerLabel } from './pager';

describe('the pager label', () => {
  it('counts the rows on the page', () => {
    expect(pagerLabel(1, 2340)).toBe('1–25 of 2,340');
    expect(pagerLabel(2, 2340)).toBe('26–50 of 2,340');
    expect(pagerLabel(94, 2340)).toBe('2,326–2,340 of 2,340');
    expect(pagerLabel(1, 7)).toBe('1–7 of 7');
  });

  it('says when there are no results', () => {
    expect(pagerLabel(1, 0)).toBe('No results');
  });
});

describe('page numbers', () => {
  it('shows every page when there are seven or fewer', () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('puts gaps where pages are skipped', () => {
    expect(pageNumbers(1, 94)).toEqual([1, 2, 3, 4, 5, 'gap', 94]);
    expect(pageNumbers(50, 94)).toEqual([1, 'gap', 49, 50, 51, 'gap', 94]);
    expect(pageNumbers(94, 94)).toEqual([1, 'gap', 90, 91, 92, 93, 94]);
  });

  it('keeps the current page with a neighbour on each side', () => {
    expect(pageNumbers(5, 20)).toEqual([1, 'gap', 4, 5, 6, 'gap', 20]);
    expect(pageNumbers(4, 20)).toEqual([1, 2, 3, 4, 5, 'gap', 20]);
  });

  it('counts pages', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(25)).toBe(1);
    expect(pageCount(26)).toBe(2);
    expect(pageCount(2340)).toBe(94);
  });
});
