import type { ReactNode } from "react";
import { Heading } from "@/components/ui/heading";
import { StepBadge } from "@/components/ui/step-badge";
import {
  GUIDE_CHATS,
  GUIDE_MAC,
  GUIDE_MAC_TITLE,
  GUIDE_STEPS,
  GUIDE_TIPS,
  GUIDE_TIPS_TITLE,
  stepAnchor,
  type GuideItem,
} from "@/modules/guide/content";

interface ItemListProps {
  title: string;
  items: readonly GuideItem[];
}

// Each step is an anchor, so a link (or the HowTo JSON-LD's step url) can open the guide at that step.
export function GuideSteps(): ReactNode {
  return (
    <ol className="mt-12 space-y-10">
      {GUIDE_STEPS.map((step, index) => (
        <li key={step.title} id={stepAnchor(index)} className="flex gap-5">
          <StepBadge step={index + 1} />
          <div>
            <Heading as="h3" size="item">
              {step.title}
            </Heading>
            <p className="text-muted-foreground text-body mt-1.5 leading-relaxed text-pretty">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function ItemList({ title, items }: ItemListProps): ReactNode {
  return (
    <>
      <Heading as="h2" size="subsection" className="mt-24">
        {title}
      </Heading>
      <ul className="mt-6 divide-y">
        {items.map((item) => (
          <li key={item.title} className="py-5">
            <Heading as="h3" size="item">
              {item.title}
            </Heading>
            <p className="text-muted-foreground text-body mt-1 leading-relaxed text-pretty">{item.body}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

// What differs on a Mac, kept apart so the steps above stay short for everyone.
export function GuideMac(): ReactNode {
  return <ItemList title={GUIDE_MAC_TITLE} items={GUIDE_MAC} />;
}

export function GuideTips(): ReactNode {
  return <ItemList title={GUIDE_TIPS_TITLE} items={GUIDE_TIPS} />;
}

export function GuideChats(): ReactNode {
  return (
    <>
      <Heading as="h2" size="subsection" className="mt-24">
        {GUIDE_CHATS.title}
      </Heading>
      <p className="text-muted-foreground text-body mt-4 leading-relaxed text-pretty">{GUIDE_CHATS.body}</p>
    </>
  );
}
