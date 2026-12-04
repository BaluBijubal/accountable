/**
 * A person's initials, for the menu's button (SH10): the first letters of the first and last words
 * of their name, such as MC for Maya Chen, or one letter for a one-word name. A hyphen joins a
 * word, so Jean-Luc Picard is JP. A person with no display name goes by their email (PE1), which
 * gives its first letter.
 */
export function initials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0 || name === email) return firstLetter(email).toUpperCase();
  const last = words.length > 1 ? firstLetter(words[words.length - 1]) : '';
  return (firstLetter(words[0]) + last).toUpperCase();
}

/** The first character, whole even when it takes two code units, as some letters do. */
function firstLetter(word: string): string {
  return Array.from(word)[0] ?? '';
}
