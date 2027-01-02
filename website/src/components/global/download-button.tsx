import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { PhoneIcon } from "@/components/ui/icons";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

interface DownloadButtonProps {
  className?: string;
  variant?: "primary" | "secondary";
  size?: "md" | "lg";
}

// One label and one link for every download CTA, not Apple's badge artwork, which has its own usage rules.
// Phones drop the glyph and some padding, so the label fits a 320px screen.
export function DownloadButton({ className, variant = "primary", size = "lg" }: DownloadButtonProps): ReactNode {
  return (
    <ButtonLink href={SITE.appStoreUrl} variant={variant} size={size} className={cn("max-sm:px-5", className)}>
      <PhoneIcon className="max-sm:hidden" />
      Download for iPhone and iPad
    </ButtonLink>
  );
}
