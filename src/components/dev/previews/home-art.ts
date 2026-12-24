// Dev only: the small drawn photos the frames use, as SVG data URIs, so previews show real image tiles without assets.

import type { ReactElement } from "react";
import type { DesignColors as ThemeColors } from "@/lib/design/tokens";
import { useThemeColors } from "@/lib/theme/ThemeContext";

function uri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function lakeArt(c: ThemeColors): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="402" height="302" viewBox="0 0 402 302"><rect width="402" height="302" fill="${c.cyan}"/><circle cx="99" cy="75" r="29" fill="${c.yellow}"/><ellipse cx="90" cy="290" rx="210" ry="140" fill="${c.mint}"/><ellipse cx="340" cy="323" rx="230" ry="140" fill="${c.green}"/></svg>`,
  );
}

export function receiptArt(c: ThemeColors, background: string): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><rect width="72" height="72" fill="${background}"/><rect x="15" y="9" width="42" height="70" rx="3" fill="${c.card}"/><rect x="22" y="17" width="18" height="3" rx="1.5" fill="${c.gray2}"/><rect x="22" y="25" width="28" height="3" rx="1.5" fill="${c.gray3}"/><rect x="22" y="33" width="22" height="3" rx="1.5" fill="${c.gray3}"/><rect x="22" y="41" width="28" height="3" rx="1.5" fill="${c.gray3}"/><rect x="22" y="49" width="15" height="3" rx="1.5" fill="${c.gray2}"/></svg>`,
  );
}

export function espressoArt(c: ThemeColors): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><rect width="72" height="72" fill="${c.brown}"/><circle cx="36" cy="36" r="24" fill="${c.card}"/><circle cx="36" cy="36" r="15" fill="${c.orange}"/></svg>`,
  );
}

export function livingRoomArt(c: ThemeColors): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><rect width="72" height="45" fill="${c.teal}"/><rect y="45" width="72" height="27" fill="${c.brown}"/><rect x="11" y="9" width="24" height="27" rx="3" fill="${c.yellow}"/><rect x="34" y="34" width="34" height="18" rx="5" fill="${c.indigo}"/></svg>`,
  );
}

export function whiteboardArt(c: ThemeColors): string {
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72"><rect width="72" height="72" fill="${c.gray4}"/><rect x="6" y="9" width="56" height="42" rx="3" fill="${c.card}"/><rect x="13" y="17" width="28" height="3" rx="1.5" fill="${c.blue}"/><rect x="13" y="26" width="20" height="3" rx="1.5" fill="${c.red}"/><rect x="13" y="35" width="34" height="3" rx="1.5" fill="${c.blue}"/><rect x="4" y="53" width="60" height="3" rx="1.5" fill="${c.gray2}"/></svg>`,
  );
}

export interface PreviewArt {
  lake: string;
  receipt: string;
  receiptFill: string;
  espresso: string;
  livingRoom: string;
  whiteboard: string;
}

export function useArt(): PreviewArt {
  const c = useThemeColors();
  return {
    lake: lakeArt(c),
    receipt: receiptArt(c, c.gray4),
    receiptFill: receiptArt(c, c.gray3),
    espresso: espressoArt(c),
    livingRoom: livingRoomArt(c),
    whiteboard: whiteboardArt(c),
  };
}

interface WithArtProps {
  render: (art: PreviewArt) => ReactElement;
}

export function WithArt({ render }: WithArtProps): ReactElement {
  return render(useArt());
}
