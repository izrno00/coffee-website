import type { ComponentType } from "react";
import { Logo } from "@/components/brand/Logo";
import { HashLink } from "@/components/ui/HashLink";
import { FacebookIcon, InstagramIcon, YoutubeIcon } from "@/components/ui/social-icons";
import { getConfig } from "@/lib/business/config";
import { Container } from "./Container";
import { FOOTER_COLUMNS, SOCIAL_LINKS, type SocialLabel } from "./nav";

const SOCIAL_ICONS: Record<SocialLabel, ComponentType<{ className?: string }>> = {
  Facebook: FacebookIcon,
  Instagram: InstagramIcon,
  YouTube: YoutubeIcon,
};

const SOCIALS = SOCIAL_LINKS.map((link) => ({ ...link, Icon: SOCIAL_ICONS[link.label] }));

/** Site footer (Figma node 24:815), shared by every page through the root layout. */
export function Footer() {
  const { name } = getConfig().business;

  return (
    <footer className="bg-background py-16 sm:py-20 lg:pt-section lg:pb-24">
      <Container>
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 lg:grid-cols-12">
          <div className="col-span-2 lg:col-span-6">
            <HashLink href="/" aria-label={`${name} home`} className="inline-block rounded-sm text-ink">
              <Logo className="h-auto w-36 sm:w-auto" />
            </HashLink>
            <p className="mt-3 text-body text-ink-muted">
              &copy; 2026 {name}. All rights reserved.
            </p>
            <ul className="mt-10 flex gap-4">
              {SOCIALS.map(({ label, href, Icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${name} on ${label} (opens in a new tab)`}
                    className="grid size-18 place-items-center rounded-full border border-border text-ink transition-colors duration-200 hover:bg-border-subtle"
                  >
                    <Icon />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {FOOTER_COLUMNS.map((column, index) => (
            <nav
              key={column.title}
              aria-label={column.title}
              className={index === 0 ? "lg:col-span-3 lg:col-start-7" : "lg:col-span-3 lg:col-start-10"}
            >
              <h2 className="text-body font-bold">{column.title}</h2>
              <ul className="mt-2 flex flex-col gap-3.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    <HashLink
                      href={link.href}
                      className="rounded-sm text-body text-ink-muted underline-offset-4 transition-colors duration-200 hover:text-ink hover:underline"
                    >
                      {link.label}
                    </HashLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </Container>
    </footer>
  );
}
