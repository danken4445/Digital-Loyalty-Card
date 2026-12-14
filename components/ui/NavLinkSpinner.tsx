'use client';

import { useLinkStatus } from 'next/link';
import type { ReactNode } from 'react';

export interface NavLinkSpinnerProps {
  /** Additional Tailwind classes for sizing, spacing, or color of the spinner SVG. */
  className?: string;
  /** Optional idle content (e.g. a chevron or icon) replaced by the spinner while navigating. */
  fallback?: ReactNode;
  /** Accessible status label announced while navigation is pending. */
  label?: string;
}

/**
 * Shows a loading spinner while its parent Next.js `<Link>` has a navigation in flight.
 * Must be rendered as a descendant of `next/link`.
 */
export function NavLinkSpinner({
  className = 'h-3.5 w-3.5',
  fallback = null,
  label = 'Loading page',
}: NavLinkSpinnerProps) {
  const { pending } = useLinkStatus();

  if (!pending) {
    return <>{fallback}</>;
  }

  return (
    <span role="status" aria-label={label} className="inline-flex shrink-0 items-center">
      <svg
        className={`animate-spin ${className}`}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <circle
          className="opacity-25"
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="4"
        />
        <path
          className="opacity-75"
          fill="currentColor"
          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
        />
      </svg>
    </span>
  );
}
