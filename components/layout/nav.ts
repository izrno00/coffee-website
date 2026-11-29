export type NavLink = { label: string; href: string };

/**
 * Header navigation (design order, with the design's "Our Coffee" renamed to
 * "Home" by the owner on 2026-11-29: it goes to the hero, like the logo).
 */
export const NAV_LINKS: NavLink[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Shop", href: "/shop" },
  { label: "Contact", href: "/contact" },
];

/**
 * Whether a nav link points to the page being viewed (`/shop` also matches
 * `/shop/guji-morning`). Links to a homepage section are never "current".
 */
export function isCurrentPage(href: string, pathname: string) {
  if (href.includes("#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export type FooterColumn = { title: string; links: NavLink[] };

/**
 * Footer link columns (owner, 2026-11-28). Shipping, privacy and the other
 * policy pages don't exist yet and show the 404 until they're built (PRD 12).
 */
export const FOOTER_COLUMNS: FooterColumn[] = [
  {
    title: "Explore",
    links: [
      { label: "Home", href: "/" },
      { label: "About", href: "/about" },
      { label: "Shop", href: "/shop" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Shipping & returns", href: "/shipping" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Contact", href: "/contact" },
    ],
  },
];

/**
 * Social profiles (footer icons, Contact page links). The brand is fictional,
 * so these point to each platform's homepage (owner, B6).
 */
export const SOCIAL_LINKS = [
  { label: "Facebook", href: "https://www.facebook.com" },
  { label: "Instagram", href: "https://www.instagram.com" },
  { label: "YouTube", href: "https://www.youtube.com" },
] as const satisfies readonly NavLink[];

export type SocialLabel = (typeof SOCIAL_LINKS)[number]["label"];

/** The header pill scrolls to the newsletter sign-up on the homepage. */
export const SUBSCRIBE_LINK: NavLink = { label: "Subscribe", href: "/#newsletter" };
