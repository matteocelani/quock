import type { ReactNode } from "react";
import { Caption } from "@/components/home/typography";
import { DownloadButton } from "@/components/global/download-button";
import { FINAL_CTA } from "@/modules/home/content";
import { SITE } from "@/lib/site";

export function FinalCta(): ReactNode {
  return (
    <section aria-label="Download" className="reveal flex flex-col items-center gap-5 px-5 pt-24 sm:pt-32">
      <DownloadButton />
      <Caption className="text-center text-balance">
        iOS/iPadOS {SITE.minimumIos}+&nbsp;· macOS {SITE.minimumMacos}+&nbsp;· {SITE.priceLabel}&nbsp;· {FINAL_CTA.account}
      </Caption>
    </section>
  );
}
