import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { Reveal } from "@/components/ui/Reveal";
import { getProduct } from "@/lib/business/products";
import { RecipeSteps } from "./RecipeSteps";

/** The milk-friendly coffee the recipe is made with (owner, 2026-11-28). */
const COFFEE_SLUG = "ipanema";

/** Homepage section 5 (Figma node 24:180): caramel macchiato recipe with a step picker. */
export function Recipe() {
  const coffee = getProduct(COFFEE_SLUG);
  if (!coffee) throw new Error(`Recipe coffee "${COFFEE_SLUG}" is missing from the catalogue`);

  // Marketing copy approved by the owner (2026-11-28).
  const steps = [
    "Prepare a cup and 3 cubes of brown sugar.",
    `Brew a strong pot of ${coffee.name} in your moka pot.`,
    "Heat and froth the milk until it's silky.",
    "Pour the milk over the sugar, then the coffee.",
    "Finish with a drizzle of caramel sauce.",
  ];

  return (
    <section
      id="recipe"
      aria-labelledby="recipe-title"
      data-theme="inverse"
      className="bg-inverse py-16 text-on-inverse sm:py-20 lg:py-section"
    >
      <Container>
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-6">
          <Reveal className="lg:col-span-7">
            <p className="text-eyebrow font-medium uppercase">Recipe</p>
            <h2
              id="recipe-title"
              className="mt-2 max-w-138 text-h3-compact font-semibold text-balance sm:text-h3"
            >
              Make a caramel macchiato in just a few minutes
            </h2>
            <p className="mt-2 max-w-150 text-body text-on-inverse-muted">
              Caramel macchiato is one of the most loved coffee drinks. Whether you&apos;re a coffee
              lover or want to surprise your guests, our recipe will help you get it right.
            </p>
          </Reveal>

          <Reveal delay={120} className="lg:col-span-3 lg:col-start-10">
            <h3 id="recipe-ingredients" className="text-eyebrow font-medium uppercase">
              Ingredients
            </h3>
            <ul
              aria-labelledby="recipe-ingredients"
              className="mt-2 text-h3-compact font-semibold text-highlight sm:text-h3"
            >
              <li>
                <Link
                  href={`/shop/${coffee.slug}`}
                  scroll={false}
                  className="rounded-sm underline-offset-4 hover:underline"
                >
                  {coffee.name} coffee
                </Link>
              </li>
              <li>Fresh milk</li>
              <li>Brown sugar</li>
              <li>Caramel sauce</li>
            </ul>
          </Reveal>
        </div>

        <hr className="mt-12 border-t border-divider-inverse lg:mt-20" />

        <div className="mt-12 grid gap-12 lg:mt-20 lg:grid-cols-12 lg:items-start lg:gap-6">
          <Reveal className="lg:col-span-8 lg:mt-8">
            <RecipeSteps steps={steps} />
          </Reveal>

          <Reveal delay={120} className="justify-self-center lg:col-span-4 lg:justify-self-end">
            <Image
              src="/illustrations/moka-pot.svg"
              alt=""
              width={293}
              height={312}
              className="h-auto w-50 sm:w-60 lg:w-auto"
            />
          </Reveal>
        </div>
      </Container>
    </section>
  );
}
