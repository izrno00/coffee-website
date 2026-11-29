import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/ui/Reveal";
import { StarRow } from "@/components/ui/StarRow";
import { TestimonialCarousel, type Testimonial } from "./TestimonialCarousel";

// Marketing copy approved by the owner (2026-11-28). Made-up reviewers; no store facts.
const REVIEWS: Testimonial[] = [
  {
    id: "emma-lawson",
    quote: "Every sip is a journey through a little piece of the planet.",
    name: "Emma Lawson",
    photo: "/testimonials/emma-lawson.png",
  },
  {
    id: "olivia-bennett",
    quote: "Freshly roasted, beautifully packed and gone far too fast.",
    name: "Olivia Bennett",
    photo: "/testimonials/olivia-bennett.png",
  },
  {
    id: "daniel-hayes",
    // No subscriptions (owner, 2026-11-29): option A of three, pending the owner's pick in C1.
    quote: "The only coffee I reorder before the bag runs out.",
    name: "Daniel Hayes",
    photo: "/testimonials/daniel-hayes.png",
  },
];

/** Homepage section 6 (Figma node 24:762): customer reviews carousel. */
export function Testimonials() {
  return (
    <section
      id="testimonials"
      aria-labelledby="testimonials-title"
      className="bg-background py-16 sm:py-20 lg:py-section"
    >
      <Container>
        <Reveal>
          <div className="flex flex-col items-center text-center">
            <StarRow />
            <h2 id="testimonials-title" className="mt-4 text-eyebrow font-medium uppercase">
              What our customers say
            </h2>
          </div>
          <div className="mt-2">
            <TestimonialCarousel items={REVIEWS} />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
