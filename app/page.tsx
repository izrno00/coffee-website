import { CoffeeRange } from "@/components/home/CoffeeRange";
import { Hero } from "@/components/home/Hero";
import { Packaging } from "@/components/home/Packaging";
import { Recipe } from "@/components/home/Recipe";
import { Newsletter } from "@/components/home/Newsletter";
import { Testimonials } from "@/components/home/Testimonials";
import { WhyBrewAndBean } from "@/components/home/WhyBrewAndBean";

export default function Home() {
  return (
    <main id="main" className="flex-1">
      <Hero />
      <CoffeeRange />
      <WhyBrewAndBean />
      <Packaging />
      <Recipe />
      <Testimonials />
      <Newsletter />
    </main>
  );
}
