import { cn } from "@/lib/utils";
import {
  classifyDataroomBanner,
  type DataroomBannerKind,
} from "@/cx/branding";

type Props = {
  src: string | null | undefined;
  alt?: string;
  className?: string;
  /** Aspect ratio: "cover" fills the wrapping box; "intrinsic" lets media set its own height. */
  fit?: "cover" | "intrinsic";
  /** Optional onLoad-style ready signal — consumers can rely on initial paint instead. */
  onKindResolved?: (kind: DataroomBannerKind) => void;
};

/**
 * Renders a dataroom banner image / video / YouTube embed based on the saved URL.
 * Returns null when the banner is hidden ("no-banner") or empty.
 */
export function DataroomBannerMedia({
  src,
  alt = "Banner",
  className,
  fit = "cover",
}: Props) {
  const classified = classifyDataroomBanner(src);

  if (classified.kind === "none" || !classified.src) return null;

  const fitClass =
    fit === "cover" ? "h-full w-full object-cover" : "w-full";

  if (classified.kind === "video") {
    return (
      <video
        className={cn(fitClass, className)}
        src={classified.src}
        muted
        loop
        playsInline
        autoPlay
        controls={false}
      />
    );
  }

  return (
    <img
      className={cn(fitClass, className)}
      src={classified.src}
      alt={alt}
    />
  );
}
