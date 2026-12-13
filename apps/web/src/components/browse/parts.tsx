export function GridSkeleton({ label, withCount }: { label?: string; withCount?: boolean }) {
  return (
    <div className="mt-5" role="status" aria-label={label}>
      {withCount && <div className="mb-3 h-6 w-32 animate-pulse rounded-lg bg-line" />}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white">
            <div className="aspect-[4/3] animate-pulse bg-line" />
            <div className="flex flex-col gap-2 p-3.5">
              <div className="h-5 w-2/3 animate-pulse rounded bg-line" />
              <div className="h-4 w-full animate-pulse rounded bg-line" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-line" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MapIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.1 5.1 9.9 3 3 5.8v15.2l6.9-2.8 4.2 2.1L21 17.5V2.3z M9.9 3v15.2 M14.1 5.1v15.2" />
    </svg>
  );
}

export function ListIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}
