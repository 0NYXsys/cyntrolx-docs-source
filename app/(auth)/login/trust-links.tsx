// CyntrolX Docs: the trust row of the sign-in screens (status, trust center,
// privacy, terms) and the Source link that AGPL-3.0 section 13 requires.
import { cn } from "@/lib/utils";

import { SourceLink } from "@/components/shared/source-link";

export const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5b2fc4] focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:focus-visible:ring-[#b59cf0]";

const TRUST_LINKS = [
  { label: "Status", href: "https://status.cyntrolx.com" },
  { label: "Trust center", href: "https://trust.cyntrolx.com" },
  { label: "Privacy", href: "https://cyntrolx.com/privacy" },
  { label: "Terms", href: "https://cyntrolx.com/terms" },
];

export function TrustLinks({ className }: { className?: string }) {
  return (
    <ul
      className={cn(
        "flex flex-wrap items-center gap-x-[18px] gap-y-1.5 text-xs",
        className,
      )}
    >
      {TRUST_LINKS.map((link) => (
        <li key={link.href}>
          <a
            href={link.href}
            className={`rounded-sm text-[#696575] hover:text-foreground hover:underline dark:text-[#9a91ad] ${FOCUS_RING}`}
          >
            {link.label}
          </a>
        </li>
      ))}
      <li>
        <SourceLink
          className={`rounded-sm text-[#696575] dark:text-[#9a91ad] ${FOCUS_RING}`}
        />
      </li>
    </ul>
  );
}
