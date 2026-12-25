// CyntrolX Docs - viewer presentation defaults.
//
// Per-team custom branding (logos, banners, layouts, link previews) is an
// upstream enterprise module and is not part of this product. Viewers always
// see the CyntrolX Docs presentation. These helpers interpret the few brand
// columns that may already exist in a database migrated from upstream, so old
// rows render sensibly, and otherwise return the defaults.

export type BrandLogo =
  | { kind: "custom"; src: string }
  | { kind: "default" }
  | { kind: "none" };

type BrandLike =
  | {
      logo?: string | null;
      hideLogo?: boolean | null;
    }
  | null
  | undefined;

/** Which logo the viewer shows. Without a stored logo it is the product mark. */
export function resolveBrandLogo(brand: BrandLike): BrandLogo {
  if (brand?.hideLogo) return { kind: "none" };
  const src = brand?.logo?.trim();
  if (src && (src.startsWith("https://") || src.startsWith("/"))) {
    return { kind: "custom", src };
  }
  return { kind: "default" };
}

export const DATAROOM_CARD_LAYOUTS = ["LIST", "GRID", "COMPACT"] as const;
export type DataroomCardLayout = (typeof DATAROOM_CARD_LAYOUTS)[number];

export function asDataroomCardLayout(value: unknown): DataroomCardLayout {
  return DATAROOM_CARD_LAYOUTS.includes(value as DataroomCardLayout)
    ? (value as DataroomCardLayout)
    : "LIST";
}

export const DATAROOM_HEADER_STYLES = ["DEFAULT", "SPLIT", "NOTION"] as const;
export type DataroomViewerHeaderStyle = (typeof DATAROOM_HEADER_STYLES)[number];

export function asDataroomViewerHeaderStyle(
  value: unknown,
): DataroomViewerHeaderStyle {
  return DATAROOM_HEADER_STYLES.includes(value as DataroomViewerHeaderStyle)
    ? (value as DataroomViewerHeaderStyle)
    : "DEFAULT";
}

export type DataroomBannerKind = "image" | "video" | "none";

const VIDEO_EXT = /\.(mp4|webm|mov|m4v)(\?|#|$)/i;

/**
 * Classify a stored banner value. Third-party embeds are not rendered: a
 * banner is either an image or a video file served from the install's own
 * storage, or nothing.
 */
export function classifyDataroomBanner(src: string | null | undefined): {
  kind: DataroomBannerKind;
  src: string | null;
} {
  const value = src?.trim();
  if (!value || value === "no-banner") return { kind: "none", src: null };
  if (!(value.startsWith("https://") || value.startsWith("/"))) {
    return { kind: "none", src: null };
  }
  return { kind: VIDEO_EXT.test(value) ? "video" : "image", src: value };
}

/** Title shown in link previews (Open Graph) for a shared item. */
export function defaultShareTitle(itemName: string | null | undefined): string {
  const name = itemName?.trim();
  return name ? name : "Shared document";
}

export type PublicLinkMeta = {
  enableCustomMetatag: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
  metaImage: string | null;
  metaFavicon: string;
};

/**
 * Link preview metadata. A link's own custom meta tags (a core link setting)
 * win; otherwise the item name is the title and the product favicon is used.
 */
export function publicLinkMeta(input: {
  link: {
    enableCustomMetatag?: boolean | null;
    metaTitle?: string | null;
    metaDescription?: string | null;
    metaImage?: string | null;
    metaFavicon?: string | null;
  };
  itemName?: string | null;
}): PublicLinkMeta {
  const { link } = input;
  if (link.enableCustomMetatag) {
    return {
      enableCustomMetatag: true,
      metaTitle: link.metaTitle || defaultShareTitle(input.itemName),
      metaDescription: link.metaDescription ?? null,
      metaImage: link.metaImage ?? null,
      metaFavicon: link.metaFavicon || "/favicon.ico",
    };
  }
  return {
    enableCustomMetatag: false,
    metaTitle: defaultShareTitle(input.itemName),
    metaDescription: null,
    metaImage: null,
    metaFavicon: "/favicon.ico",
  };
}
