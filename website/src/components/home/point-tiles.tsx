import type { ReactNode } from "react";
import type { HomePoint } from "@/modules/home/content";
import { cn } from "@/lib/utils";

interface PointTilesProps {
  points: readonly HomePoint[];
  className?: string;
}

// Three short claims in a row, each with its glyph: under privacy, and under the Mac.
export function PointTiles({ points, className }: PointTilesProps): ReactNode {
  return (
    <ul className={cn("mx-auto grid max-w-content gap-3 sm:grid-cols-3", className)}>
      {points.map(({ icon: Icon, lead, body }) => (
        <li key={lead} className="reveal bg-panel rounded-tile p-6 sm:p-7">
          <Icon className="size-7" />
          <p className="mt-4 text-body leading-snug font-bold text-pretty">
            {lead} <span className="text-muted-foreground">{body}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}
