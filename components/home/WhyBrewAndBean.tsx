import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import { BeanSelectionIcon, PackagingIcon, RareOriginIcon } from "@/components/ui/feature-icons";
import { Reveal } from "@/components/ui/Reveal";
import { getConfig } from "@/lib/business/config";

type Feature = { title: string; text: string; icon: ReactNode };

// Marketing copy approved by the owner (2026-11-28). "Compostable" is a store
// fact: the M2 knowledge content must say the same.
const FEATURES: Feature[] = [
  {
    title: "Quality bean selection",
    text: "We cup every lot and buy only the top beans from each harvest.",
    icon: <BeanSelectionIcon />,
  },
  {
    title: "Compostable packaging",
    text: "Our bags and labels are fully compostable, so nothing lingers after the last cup.",
    icon: <PackagingIcon />,
  },
  {
    title: "Rare single origins",
    text: "Rare single origins from small farms you won't find in a supermarket.",
    icon: <RareOriginIcon />,
  },
];

/** Stagger between the intro and each feature, left to right. */
const STAGGER_MS = 120;

/** Homepage section 3 (Figma node 24:71): three reasons to choose us. */
export function WhyBrewAndBean() {
  const { name } = getConfig().business;
  return (
    <section aria-labelledby="why-title" className="bg-surface py-16 sm:py-20 lg:py-section">
      <Container>
        {/* The design's title box is 792px; the English title needs ~870px to stay on one line. */}
        <Reveal className="text-center">
          <p className="text-eyebrow font-medium uppercase">Why {name}</p>
          <h2 id="why-title" className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2">
            Experience what makes our coffee unique
          </h2>
          <p className="mx-auto mt-3 max-w-140 text-body text-ink-muted">
            From sourcing, roasting and storage to packaging and sorting, every detail gets real
            care and attention.
          </p>
        </Reveal>

        <ul className="mt-12 grid gap-x-6 gap-y-10 sm:grid-cols-3 lg:mt-20">
          {FEATURES.map((feature, index) => (
            <Reveal
              key={feature.title}
              as="li"
              delay={(index + 1) * STAGGER_MS}
              className="flex flex-col items-center text-center"
            >
              <span className="grid size-18 place-items-center rounded-full bg-background text-icon">
                {feature.icon}
              </span>
              <h3 className="mt-3 text-body font-bold text-balance">{feature.title}</h3>
              <p className="mt-4 max-w-90 text-small text-ink-muted">{feature.text}</p>
            </Reveal>
          ))}
        </ul>
      </Container>
    </section>
  );
}
