import Image from "next/image";
import type { ReactNode } from "react";
import { SCREEN_ALT, SHOT_HEIGHT, SHOT_WIDTH, screenSrc, type ScreenName } from "@/modules/home/screens";
import { cn } from "@/lib/utils";

interface ScreenStackProps {
  id: string;
  labelledBy: string;
  screens: readonly ScreenName[];
  active: ScreenName;
  className?: string;
  isPriority?: boolean;
  // Drawn over the captures, sized in container units.
  children?: ReactNode;
  // Captures only the desktop panels can reach: a phone never fetches them.
  wideOnly?: readonly ScreenName[];
  onScreenLoad?: (screen: ScreenName) => void;
}

// Every capture is mounted once, so switching never waits on the network. The new one fades in over the old, which
// stays solid until covered: the frame is the same in both, so the phone holds still and only its screen changes.
// It is the tab panel of the tabs that drive it; only the first capture is fetched eagerly.
export function ScreenStack({
  id,
  labelledBy,
  screens,
  active,
  className,
  isPriority = false,
  children,
  wideOnly,
  onScreenLoad,
}: ScreenStackProps): ReactNode {
  return (
    <div
      id={id}
      role="tabpanel"
      aria-labelledby={labelledBy}
      tabIndex={0}
      className={cn("@container relative rounded-3xl", className)}
      style={{ aspectRatio: `${SHOT_WIDTH} / ${SHOT_HEIGHT}` }}
    >
      {/* The shadow sits on this layer, so the focus ring stays flat. */}
      <div className="absolute inset-0 drop-shadow-2xl">
        {screens.map((screen, index) => {
          const isActive = screen === active;
          const isEager = isPriority && index === 0;
          return (
            <Image
              key={screen}
              src={screenSrc(screen)}
              alt={isActive ? SCREEN_ALT[screen] : ""}
              width={SHOT_WIDTH}
              height={SHOT_HEIGHT}
              preload={isEager}
              loading={isEager ? "eager" : "lazy"}
              draggable={false}
              onLoad={() => onScreenLoad?.(screen)}
              aria-hidden={!isActive}
              className={cn(
                "absolute inset-0 h-full w-full transition-opacity select-none",
                wideOnly?.includes(screen) && "hidden lg:block",
                isActive ? "z-10 opacity-100 duration-300 ease-out" : "opacity-0 delay-300 duration-0",
              )}
            />
          );
        })}
      </div>
      {children}
    </div>
  );
}
