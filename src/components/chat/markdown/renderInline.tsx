// Markdown's inline nodes, drawn as nested Texts so they wrap with the prose around them.

import clsx from "clsx";
import React from "react";
import { openHref } from "@/components/chat/markdown/openHref";
import { Link } from "@/components/ui/Link";
import { Text } from "@/components/ui/Text";
import { nativeText } from "@/lib/design/tokens/type";
import { IS_MAC_BUILD } from "@/lib/device/macBuild";
import { useToast } from "@/lib/hooks/useToast";
import { mathToSegments } from "@/lib/markdown/mathText";
import type { InlineNode } from "@/lib/markdown/parseMarkdown";

interface MarkdownLinkProps {
  href: string;
  children: string;
}
// A component so the fallback renderer can reach the toast: a link that fails to open says so, as on the native path.
function MarkdownLink({ href, children }: MarkdownLinkProps): React.ReactElement {
  const toast = useToast();
  return <Link isInline accessibilityRole="link" onPress={(): void => openHref(href, toast)}>{children}</Link>;
}
// Variables italic, numbers and words upright — the convention every math typesetter follows, done with the font's own
// italic so no glyph is missing on a device.
export function renderMath(latex: string): React.ReactElement[] {
  return mathToSegments(latex).map((segment, index) => (
    <Text key={index} className={clsx(segment.isVariable && "italic")}>
      {segment.text}
    </Text>
  ));
}
// Inline `code` stays inside the parent Text flow as a styled Text — using the View-based <Code/> would break wrapping.
export function renderInline(node: InlineNode, key: number): React.ReactElement {
  switch (node.type) {
    case "text":
      return <Text key={key}>{node.value}</Text>;
    case "bold":
      return (
        <Text key={key} weight="semibold" className={clsx(node.isItalic && "italic")}>
          {node.value}
        </Text>
      );
    case "italic":
      return (
        <Text key={key} className="italic">
          {node.value}
        </Text>
      );
    case "code":
      return (
        // The frame sets inline code as plain 15pt mono, one step under the 17pt prose, with no chip behind it. Its ink is
        // the paragraph's, so a quote keeps its secondary tint. On the Mac its line height is too: one of its own lifts it.
        <Text key={key} {...(IS_MAC_BUILD ? { style: { fontSize: nativeText.codeFontSize } } : { variant: "subhead" })} isMonospaced>
          {node.value}
        </Text>
      );
    case "math":
      return <Text key={key} weight={node.isBold ? "semibold" : undefined}>{renderMath(node.value)}</Text>;
    case "link":
      return <Text key={key} weight={node.isBold ? "semibold" : undefined} className={clsx(node.isItalic && "italic")}><MarkdownLink href={node.href}>{node.value}</MarkdownLink></Text>;
    default:
      return <Text key={key} />;
  }
}
