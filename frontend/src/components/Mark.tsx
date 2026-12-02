/** The Accountable mark: a Sea Green tile with three Midnight bars narrowing like a funnel. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="var(--primary)" />
      <rect x="6" y="8" width="16" height="3" rx="1.5" fill="var(--on-bright)" />
      <rect x="8.5" y="12.5" width="11" height="3" rx="1.5" fill="var(--on-bright)" />
      <rect x="11" y="17" width="6" height="3" rx="1.5" fill="var(--on-bright)" />
    </svg>
  );
}
