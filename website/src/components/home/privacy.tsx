import type { ReactNode } from "react";
import { Heading, Lead, Marker } from "@/components/ui/heading";
import { ArrowIcon, LockIcon } from "@/components/ui/icons";
import { TextLink } from "@/components/ui/text-link";
import { Eyebrow } from "@/components/home/typography";
import { HOME_PRIVACY, HOME_PRIVACY_POINTS } from "@/modules/home/content";
import { PATHS } from "@/lib/site";

// The one section whose visual is a glyph: the padlock says it before the words do.
export function Privacy(): ReactNode {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="px-5 pt-32 sm:px-8 sm:pt-44">
      <div className="reveal mx-auto flex max-w-3xl flex-col items-center text-center">
        <span className="bg-primary text-primary-foreground shadow-raised rounded-icon mb-8 flex size-24 items-center justify-center sm:size-28">
          <LockIcon className="size-12 sm:size-14" />
        </span>
        <Eyebrow>{HOME_PRIVACY.eyebrow}</Eyebrow>
        <Heading id="privacy-title" className="mt-2">
          {HOME_PRIVACY.title[0]} <Marker>{HOME_PRIVACY.title[1]}</Marker>
        </Heading>
        <Lead className="mt-6 max-w-2xl">{HOME_PRIVACY.lead}</Lead>
      </div>
      <ul className="mx-auto mt-14 grid max-w-content gap-3 sm:grid-cols-3">
        {HOME_PRIVACY_POINTS.map(({ icon: Icon, lead, body }) => (
          <li key={lead} className="reveal bg-panel rounded-tile p-6 sm:p-7">
            <Icon className="size-7" />
            <p className="mt-4 text-body leading-snug font-bold text-pretty">
              {lead} <span className="text-muted-foreground">{body}</span>
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-center">
        <TextLink href={PATHS.privacy} className="inline-flex items-center gap-1.5 text-body">
          {HOME_PRIVACY.link}
          <ArrowIcon className="size-4.5" />
        </TextLink>
      </p>
    </section>
  );
}
