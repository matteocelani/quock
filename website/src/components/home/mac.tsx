import Image from "next/image";
import type { ReactNode } from "react";
import { Heading, Lead } from "@/components/ui/heading";
import { PointTiles } from "@/components/home/point-tiles";
import { Caption, Eyebrow } from "@/components/home/typography";
import { MAC_POINTS, MAC_SECTION } from "@/modules/home/content";
import { MAC_WINDOW } from "@/modules/home/screens";

// A window is wider than a phone, so on small screens it keeps a readable size and runs off the stage's edge.
export function Mac(): ReactNode {
  return (
    <section id="mac" aria-labelledby="mac-title" className="px-5 pt-32 sm:px-8 sm:pt-44">
      <div className="reveal mx-auto max-w-3xl text-center">
        <Eyebrow>{MAC_SECTION.eyebrow}</Eyebrow>
        <Heading id="mac-title" className="mt-2">
          {MAC_SECTION.title}
        </Heading>
        <Lead className="mx-auto mt-6 max-w-2xl">{MAC_SECTION.lead}</Lead>
      </div>
      <div className="reveal rounded-stage relative isolate mx-auto mt-14 max-w-content overflow-hidden py-8 pl-6 sm:px-12 sm:py-14">
        <div aria-hidden="true" className="wallpaper -z-10" />
        <Image
          src={MAC_WINDOW.src}
          alt={MAC_WINDOW.alt}
          width={MAC_WINDOW.width}
          height={MAC_WINDOW.height}
          draggable={false}
          className="w-160 max-w-none drop-shadow-2xl select-none sm:w-full"
        />
      </div>
      <div className="mt-4 flex justify-center">
        <Caption>{MAC_SECTION.footnote}</Caption>
      </div>
      <PointTiles points={MAC_POINTS} className="mt-8" />
    </section>
  );
}
