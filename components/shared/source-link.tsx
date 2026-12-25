// CyntrolX Docs: link to the corresponding source of this deployment.
// AGPL-3.0 section 13 requires offering the source to everyone who uses the
// service over a network. The URL comes from NEXT_PUBLIC_SOURCE_URL.
import { cn } from "@/lib/utils";

import { sourceUrl } from "@/cx/brand";

export function SourceLink({
  className,
  label = "Source",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <a
      href={sourceUrl()}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline",
        className,
      )}
      title="Source code of this service (AGPL-3.0)"
    >
      {label}
      <span className="sr-only"> code (AGPL-3.0)</span>
    </a>
  );
}

export default SourceLink;
