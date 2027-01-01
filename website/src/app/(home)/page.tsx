import type { ReactNode } from "react";
import { Bento } from "@/components/home/bento/bento";
import { FeatureGrid } from "@/components/home/feature-grid";
import { FinalCta } from "@/components/home/final-cta";
import { Hero } from "@/components/home/hero/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Mac } from "@/components/home/mac";
import { Privacy } from "@/components/home/privacy";
import { TabbedShowcase } from "@/components/home/tabbed-showcase";
import { JsonLd } from "@/components/global/json-ld";
import { MODELS_SHOWCASE, THINKING_SHOWCASE } from "@/modules/home/content";
import { APP_JSON_LD } from "@/modules/home/schema";

export default function HomePage(): ReactNode {
  return (
    <>
      <JsonLd data={APP_JSON_LD} />
      <Hero />
      <TabbedShowcase {...MODELS_SHOWCASE} />
      <Privacy />
      <TabbedShowcase {...THINKING_SHOWCASE} isAlternate />
      <Mac />
      <Bento />
      <HowItWorks />
      <FeatureGrid />
      <FinalCta />
    </>
  );
}
