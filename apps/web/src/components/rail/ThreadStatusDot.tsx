import { resolveProjectFolderDot } from "@t3tools/client-runtime/state/thread-list";
import { msg, useMessages } from "gt-react";

import { cn } from "~/lib/utils";
import type { RailThread } from "./useProjectThreads";

const DOT_CLASS_NAME = {
  attention: "bg-warning",
  failed: "bg-error",
  unread: "bg-success",
  working: "bg-info",
} as const;

const DOT_LABEL = {
  attention: msg("Needs you"),
  failed: msg("Failed"),
  unread: msg("Done"),
  working: msg("Working"),
} as const;

/** One dot for all the given threads, the most urgent status first. */
export function ThreadStatusDot({
  threads,
  className,
}: {
  readonly threads: readonly RailThread[];
  readonly className?: string;
}) {
  const m = useMessages();
  const dot = resolveProjectFolderDot(threads.map((entry) => entry.thread));
  if (dot === null) return null;
  return (
    <span className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASS_NAME[dot], className)}>
      <span className="sr-only">{m(DOT_LABEL[dot])}</span>
    </span>
  );
}
