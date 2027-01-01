"use client";

import { useState, type ComponentType, type ReactNode, type SVGProps } from "react";
import {
  ChatBubbleIcon,
  CheckIcon,
  CloudIcon,
  CursorIcon,
  LockIcon,
  NotesIcon,
  PhoneIcon,
} from "@/components/ui/icons";
import { PhoneLive } from "@/components/home/hero/phone-live";
import { ScreenStack } from "@/components/home/screen-stack";
import { handleRovingKeys } from "@/components/home/roving-keys";
import { Caption } from "@/components/home/typography";
import { LATEST_RELEASE } from "@/modules/changelog/content";
import { HERO } from "@/modules/home/content";
import { MODELS, PICKED_MODEL, SCREEN_ALT, type ModelName, type ScreenName } from "@/modules/home/screens";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

type View = "home" | "chat" | "chats";
type Tool = "search" | "thinking";

interface Tab {
  view: View;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}

const TABS: readonly Tab[] = [
  { view: "home", label: "Home", icon: PhoneIcon },
  { view: "chat", label: "Chat", icon: ChatBubbleIcon },
  { view: "chats", label: "Chats", icon: NotesIcon },
];

const SCREENS: readonly ScreenName[] = ["stage_home", "stage_chat", "stage_thinking", "stage_search", "chats"];
// The tools panel is desktop only, and so are the chats it leads to.
const TOOL_SCREENS: readonly ScreenName[] = ["stage_thinking", "stage_search"];
const PANEL_ID = "hero-screen";
const tabId = (index: number): string => `hero-tab-${index}`;

interface ToolCheckProps {
  isOn: boolean;
  label: string;
  isDisabled?: boolean;
  onToggle: () => void;
}

function ToolCheck({ isOn, label, isDisabled = false, onToggle }: ToolCheckProps): ReactNode {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isOn}
      disabled={isDisabled}
      onClick={onToggle}
      className="flex w-full items-center justify-between gap-3 py-1 text-left transition-opacity disabled:opacity-40"
    >
      <span className="text-ui font-semibold">{label}</span>
      <span
        className={cn(
          "flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
          isOn ? "border-primary bg-primary text-primary-foreground" : "border-foreground/60",
        )}
      >
        {isOn && <CheckIcon className="size-3" strokeWidth={3} />}
      </span>
    </button>
  );
}

// Every control on the stage changes what the phone shows, so the hero proves the app instead of describing it.
export function HeroStage(): ReactNode {
  const [view, setView] = useState<View>("home");
  const [model, setModel] = useState<ModelName>(PICKED_MODEL);
  // On from the start, as in the app.
  const [wantsSearch, setWantsSearch] = useState(true);
  const [isThinkingOn, setIsThinkingOn] = useState(false);
  // With both tools on, the phone shows the one turned on last.
  const [lastTool, setLastTool] = useState<Tool>("thinking");
  // The live parts wait for their screen, or they would float alone while it loads.
  const [loaded, setLoaded] = useState<readonly ScreenName[]>([]);
  const activeIndex = TABS.findIndex((tab) => tab.view === view);
  const isLocal = MODELS.some((item) => item.name === model && item.isLocal);
  // A local model has no Search toggle in the app; the choice comes back with a cloud model.
  const isSearchOn = wantsSearch && !isLocal;
  const RunsIcon = isLocal ? LockIcon : CloudIcon;
  const runsLabel = isLocal ? "Stays on your device" : "Runs on Ollama Cloud";

  const isSearchShown = isSearchOn && (!isThinkingOn || lastTool === "search");
  const chatScreen = isSearchShown ? "stage_search" : isThinkingOn ? "stage_thinking" : "stage_chat";
  const screen: ScreenName = view === "home" ? "stage_home" : view === "chats" ? "chats" : chatScreen;

  // The drawer covers the model pill, so a pick made there goes back to where the pill shows.
  const pickModel = (name: ModelName): void => {
    setModel(name);
    if (view === "chats") setView("home");
  };

  const toggleSearch = (): void => {
    setWantsSearch(!wantsSearch);
    setLastTool("search");
    setView("chat");
  };

  const toggleThinking = (): void => {
    setIsThinkingOn(!isThinkingOn);
    setLastTool("thinking");
    setView("chat");
  };

  return (
    <div className="relative mx-auto max-w-stage px-4 sm:px-8">
      <div className="relative">
        <div className="rounded-stage relative isolate h-136 overflow-hidden sm:h-160 lg:h-176">
          <div aria-hidden="true" className="wallpaper -z-10" />
          <div className="absolute inset-x-0 top-9 flex justify-center sm:top-8 lg:top-10">
            <ScreenStack
              id={PANEL_ID}
              labelledBy={tabId(activeIndex)}
              screens={SCREENS}
              active={screen}
              className="w-58 sm:w-70 lg:w-76"
              isPriority
              wideOnly={TOOL_SCREENS}
              onScreenLoad={(name) => setLoaded((names) => (names.includes(name) ? names : [...names, name]))}
            >
              <PhoneLive
                model={model}
                isLocal={isLocal}
                isHome={view === "home"}
                isHidden={!loaded.includes(screen) || view === "chats"}
                isSearchOn={isSearchOn}
                isThinkingOn={isThinkingOn}
              />
            </ScreenStack>
          </div>
          {/* The phone is a picture, so what a control changed on it is also said in words. */}
          <p role="status" className="sr-only">
            {`${model}, ${runsLabel}. ${SCREEN_ALT[screen]}.`}
          </p>
        </div>

        {/* Picking a model changes the pill on the phone, as closing the app's picker does. */}
        <div className="glass text-foreground absolute top-12 left-4 hidden w-80 rounded-2xl p-2 lg:block xl:left-6">
          <p id="hero-models" className="text-muted-foreground px-3 pt-2 pb-1 text-mock font-bold">
            Choose a model
          </p>
          <ul role="radiogroup" aria-labelledby="hero-models">
            {MODELS.map((item, index) => {
              const isSelected = item.name === model;
              return (
                <li key={item.name} role="none">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => pickModel(item.name)}
                    onKeyDown={(event) => handleRovingKeys(event, index, MODELS.length, (next) => pickModel(MODELS[next].name))}
                    className="hover:bg-foreground/5 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors"
                  >
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                        isSelected ? "border-primary bg-primary text-primary-foreground" : "border-foreground/60",
                      )}
                    >
                      {isSelected && <CheckIcon className="size-3" strokeWidth={3} />}
                    </span>
                    <span className="flex-1 font-mono text-mock font-semibold">{item.name}</span>
                    <span className="bg-foreground/5 text-muted-foreground rounded-md px-1.5 py-0.5 text-tag font-bold">
                      {item.isLocal ? "Local" : "Cloud"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Each check lights its toggle under the message field and shows a chat that used it. */}
        <div className="glass text-foreground absolute top-24 right-4 hidden w-64 rounded-2xl p-4 lg:block xl:right-6">
          <div className="flex items-center justify-between">
            <span className="text-ui font-bold">{SITE.name}</span>
            <span className="bg-foreground/5 text-muted-foreground rounded-md px-1.5 py-0.5 font-mono text-chip font-semibold">
              {model}
            </span>
          </div>
          <div className="bg-foreground/10 my-3 h-px" />
          <p className="flex items-center gap-2 text-ui font-semibold">
            <RunsIcon className="size-4.5" />
            {runsLabel}
          </p>
          <div className="bg-foreground/10 my-3 h-px" />
          <p className="text-muted-foreground mb-1 text-mock font-bold">Tools</p>
          <ul className="space-y-1">
            <li>
              <ToolCheck isOn={isThinkingOn} label="Thinking" onToggle={toggleThinking} />
            </li>
            <li>
              <ToolCheck
                isOn={isSearchOn}
                label={isLocal ? "Search (cloud models)" : "Search"}
                isDisabled={isLocal}
                onToggle={toggleSearch}
              />
            </li>
          </ul>
          <div className="bg-foreground/10 my-3 h-px" />
          <p className="text-muted-foreground text-mock font-bold">Version {LATEST_RELEASE.version}</p>
        </div>
      </div>

      <div className="mt-6 flex flex-col items-center gap-4">
        <div role="tablist" aria-label="App screens" className="bg-panel flex rounded-full p-1">
          {TABS.map(({ view: tabView, label, icon: Icon }, index) => {
            const isActive = index === activeIndex;
            return (
              <button
                key={tabView}
                id={tabId(index)}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={PANEL_ID}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setView(tabView)}
                onKeyDown={(event) => handleRovingKeys(event, index, TABS.length, (next) => setView(TABS[next].view))}
                className={cn(
                  "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-mock font-bold transition-colors duration-200 sm:px-3.5 sm:text-ui",
                  isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="hidden size-4 sm:block" />
                {label}
              </button>
            );
          })}
        </div>
        <Caption>
          <CursorIcon className="size-3.5" />
          {HERO.aside}
        </Caption>
      </div>
    </div>
  );
}
