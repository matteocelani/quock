import { GUIDE_DESCRIPTION, GUIDE_MINUTES, GUIDE_STEPS, GUIDE_TITLE, stepAnchor } from "@/modules/guide/content";
import { PATHS, SITE } from "@/lib/site";
import { absoluteUrl } from "@/lib/utils";

export const HOW_TO_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "HowTo",
  name: GUIDE_TITLE,
  description: GUIDE_DESCRIPTION,
  totalTime: `PT${GUIDE_MINUTES}M`,
  tool: [{ "@type": "HowToTool", name: `${SITE.devices}, with iOS or iPadOS ${SITE.minimumIos} or later` }],
  supply: [{ "@type": "HowToSupply", name: "An ollama.com account, for cloud models" }],
  step: GUIDE_STEPS.map((step, index) => ({
    "@type": "HowToStep",
    position: index + 1,
    name: step.title,
    text: step.body,
    url: absoluteUrl(`${PATHS.guide}#${stepAnchor(index)}`),
  })),
};
