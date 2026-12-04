import s from './Dot.module.css';

/**
 * The dot between two parts of a line, such as a name and a date: "Maya Chen · Dec 1, 2026" (PE3).
 * Put a space either side of it, so the text reads right. Instrument Sans' space is too narrow to
 * read beside the dot, so the dot carries a little room of its own too.
 */
export function Dot() {
  return <span className={s.dot}>·</span>;
}
