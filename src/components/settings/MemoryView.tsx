// Memory: the switch and what it does, the remembered facts (tap to edit, long-press for Copy, Edit… and Forget),
// Add a Fact, and Forget All. Turning Memory off keeps the facts.

import React, { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import BookUser from "lucide-react-native/icons/book-user";
import Plus from "lucide-react-native/icons/plus";
import { FactEditorSheet } from "@/components/settings/FactEditorSheet";
import { FactMenu } from "@/components/settings/FactMenu";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/patterns/ConfirmDialog";
import { ListRow } from "@/components/patterns/ListRow";
import { Section } from "@/components/patterns/Section";
import { Switch } from "@/components/ui/Switch";
import { anchorRelativeTo } from "@/lib/geometry/anchorRect";
import { componentLayout } from "@/lib/design/tokens";
import { useSettingsStore } from "@/lib/stores/settings.store";
import { useThemeColors } from "@/lib/theme/ThemeContext";
import type { AnchorRect } from "@/lib/types/geometry";
import type { DbMemoryFact } from "@/lib/db/types";
import { MEMORY_MAX_FACTS } from "@/modules/chat/constants";
import { useMemoryFacts } from "@/modules/settings/hooks/useMemoryFacts";
import { formatFactCount } from "@/modules/settings/lib/settingsSummary";

const FACT_ROW_MIN_HEIGHT = 48;
const MEMORY_FOOTNOTE =
  "Quock remembers a few lasting facts you share and sends them to Ollama Cloud with each message, so replies fit you. Turning Memory off stops that and keeps the facts below.";

interface MenuTarget {
  fact: DbMemoryFact;
  anchor: AnchorRect;
}
// `fact` null is a new fact.
interface EditorTarget {
  fact: DbMemoryFact | null;
}

const SAMPLE_FACT_ANCHOR: AnchorRect = { top: 392, bottom: 440, left: 16, width: 370 };
const SAMPLE_EDITED_FACT = "Prefers short answers, with bullets";

// design: 50-settings.html#Settings · memory
export function MemoryView({ sample }: { sample?: SettingsSample }): React.ReactElement {
  const colors = useThemeColors();
  const isMemoryEnabled = useSettingsStore((s) => s.isMemoryEnabled);
  const setMemoryEnabled = useSettingsStore((s) => s.setMemoryEnabled);
  const memory = useMemoryFacts(sample?.facts);
  const { facts, isFull, save } = memory;
  const rowRefs = useRef<Map<number, View>>(new Map());
  const [menu, setMenu] = useState<MenuTarget | null>(() =>
    sample?.overlay === "fact-menu" && sample.facts?.[2]
      ? { fact: sample.facts[2], anchor: SAMPLE_FACT_ANCHOR }
      : null,
  );
  const [editor, setEditor] = useState<EditorTarget | null>(() =>
    sample?.overlay === "edit-fact" ? { fact: sample.facts?.[2] ?? null } : null,
  );
  const [draft, setDraft] = useState<string>(sample?.overlay === "edit-fact" ? SAMPLE_EDITED_FACT : "");
  const pageRef = useRef<View>(null);
  // Measured against the page the menu is laid out in, so Android's viewport offset cancels out.
  const openMenu = useCallback((fact: DbMemoryFact): void => {
    const page = pageRef.current;
    rowRefs.current.get(fact.id)?.measureInWindow((x, y, width, height) => {
      if (!page) return;
      page.measureInWindow((originX, originY) => {
        setMenu({ fact, anchor: anchorRelativeTo({ x, y, width, height }, { x: originX, y: originY }) });
      });
    });
  }, []);
  const openEditor = useCallback((fact: DbMemoryFact | null): void => {
    setMenu(null);
    setDraft(fact?.content ?? "");
    setEditor({ fact });
  }, []);
  const closeEditor = useCallback((): void => {
    setEditor(null);
  }, []);
  const saveEditor = useCallback((): void => {
    if (editor === null) return;
    void save(editor.fact, draft).then((isSaved) => {
      if (isSaved) setEditor(null);
    });
  }, [draft, editor, save]);
  const factTitle = editor?.fact ? "Edit Fact" : "Add Fact";
  return (
    <SettingsPage
      title="Memory"
      testID="settings-memory"
      overlayOriginRef={pageRef}
      overlays={
        <>
          <FactMenu
            visible={menu !== null}
            content={menu?.fact.content ?? ""}
            anchor={menu?.anchor ?? { top: 0, bottom: 0, left: 0, width: 0 }}
            onClose={(): void => setMenu(null)}
            onCopy={(): void => {
              if (menu) memory.copyFact(menu.fact);
              setMenu(null);
            }}
            onEdit={(): void => openEditor(menu?.fact ?? null)}
            onForget={(): void => {
              if (menu) memory.forget(menu.fact);
              setMenu(null);
            }}
          />
          <FactEditorSheet
            visible={editor !== null}
            title={factTitle}
            value={draft}
            onChangeText={setDraft}
            canSave={draft.trim().length > 0}
            onSave={saveEditor}
            onClose={closeEditor}
          />
          {/* design: 50-settings.html#Settings · forget all */}
          <ConfirmDialog
            isOpen={memory.isForgetAllOpen || sample?.overlay === "forget-all"}
            title={`Forget all ${facts.length} ${facts.length === 1 ? "fact" : "facts"}?`}
            message="Quock won’t use them in replies anymore. This can’t be undone."
            tone="destructive"
            confirmLabel="Forget All"
            onConfirm={memory.confirmForgetAll}
            onCancel={memory.cancelForgetAll}
            testID="forget-all-alert"
          />
        </>
      }
    >
      <Section footer={MEMORY_FOOTNOTE}>
        <ListRow
          icon={BookUser}
          label="Memory"
          trailing={<Switch isOn={isMemoryEnabled} onValueChange={setMemoryEnabled} accessibilityLabel="Memory" />}
        />
      </Section>
      <Section
        label="Remembered facts"
        labelAside={formatFactCount(facts.length, MEMORY_MAX_FACTS)}
        footer="Stored only on this iPhone. Tap a fact to edit it."
      >
        {facts.map((fact) => (
          <View
            key={fact.id}
            ref={(node): void => {
              if (node) rowRefs.current.set(fact.id, node);
              else rowRefs.current.delete(fact.id);
            }}
            collapsable={false}
          >
            <ListRow
              label={fact.content}
              titleLines={2}
              accessory="chevron"
              minHeight={FACT_ROW_MIN_HEIGHT}
              onPress={(): void => openEditor(fact)}
              onLongPress={(): void => openMenu(fact)}
            />
          </View>
        ))}
        {isFull ? null : (
          <ListRow
            leading={<Plus size={20} color={colors.primary} strokeWidth={2.2} />}
            label="Add a Fact"
            tone="accent"
            minHeight={FACT_ROW_MIN_HEIGHT}
            onPress={(): void => openEditor(null)}
            testID="memory-add"
          />
        )}
      </Section>
      {facts.length > 0 ? (
        <Button variant="card" tone="destructive" size="lg" isFullWidth onPress={memory.askForgetAll} testID="memory-forget-all">
          Forget All
        </Button>
      ) : null}
      {isFull ? (
        <Text
          className="font-sans text-footnote text-label-secondary"
          style={{ paddingHorizontal: componentLayout.listSection.insetX }}
        >
          Memory is full: forget a fact to add another.
        </Text>
      ) : null}
    </SettingsPage>
  );
}
