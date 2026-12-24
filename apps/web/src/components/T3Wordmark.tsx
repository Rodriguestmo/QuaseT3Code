import type { SVGProps } from "react";

/** This unofficial build's own mark. The name stays so upstream changes keep merging. */
export function T3Wordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="11.5" cy="11.5" r="8" stroke="currentColor" strokeWidth="3" />
      <path d="M14 14l7 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
