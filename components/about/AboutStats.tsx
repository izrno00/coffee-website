import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/ui/Reveal";
import { getConfig } from "@/lib/business/config";
import { CountUp } from "./CountUp";

type Tone = "milk" | "espresso" | "grey" | "green";

type Stat = {
  label: string;
  value: number;
  suffix?: string;
  /** Read by screen readers instead of the animated digits. */
  spoken: string;
  tone: Tone;
};

// Owner-approved numbers (2026-11-28). "48 h" and "12" are store facts (PRD 2).
const STATS: Stat[] = [
  { label: "Bags roasted and shipped", value: 500, suffix: "k+", spoken: "500,000+", tone: "milk" },
  { label: "Coffee lovers we've served", value: 40, suffix: "k+", spoken: "40,000+", tone: "espresso" },
  {
    label: "Longest wait from roast to dispatch",
    value: 48,
    suffix: " h",
    spoken: "48 hours",
    tone: "grey",
  },
  { label: "Countries we source from", value: 12, spoken: "12", tone: "green" },
];

// Light cards use espresso text; dark ones milk, with the milk focus ring.
const TONES: Record<Tone, { className: string; inverse: boolean }> = {
  milk: { className: "bg-surface text-ink-warm", inverse: false },
  espresso: { className: "bg-inverse text-on-inverse", inverse: true },
  grey: { className: "bg-surface-muted text-ink-warm", inverse: false },
  green: { className: "bg-accent text-on-inverse", inverse: true },
};

const STAGGER_MS = 120;

/** About section 3 (owner screenshot): four stat cards, 2 × 2 from 640px. */
export function AboutStats() {
  const { name } = getConfig().business;
  return (
    <section aria-labelledby="stats-title" className="pb-16 sm:pb-20 lg:pb-section">
      <Container>
        <h2 id="stats-title" className="sr-only">
          {name} in numbers
        </h2>
        <ul className="grid gap-6 sm:grid-cols-2">
          {STATS.map((stat, index) => {
            const tone = TONES[stat.tone];
            return (
              <Reveal
                key={stat.label}
                as="li"
                delay={index * STAGGER_MS}
                className={`flex min-h-48 flex-col sm:min-h-60 justify-between gap-10 rounded-card p-6 sm:p-8 ${tone.className}`}
              >
                <p className="text-eyebrow font-medium uppercase">{stat.label}</p>
                <p className="text-display-compact font-semibold tabular-nums sm:text-display">
                  <CountUp value={stat.value} suffix={stat.suffix} label={stat.spoken} />
                </p>
              </Reveal>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}
