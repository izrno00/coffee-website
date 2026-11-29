import Image from "next/image";
import { Container } from "@/components/layout/Container";
import { AtomIcon, BeetleIcon, FlaskIcon, HeartIcon } from "@/components/ui/packaging-icons";
import { Reveal } from "@/components/ui/Reveal";
import { getConfig } from "@/lib/business/config";
import { PackagingAccordion, type PackagingItem } from "./PackagingAccordion";

// Marketing copy approved by the owner (2026-11-28). Claims stay mild and match
// the store fact that our bags and labels are fully compostable (PRD 12).
const ITEMS: PackagingItem[] = [
  {
    id: "eco-friendly",
    title: "Eco-friendly",
    text: "Our bags are made from plant-based film and kraft paper, so they break down naturally instead of piling up for centuries.",
    icon: <HeartIcon />,
  },
  {
    id: "zero-toxic-residue",
    title: "Zero toxic residue",
    text: "No harmful inks, coatings or plastics. As the bag breaks down, it leaves nothing toxic behind in your compost or the soil.",
    icon: <FlaskIcon />,
  },
  {
    id: "protects-air-and-soil",
    title: "Protects air and soil",
    text: "Instead of being burned or buried, our bags go back to the earth as compost, keeping microplastics out of soil and water.",
    icon: <AtomIcon />,
  },
  {
    id: "low-emissions",
    title: "Low emissions",
    text: "Plant-based packaging takes less energy to make than conventional plastic, so every bag has a smaller carbon footprint.",
    icon: <BeetleIcon />,
  },
];

/** Homepage section 4 (Figma node 24:103): compostable packaging claims and photo. */
export function Packaging() {
  const { name } = getConfig().business;
  return (
    <section aria-labelledby="packaging-title" className="bg-background py-16 sm:py-20 lg:py-section">
      <Container>
        <Reveal className="max-w-138">
          <p className="text-eyebrow font-medium uppercase">Our packaging</p>
          <h2
            id="packaging-title"
            className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2"
          >
            Kept fresh in 100% compostable packaging
          </h2>
          <p className="mt-2 text-body text-ink-muted">
            Our bags are made from natural materials that break down without leaving harmful
            traces. That way we can bring you top-quality coffee and still protect nature for
            future generations.
          </p>
        </Reveal>

        <div className="mt-12 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:gap-6">
          <Reveal className="lg:col-span-5">
            <PackagingAccordion items={ITEMS} />
          </Reveal>

          {/* Square milk panel; the bag runs off the bottom edge, as in the design. */}
          <Reveal delay={120} className="lg:col-span-6 lg:col-start-7">
            <div className="relative mx-auto aspect-square w-full max-w-138 overflow-hidden bg-surface">
              <Image
                src="/brand/packaging.png"
                alt={`${name}'s compostable kraft coffee bag`}
                width={664}
                height={1198}
                sizes="(min-width: 1024px) 380px, 69vw"
                className="absolute left-2/13 top-1/23 h-auto w-9/13"
              />
            </div>
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
