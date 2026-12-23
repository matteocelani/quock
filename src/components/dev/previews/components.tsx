// Dev only: the Components board, frame by frame, laid out as the board draws it so each part compares side by side.

import clsx from "clsx";
import React, { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import ArrowRight from "lucide-react-native/icons/arrow-right";
import ArrowUp from "lucide-react-native/icons/arrow-up";
import Bell from "lucide-react-native/icons/bell";
import Brain from "lucide-react-native/icons/brain";
import Cloud from "lucide-react-native/icons/cloud";
import Globe from "lucide-react-native/icons/globe";
import Info from "lucide-react-native/icons/info";
import MessagesSquare from "lucide-react-native/icons/messages-square";
import Palette from "lucide-react-native/icons/palette";
import Plus from "lucide-react-native/icons/plus";
import RotateCw from "lucide-react-native/icons/rotate-cw";
import Smartphone from "lucide-react-native/icons/smartphone";
import Sparkles from "lucide-react-native/icons/sparkles";
import SquarePen from "lucide-react-native/icons/square-pen";
import Telescope from "lucide-react-native/icons/telescope";
import X from "lucide-react-native/icons/x";
import { ChatDrawerProfile } from "@/components/chat/ChatDrawerProfile";
import { Skeleton } from "@/components/patterns/Skeleton";
import { StateView } from "@/components/patterns/StateView";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { ReplyNotice } from "@/components/chat/ReplyNotice";
import { ToastCapsule } from "@/components/patterns/Toast";
import { FloatingHeaderView } from "@/components/layout/FloatingHeader";
import { PREVIEW_PROFILE } from "@/components/dev/previews/previewProfile";
import { FamilyCard, SizeChip } from "@/components/models/FamilyCard";
import { ProviderLogo } from "@/components/models/ProviderLogo";
import { UsageMeter } from "@/components/models/UsageMeter";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { CodeBlock } from "@/components/chat/markdown/CodeBlock";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { IconButton } from "@/components/ui/IconButton";
import { ListRow } from "@/components/patterns/ListRow";
import { PillToggle } from "@/components/ui/PillToggle";
import { SearchInput } from "@/components/ui/SearchInput";
import { Section } from "@/components/patterns/Section";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { SheetHeader } from "@/components/layout/SheetHeader";
import { Spinner } from "@/components/ui/Spinner";
import { Switch } from "@/components/ui/Switch";
import { BearTile } from "@/components/ui/Tile";
import { HStack } from "@/components/ui/HStack";
import { Stack } from "@/components/ui/Stack";
import { radius } from "@/lib/design/tokens/foundation";
import { useDevice } from "@/lib/device/DeviceProvider";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import { providerOf } from "@/modules/models/lib/catalog";

const noop = (): void => undefined;

interface BoardProps {
  title: string;
  children: React.ReactNode;
}

interface ItemProps {
  note: string;
  children: React.ReactNode;
  width?: number;
}

interface RaisedProps {
  children: React.ReactNode;
  width?: number;
}

interface DialogProps {
  isStacked: boolean;
}

function Board({ title, children }: BoardProps): React.ReactElement {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerStyle={{ paddingTop: useDevice().insets.top + 8, paddingHorizontal: 16, paddingBottom: 60, gap: 28 }}>
      <Text className="font-sans font-bold text-title-1 text-foreground">{title}</Text>
      {children}
    </ScrollView>
  );
}

function Group({ title, children }: BoardProps): React.ReactElement {
  return (
    <Stack gap={16}>
      <Text className="font-sans font-semibold text-headline text-foreground">{title}</Text>
      <HStack gap={20} align="start" isWrapping>{children}</HStack>
    </Stack>
  );
}

function Item({ note, children, width }: ItemProps): React.ReactElement {
  return (
    <Stack gap={12} align="start" style={{ width }}>
      {children}
      <Text className="font-sans text-footnote text-label-secondary">{note}</Text>
    </Stack>
  );
}

// A raised layer (sheet, drawer) the size the board stages it at.
function Raised({ children, width = 370 }: RaisedProps): React.ReactElement {
  return (
    <Stack gap={14} className="bg-surface-raised overflow-hidden py-4" style={{ width, borderRadius: radius.sheet }}>
      {children}
    </Stack>
  );
}

function Foundations(): React.ReactElement {
  const colors = useThemeColors();
  const roles: [string, string][] = [
    ["--q-bg", colors.background],
    ["--q-surface", colors.card],
    ["--q-fill", colors.fillTertiary],
    ["--q-fill-2", colors.fillSecondary],
    ["--q-sep", colors.separator],
    ["--q-label", colors.foreground],
    ["--q-label-2", colors.labelSecondary],
    ["--q-label-3", colors.labelTertiary],
    ["--q-accent", colors.primary],
    ["--q-danger", colors.destructive],
    ["--q-ok", colors.toggleOn],
    ["surface-raised", colors.surfaceRaised],
    ["surface-raised-card", colors.surfaceRaisedCard],
    ["surface-raised-tile", colors.surfaceRaisedTile],
    ["segmented-selected", colors.segmentedSelected],
    ["--q-live", colors.signatureInk],
  ];
  const ramp = ["large-title", "title-1", "title-2", "title-3", "headline", "body", "callout", "subhead", "footnote", "caption-1", "caption-2"] as const;
  const rampClass: Record<(typeof ramp)[number], string> = {
    "large-title": "text-large-title font-bold",
    "title-1": "text-title-1 font-bold",
    "title-2": "text-title-2 font-bold",
    "title-3": "text-title-3 font-semibold",
    headline: "text-headline font-semibold",
    body: "text-body",
    callout: "text-callout",
    subhead: "text-subhead",
    footnote: "text-footnote",
    "caption-1": "text-caption-1",
    "caption-2": "text-caption-2",
  };
  return (
    <Board title="Foundations">
      <Group title="Color roles">
        {roles.map(([name, color]) => (
          <Stack key={name} gap={8} style={{ width: 106 }}>
            <View className="h-13" style={{ borderRadius: 16, backgroundColor: color, borderWidth: 0.5, borderColor: colors.separator }} />
            <Text className="font-sans font-semibold text-footnote text-foreground">{name}</Text>
          </Stack>
        ))}
      </Group>
      <Group title="Type ramp">
        <Stack gap={10} className="bg-card" style={{ borderRadius: radius.card, padding: 16, width: 370 }}>
          {ramp.map((tier) => (
            <Text key={tier} className={clsx("font-sans text-foreground", rampClass[tier])} numberOfLines={1}>
              {tier}
            </Text>
          ))}
        </Stack>
      </Group>
    </Board>
  );
}

function Header(): React.ReactElement {
  const { insets } = useDevice();
  return (
    <Board title="Header">
      <Group title="Assembled · 402pt">
        {[
          { model: "glm-5.3", isOnDevice: false, isNew: false },
          { model: "qwen3.5:2b", isOnDevice: true, isNew: true },
          { model: null, isOnDevice: false, isNew: true },
        ].map((h) => (
          // The header lays itself out under the safe area, so each stage is that tall and clips the rest.
          <View key={String(h.model)} className="bg-background overflow-hidden" style={{ width: 370, height: insets.top + 56 }}>
            <FloatingHeaderView
              modelName={h.model}
              isOnDevice={h.isOnDevice}
              isNewChat={h.isNew}
              isChatPending={false}
              profile={PREVIEW_PROFILE}
              onOpenChats={noop}
              onOpenModelPicker={noop}
              onMore={noop}
              onNewChat={noop}
            />
          </View>
        ))}
      </Group>
    </Board>
  );
}

function Composer(): React.ReactElement {
  const [isSearchOn, setIsSearchOn] = useState(true);
  return (
    <Board title="Composer">
      <Group title="Parts">
        <Item note="Search · on">
          <PillToggle icon={Globe} label="Search" isOn={isSearchOn} onPress={(): void => setIsSearchOn((v) => !v)} />
        </Item>
        <Item note="Search · off">
          <PillToggle icon={Globe} label="Search" isOn={false} onPress={noop} />
        </Item>
        <Item note="Thinking · on">
          <PillToggle icon={Brain} label="Thinking" isOn onPress={noop} />
        </Item>
        <Item note="q-icon-btn · add">
          <IconButton variant="circle" size="md" icon={Plus} tone="default" accessibilityLabel="Add" />
        </Item>
        <Item note="q-send-off">
          <IconButton variant="circle" size="md" icon={ArrowUp} accessibilityLabel="Send" isDisabled />
        </Item>
      </Group>
    </Board>
  );
}

function ButtonsAndControls(): React.ReactElement {
  const colors = useThemeColors();
  const [isOn, setIsOn] = useState(true);
  const [isOff, setIsOff] = useState(false);
  const [tab, setTab] = useState<"local" | "cloud">("cloud");
  const [theme, setTheme] = useState<"light" | "dark" | "system">("system");
  return (
    <Board title="Buttons and controls">
      <Group title="Buttons · 50pt">
        <Item note="q-btn · default">
          <Button variant="secondary" size="lg">Cancel</Button>
        </Item>
        <Item note="q-btn · with icon">
          <Button variant="secondary" size="lg" icon={Smartphone}>Use a Model on This iPhone</Button>
        </Item>
        <Item note="q-btn-primary · one per view">
          <Button variant="primary" size="lg">Get Started</Button>
        </Item>
        <Item note="q-btn-danger">
          <Button variant="secondary" tone="destructive" size="lg">Delete All Data</Button>
        </Item>
        <Item note="q-btn-primary · full width" width={290}>
          <Button variant="primary" size="lg" isFullWidth>Agree & Sign In</Button>
        </Item>
      </Group>
      <Group title="Small · 34pt, and link">
        <Item note="q-btn-sm · with icon">
          <Button variant="secondary" icon={RotateCw}>Try Again</Button>
        </Item>
        <Item note="q-btn-sm · Continue">
          <Button variant="secondary" icon={ArrowRight}>Continue</Button>
        </Item>
        <Item note="q-btn-sm · toast action">
          <Button variant="secondary">Undo</Button>
        </Item>
        <Item note="q-btn-sm q-btn-primary">
          <Button variant="primary">Use a Model on This iPhone</Button>
        </Item>
        <Item note="q-btn-sm q-btn-danger">
          <Button variant="secondary" tone="destructive">Remove</Button>
        </Item>
        <Item note="q-link · text-subhead">
          <Button variant="plain">Show All Models</Button>
        </Item>
      </Group>
      <Group title="Toggle">
        <Item note="q-toggle · on">
          <Switch isOn={isOn} onValueChange={setIsOn} accessibilityLabel="On" />
        </Item>
        <Item note="q-toggle-off">
          <Switch isOn={isOff} onValueChange={setIsOff} accessibilityLabel="Off" />
        </Item>
      </Group>
      <Group title="Segmented · text only">
        <Item note="q-seg · Local 3 | Cloud 24" width={320}>
          <View style={{ width: 320 }}>
            <SegmentedControl
              options={[
                { value: "local", label: "Local", count: 3 },
                { value: "cloud", label: "Cloud", count: 24 },
              ]}
              value={tab}
              onChange={setTab}
            />
          </View>
        </Item>
        <Item note="q-seg · 3 items" width={320}>
          <View style={{ width: 320 }}>
            <SegmentedControl
              options={[
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
                { value: "system", label: "System" },
              ]}
              value={theme}
              onChange={setTheme}
            />
          </View>
        </Item>
      </Group>
      <Group title="Search fields">
        <Item note="q-search · Local and Cloud together" width={340}>
          <View style={{ width: 340 }}>
            <SearchInput value="" onChangeText={noop} placeholder="Search models" />
          </View>
        </Item>
        <Item note="q-search · drawer" width={270}>
          <View style={{ width: 270 }}>
            <SearchInput value="" onChangeText={noop} placeholder="Search chats and messages" />
          </View>
        </Item>
      </Group>
      <Group title="Progress">
        <Item note="Indeterminate: no fake progress bar">
          <HStack gap={8} style={{ height: 40 }}>
            <Spinner size={18} color={colors.labelSecondary} />
            <Text className="font-sans text-subhead text-label-secondary">Preparing qwen3.5:2b for first use…</Text>
          </HStack>
        </Item>
      </Group>
      <Group title="Chips">
        <Item note="q-chip · downloaded">
          <SizeChip label="0.8b" state="plain" bytesLabel="0.7 GB" />
        </Item>
        <Item note="q-chip-on · in use">
          <SizeChip label="2b" state="selected" bytesLabel="1.6 GB" />
        </Item>
        <Item note="downloading">
          <SizeChip label="e2b" state="downloading" percent={42} />
        </Item>
        <Item note="to download">
          <SizeChip label="4b" state="offer" bytesLabel="3.4 GB" />
        </Item>
      </Group>
    </Board>
  );
}

function SettingsRows(): React.ReactElement {
  const [isNotifying, setIsNotifying] = useState(true);
  return (
    <Board title="Settings rows">
      <Stack gap={4} align="center" style={{ paddingVertical: 8 }}>
        <View style={{ marginBottom: 8 }}>
          <Avatar isRaised size="lg" name="Alex Morgan" />
        </View>
        <Text className="font-sans font-bold text-title-2 text-foreground">Alex Morgan</Text>
        <Text className="font-sans text-subhead text-label-secondary">alex@example.com</Text>
      </Stack>
      <Section label="Chat">
        <ListRow icon={Sparkles} label="Default model" value="glm-5.3" accessory="chevron" onPress={noop} />
        <ListRow icon={Palette} label="Theme" value="System" accessory="chevron" onPress={noop} />
        <ListRow icon={Brain} label="Memory" value="On" accessory="chevron" onPress={noop} />
        <ListRow icon={Telescope} label="Deep Dive" accessory="chevron" onPress={noop} />
      </Section>
      <Section label="Notifications" footer="Get notified when a reply finishes while Quock is in the background.">
        <ListRow
          icon={Bell}
          label="Answer notifications"
          trailing={<Switch isOn={isNotifying} onValueChange={setIsNotifying} accessibilityLabel="Answer notifications" />}
        />
      </Section>
      <Section>
        <ListRow label="Name" value="Alex Morgan" />
        <ListRow label="Email" value="alex@example.com" />
        <ListRow label="Plan" value="Free" />
      </Section>
      <Section footer="Chats on this iPhone are removed with Clear Chats, not with your account.">
        <ListRow label="Manage Account on ollama.com" accessory="external" onPress={noop} />
        <ListRow label="Delete Ollama Account" tone="destructive" accessory="external" onPress={noop} />
      </Section>
      <Section label="Privacy">
        <ListRow icon={Cloud} label="AI data sharing" accessory="chevron" onPress={noop} />
        <ListRow icon={Smartphone} label="Local models" value="2 models · 2.6 GB" accessory="chevron" onPress={noop} />
      </Section>
      <Section>
        <ListRow icon={Info} label="About Quock" accessory="chevron" onPress={noop} />
      </Section>
      <Button variant="card" tone="destructive" size="lg" isFullWidth>Sign Out</Button>
      <Section label="Downloaded" labelAside="41.2 GB free">
        <ListRow label="qwen3.5:2b" value="1.6 GB" />
      </Section>
    </Board>
  );
}

function Models(): React.ReactElement {
  return (
    <Board title="Models">
      <Group title="q-logo">
        <Item note="q-logo · 30"><ProviderLogo provider={providerOf("glm-5.3")} size="sm" /></Item>
        <Item note="q-logo-md · 36"><ProviderLogo provider={providerOf("qwen3.5")} size="md" /></Item>
        <Item note="q-logo-lg · 48"><ProviderLogo provider={providerOf("deepseek-v4.1")} size="lg" /></Item>
        <Item note="q-logo-xl · 52"><ProviderLogo provider={providerOf("kimi-k3.1")} size="xl" /></Item>
        <Item note="q-logo-mono"><ProviderLogo provider={null} size="sm" /></Item>
      </Group>
      <Group title="q-meter">
        {([1, 2, 3, 4] as const).map((tier) => (
          <Item key={tier} note={["Low", "Medium", "High", "Extra High"][tier - 1]}>
            <UsageMeter tier={tier} />
          </Item>
        ))}
      </Group>
      <Group title="Local family · size chips">
        <Raised>
          <View className="px-4">
            <FamilyCard family="qwen3.5" count={2}>
              <HStack gap={6} align="stretch" isWrapping>
                <SizeChip label="0.8b" state="plain" bytesLabel="0.7 GB" />
                <SizeChip label="2b" state="selected" bytesLabel="1.6 GB" />
                <SizeChip label="9b" state="downloading" percent={42} />
              </HStack>
            </FamilyCard>
          </View>
        </Raised>
      </Group>
    </Board>
  );
}

function SheetsAndAlerts(): React.ReactElement {
  const [tab, setTab] = useState<"local" | "cloud">("cloud");
  return (
    <Board title="Sheets and alerts">
      <Group title="q-sheet · leading ×">
        <Raised>
          <SheetHeader title="Model" left={<IconButton variant="circle" icon={X} accessibilityLabel="Close" />} />
          <Stack gap={14} style={{ paddingHorizontal: 16 }}>
            <SegmentedControl
              options={[
                { value: "local", label: "Local", count: 3 },
                { value: "cloud", label: "Cloud", count: 24 },
              ]}
              value={tab}
              onChange={setTab}
            />
            <SearchInput value="" onChangeText={noop} placeholder="Search models" />
          </Stack>
        </Raised>
      </Group>
      <Group title="q-sheet · resizable">
        <Raised>
          <SheetHeader title="Sources" left={<IconButton variant="circle" icon={X} accessibilityLabel="Close" />} />
          <View style={{ paddingHorizontal: 16 }}>
            <Section isRaised>
              <ListRow
                leading={<ProviderLogo provider={null} size="md" />}
                label="Sakura forecast 2027"
                subtitle="jma.go.jp"
                accessory="external"
                onPress={noop}
              />
              <ListRow
                leading={<ProviderLogo provider={null} size="md" />}
                label="Cherry blossom spots in Kyoto"
                subtitle="kyoto.travel"
                accessory="external"
                onPress={noop}
              />
            </Section>
          </View>
        </Raised>
      </Group>
    </Board>
  );
}

function Dialog({ isStacked }: DialogProps): React.ReactElement {
  return (
    <View className="flex-1 bg-background">
      {isStacked ? (
        <ConfirmDialog
          isOpen
          title="Delete the 4.3 GB downloaded so far?"
          titleLines={2}
          message="The download of gemma4:e2b stops."
          confirmLabel="Cancel Download"
          cancelLabel="Keep Downloading"
          tone="destructive"
          actionLayout="stacked"
          onConfirm={noop}
          onCancel={noop}
        />
      ) : (
        <ConfirmDialog
          isOpen
          title="Remove qwen3.5:2b?"
          message="This frees 1.6 GB. You can download it again anytime."
          confirmLabel="Remove"
          tone="destructive"
          onConfirm={noop}
          onCancel={noop}
        />
      )}
    </View>
  );
}

function ToastsAndNotices(): React.ReactElement {
  return (
    <Board title="Toasts and notices">
      <Group title="q-toast · tones">
        <Stack gap={14} style={{ width: 370 }}>
          <ToastCapsule tone="success" title="Chat deleted" actionLabel="Undo" onAction={noop} />
          <ToastCapsule tone="info" title="Camera access is off" description="Allow it in Settings to take photos." actionLabel="Open Settings" onAction={noop} />
          <ToastCapsule tone="warning" title="Document trimmed" description="Too much text to send in full; the newest parts were kept." />
          <ToastCapsule tone="error" title="Couldn't send." description="Check your connection. Your text is back in the composer." actionLabel="Try Again" onAction={noop} />
        </Stack>
      </Group>
      <Group title="q-notice · in a reply">
        <Stack gap={14} style={{ width: 350 }}>
          <ReplyNotice code="network" handlers={{ tryAgain: noop }} />
          <ReplyNotice code="tooLong" model="glm-5.3" handlers={{ branch: noop, newChat: noop }} />
          <ReplyNotice code="rateLimited" canUseOnDevice handlers={{ useOnDevice: noop, tryAgain: noop }} />
        </Stack>
      </Group>
      <Group title="Empty and error template">
        <View className="bg-card" style={{ width: 340, height: 420, borderRadius: 28 }}>
          <StateView layout="screen" icon={MessagesSquare} title="This chat isn't available" message="It may have been deleted on this iPhone." actions={[{ label: "New Chat", onPress: noop }]} />
        </View>
      </Group>
    </Board>
  );
}

function Conversation(): React.ReactElement {
  return (
    <Board title="Conversation">
      <Group title="Turn">
        <View style={{ width: 370 }}>
          <MessageBubble role="user">
            <Text className="font-sans text-body text-foreground">When do the cherry blossoms peak in Kyoto?</Text>
          </MessageBubble>
        </View>
        <View style={{ width: 370 }}>
          <MessageBubble role="user" isEditing>
            <Text className="font-sans text-body text-foreground">When do the cherry blossoms peak?</Text>
          </MessageBubble>
        </View>
      </Group>
      <Group title="Blocks">
        <View style={{ width: 370 }}>
          <CodeBlock lang="python">{"# cost of leaving the lease early, by month\npenalty = min(rent * 2, remaining_months * rent)\nprint(penalty)"}</CodeBlock>
        </View>
      </Group>
    </Board>
  );
}

function Drawer(): React.ReactElement {
  return (
    <Board title="Drawer">
      <Group title="States">
        <View className="bg-surface-raised" style={{ width: 300, height: 300, borderRadius: radius.sheet }}>
          <Skeleton shape="chatList" />
        </View>
        <View className="bg-surface-raised" style={{ width: 300, height: 300, borderRadius: radius.sheet }}>
          <StateView
            layout="drawer"
            icon={MessagesSquare}
            message="Chats you start show up here."
            actions={[{ label: "New Chat", onPress: noop, icon: SquarePen }]}
          />
        </View>
      </Group>
      <Group title="Profile row">
        <View className="bg-surface-raised" style={{ width: 300 }}>
          <ChatDrawerProfile name="Alex Morgan" avatarUri={undefined} plan="free" onPress={noop} />
        </View>
      </Group>
      <Group title="Tiles">
        <BearTile />
        <BearTile size="sm" />
      </Group>
    </Board>
  );
}

export const previews: Record<string, () => React.ReactElement> = {
  "Components · Foundations": () => <Foundations />,
  "Components · Header": () => <Header />,
  "Components · Composer": () => <Composer />,
  "Components · Buttons and controls": () => <ButtonsAndControls />,
  "Components · Settings rows": () => <SettingsRows />,
  "Components · Models": () => <Models />,
  "Components · Sheets and alerts": () => <SheetsAndAlerts />,
  "Components · Sheets and alerts / alert": () => <Dialog isStacked={false} />,
  "Components · Sheets and alerts / stacked": () => <Dialog isStacked />,
  "Components · Toasts and notices": () => <ToastsAndNotices />,
  "Components · Conversation": () => <Conversation />,
  "Components · Drawer": () => <Drawer />,
};
