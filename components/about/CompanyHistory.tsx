import Image from "next/image";
import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import {
  CoffeePlantIcon,
  CompostBagIcon,
  GarageIcon,
  GlobeIcon,
} from "@/components/ui/history-icons";
import { Reveal } from "@/components/ui/Reveal";

type Milestone = {
  /** Shown as is: "Today", "Mar 2024". */
  date: string;
  /** Machine-readable date for `<time>`, e.g. "2024-03". Omit for "Today". */
  dateTime?: string;
  title: string;
  text: string;
  icon: ReactNode;
};

// Owner-approved milestones, cut to four on 2026-11-29 (start to today, newest
// first). They state store facts recorded in PRD section 2.
const MILESTONES: Milestone[] = [
  {
    date: "Today",
    title: "Fresh coffee in four markets",
    text: "We now roast for coffee lovers across the US, Canada, the UK and the EU, all from our roastery in Portland.",
    icon: <GlobeIcon />,
  },
  {
    date: "Mar 2024",
    dateTime: "2024-03",
    title: "100% compostable bags",
    text: "We switched every bag and label to compostable materials, so nothing lingers after the last cup.",
    icon: <CompostBagIcon />,
  },
  {
    date: "Jun 2019",
    dateTime: "2019-06",
    title: "Our first direct-trade farm",
    text: "We started buying straight from a family farm in Guji, Ethiopia, paying more for better beans.",
    icon: <CoffeePlantIcon />,
  },
  {
    date: "May 2016",
    dateTime: "2016-05",
    title: "Where it started",
    text: "Two friends, one secondhand 1 kg roaster and a garage in Portland. The first bags went to neighbors.",
    icon: <GarageIcon />,
  },
];

/** Stagger between timeline items as they scroll in. */
const STAGGER_MS = 120;

/**
 * About section 4 (owner screenshots): title and photo on the left, timeline
 * on the right. From 1024 px it's one 4-row grid and the list is a subgrid, so
 * the title shares a row with the first milestone and the photo spans the other
 * three, from the first divider to the end of the last text.
 */
export function CompanyHistory() {
  return (
    <section aria-labelledby="history-title" className="pb-16 sm:pb-20 lg:pb-section">
      <Container className="grid gap-12 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-0">
        <Reveal className="lg:col-span-5 lg:row-start-1">
          <p className="text-eyebrow font-medium uppercase">Our story</p>
          <h2 id="history-title" className="mt-2 text-h2-compact font-semibold text-balance sm:text-h2">
            Company history
          </h2>
        </Reveal>

        <Reveal className="relative aspect-square overflow-hidden rounded-card bg-surface-muted sm:aspect-4/3 lg:col-span-5 lg:row-span-3 lg:row-start-2 lg:aspect-auto">
          <Image
            src="/about/baristas-at-the-grinder.jpg"
            alt="Two baristas in aprons at work behind a café counter, one grinding coffee beans."
            fill
            sizes="(min-width: 1224px) 456px, (min-width: 1024px) 38vw, 100vw"
            className="object-cover"
          />
        </Reveal>

        <ol className="divide-y divide-border lg:col-span-6 lg:col-start-7 lg:row-span-4 lg:row-start-1 lg:grid lg:grid-rows-subgrid">
          {MILESTONES.map((milestone, index) => (
            <Reveal
              key={milestone.title}
              as="li"
              delay={index * STAGGER_MS}
              className="pb-8 not-first:pt-8 last:pb-0"
            >
              <MilestoneBody milestone={milestone} />
            </Reveal>
          ))}
        </ol>
      </Container>
    </section>
  );
}

function MilestoneBody({ milestone }: { milestone: Milestone }) {
  return (
    <div className="flex items-start gap-4 sm:gap-6">
      <span className="grid size-14 shrink-0 place-items-center rounded-full bg-surface text-icon">
        {milestone.icon}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-body">
          <span className="block font-bold">
            {milestone.dateTime ? (
              <time dateTime={milestone.dateTime}>{milestone.date}</time>
            ) : (
              milestone.date
            )}
          </span>
          <span className="block font-medium text-ink-warm-muted">{milestone.title}</span>
        </h3>
        <p className="mt-3 text-small text-ink-warm">{milestone.text}</p>
      </div>
    </div>
  );
}
