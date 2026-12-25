// CyntrolX Docs: product mark (three descending bars) and wordmark.
import { cn } from "@/lib/utils";

export function ProductMark({
  className,
  size = 22,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      fill="currentColor"
      className={className}
    >
      <rect x="1" y="2.5" width="14" height="2.6" rx=".6" />
      <rect x="1" y="6.7" width="9.5" height="2.6" rx=".6" opacity=".65" />
      <rect x="1" y="10.9" width="5" height="2.6" rx=".6" opacity=".35" />
    </svg>
  );
}

/**
 * Wordmark: CYNTROL + X, then the product name. The X takes the brand violet
 * unless a single colour is forced (dark surfaces and custom nav colours).
 */
export function ProductWordmark({
  color,
  className,
  showProduct = true,
  markSize = 22,
}: {
  color?: string;
  className?: string;
  showProduct?: boolean;
  markSize?: number;
}) {
  const mono = Boolean(color);
  return (
    <span
      className={cn(
        "inline-flex select-none items-center gap-2.5 text-foreground",
        className,
      )}
      style={color ? { color } : undefined}
      aria-label="CyntrolX Docs"
    >
      <ProductMark
        size={markSize}
        className={mono ? undefined : "text-primary dark:text-white"}
      />
      <span className="text-[15px] font-semibold uppercase tracking-[0.04em]">
        CYNTROL
        <span className={mono ? undefined : "text-primary dark:text-white"}>
          X
        </span>
      </span>
      {showProduct ? (
        <span className="text-[15px] font-medium tracking-[-0.01em] opacity-70">
          Docs
        </span>
      ) : null}
    </span>
  );
}

export default ProductWordmark;
