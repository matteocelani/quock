import type { ComponentType, CSSProperties, ReactNode, SVGProps } from "react";
import { BrainIcon, ChevronDownIcon, CloudIcon, GlobeIcon, PhoneIcon } from "@/components/ui/icons";
import { FRAME } from "@/modules/home/screens";
import { cn } from "@/lib/utils";

const PIXELS_PER_POINT = 3;
// Every size is in iOS points of the captured screen, as a share of the phone's width, so the parts scale with it.
const pt = (points: number): string => `calc(${points * PIXELS_PER_POINT} * 100cqw / ${FRAME.width})`;
const box = (x: number, y: number): CSSProperties => ({
  left: pt(FRAME.screenX / PIXELS_PER_POINT + x),
  top: pt(FRAME.screenY / PIXELS_PER_POINT + y),
});

const SCREEN_WIDTH = 440;
const PILL_TOP = 62;
const TOGGLES = { x: 78, homeTop: 846, chatTop: 874 } as const;

interface ToggleProps {
  isOn: boolean;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

function Toggle({ isOn, label, icon: Icon }: ToggleProps): ReactNode {
  return (
    <span
      className={cn(
        "flex items-center rounded-full font-semibold transition-colors duration-200",
        isOn ? "bg-system-blue/12 text-system-blue" : "text-muted-foreground shadow-hairline",
      )}
      style={{ height: pt(32), paddingInline: pt(7), gap: pt(6), fontSize: pt(15), paddingRight: pt(12) }}
    >
      <span
        className={cn("flex items-center justify-center rounded-full transition-colors duration-200", isOn && "bg-system-blue text-surface")}
        style={{ width: pt(20), height: pt(20) }}
      >
        <Icon style={{ width: pt(isOn ? 14 : 17), height: pt(isOn ? 14 : 17) }} />
      </span>
      {label}
    </span>
  );
}

interface PhoneLiveProps {
  model: string;
  isLocal: boolean;
  isHome: boolean;
  isHidden: boolean;
  isSearchOn: boolean;
  isThinkingOn: boolean;
}

// The parts of the screen a visitor changes, drawn over captures that leave them out, so the phone follows every choice.
export function PhoneLive({ model, isLocal, isHome, isHidden, isSearchOn, isThinkingOn }: PhoneLiveProps): ReactNode {
  const ModelIcon = isLocal ? PhoneIcon : CloudIcon;
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 z-20 transition-opacity duration-200", isHidden && "opacity-0")}
    >
      <div className="absolute flex justify-center" style={{ ...box(0, PILL_TOP), width: pt(SCREEN_WIDTH) }}>
        <span
          key={model}
          className="swap bg-surface text-foreground shadow-pill flex items-center rounded-full font-medium whitespace-nowrap"
          style={{ height: pt(44), paddingInline: pt(16), gap: pt(7), fontSize: pt(16) }}
        >
          <ModelIcon className="text-muted-foreground" style={{ width: pt(18), height: pt(18) }} />
          {model}
          <ChevronDownIcon className="text-faint-foreground" style={{ width: pt(18), height: pt(18) }} />
        </span>
      </div>
      <div className="absolute flex" style={{ ...box(TOGGLES.x, isHome ? TOGGLES.homeTop : TOGGLES.chatTop), gap: pt(8) }}>
        {!isLocal && <Toggle isOn={isSearchOn} label="Search" icon={GlobeIcon} />}
        {/* As in the app, Thinking shows here only once it is on. */}
        {isThinkingOn && <Toggle isOn label="Thinking" icon={BrainIcon} />}
      </div>
    </div>
  );
}
