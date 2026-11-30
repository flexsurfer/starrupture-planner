import { useId } from 'react';

export function WarningTooltip({ message }: { message: string }) {
  const tooltipId = useId();
  return (
    <span className="group relative inline-flex shrink-0">
      <button type="button" aria-labelledby={tooltipId}
        className="inline-flex cursor-help rounded text-warning focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-warning">
        <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
          strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3 22 21H2L12 3Z" />
          <path d="M12 9v4m0 4h.01" />
        </svg>
      </button>
      <span id={tooltipId} role="tooltip"
        className="invisible absolute left-1/2 top-full z-30 w-52 -translate-x-1/2 pt-2 group-hover:visible group-focus-within:visible sm:w-64">
        <span className="block rounded-md border border-base-content/15 bg-base-300 px-3 py-2 text-left text-xs font-normal leading-relaxed text-base-content shadow-lg">
          {message}
        </span>
      </span>
    </span>
  );
}
