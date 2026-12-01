import { ChevronLeft, ChevronRight } from 'lucide-react';
import { pageCount, pageNumbers, pagerLabel } from '../lib/pager';
import s from './Table.module.css';

type Props = { page: number; total: number; pageSize: number; onPage: (page: number) => void };

/** "26–50 of 2,340", with Previous, Next and page numbers (TB4). */
export function Pager({ page, total, pageSize, onPage }: Props) {
  const pages = pageCount(total, pageSize);
  return (
    <nav className={s.pager} aria-label="Pages">
      <span className={s.pagerLabel}>{pagerLabel(page, total, pageSize)}</span>
      {pages > 1 && (
        <div className={s.pages}>
          <button type="button" className={s.pageStep} onClick={() => onPage(page - 1)} disabled={page <= 1}>
            <ChevronLeft size={16} aria-hidden="true" />
            Previous
          </button>
          {pageNumbers(page, pages).map((item, i) =>
            item === 'gap' ? (
              <span key={`gap-${i}`} className={s.pageGap} aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={s.pageNumber}
                aria-current={item === page ? 'page' : undefined}
                aria-label={`Page ${item}`}
                onClick={() => onPage(item)}
              >
                {item}
              </button>
            ),
          )}
          <button type="button" className={s.pageStep} onClick={() => onPage(page + 1)} disabled={page >= pages}>
            Next
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
