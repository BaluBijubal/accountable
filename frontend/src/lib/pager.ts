/** The pager's "26–50 of 2,340" and its page numbers (TB4). */
import { count } from './format';

export const PAGE_SIZE = 25;

export function pageCount(total: number, pageSize = PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** "26–50 of 2,340", or "No results". */
export function pagerLabel(page: number, total: number, pageSize = PAGE_SIZE): string {
  if (total === 0) return 'No results';
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  return `${count(first)}–${count(last)} of ${count(total)}`;
}

export type PageItem = number | 'gap';

/**
 * The page numbers to show: the first, the last, and the current one with a neighbour on each
 * side, with a gap where pages are skipped. Seven or fewer pages show every number.
 */
export function pageNumbers(page: number, pages: number): PageItem[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const shown = new Set([1, pages, page - 1, page, page + 1]);
  // Near either end, show enough numbers that the row keeps the same length.
  if (page <= 4) [2, 3, 4, 5].forEach((n) => shown.add(n));
  if (page >= pages - 3) [pages - 4, pages - 3, pages - 2, pages - 1].forEach((n) => shown.add(n));
  const numbers = [...shown].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: PageItem[] = [];
  numbers.forEach((n, i) => {
    if (i > 0 && n - numbers[i - 1] > 1) out.push(n - numbers[i - 1] === 2 ? n - 1 : 'gap');
    out.push(n);
  });
  return out;
}
