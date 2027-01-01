// The Mac kit: expands the <kit-mac-*> tags of design/v2/*.mac.html into the markup that v2/mac.css styles.
// What each tag draws and the attributes it takes are in design/README.md › Mac; an unknown tag or attribute stops the build.

const icon = (name, size, stroke = 2) => `<i data-lucide="${name}" data-size="${size}" data-stroke="${stroke}"></i>`;
const tag = (className, id, content, style) =>
  `<div class="${className}"${id ? ` id="${id}"` : ""}${style ? ` style="${style}"` : ""}>${content}</div>`;
const text = (content, className = "", style = "") =>
  `<span${className ? ` class="${className}"` : ""} style="white-space: nowrap${style ? `; ${style}` : ""}">${content}</span>`;
const list = (value) => (value ? value.split("|") : []);
// A line between rows: a layer of this name, 1 high here, that build.cjs makes half a point high.
const hairline = (edge) => `<div class="qm-hairline" id="Hairline" style="${edge}: 0"></div>`;
// The glyphs of the toolbars as the system draws them, where lucide has another shape.
const SYSTEM_GLYPHS = {
  share: `<path d="M9.1 8.6 H8 A2.4 2.4 0 0 0 5.6 11 V17.5 A2.4 2.4 0 0 0 8 19.9 H16.5 A2.4 2.4 0 0 0 18.9 17.5 V11 A2.4 2.4 0 0 0 16.5 8.6 H15.4 M12.25 14 V3.2 M9.3 6.1 L12.25 3.1 L15.2 6.1"/>`,
  compose: `<path d="M14.6 5.6 H7.9 A2.8 2.8 0 0 0 5.1 8.4 V16.1 A2.8 2.8 0 0 0 7.9 18.9 H15.6 A2.8 2.8 0 0 0 18.4 16.1 V9.2 M10.6 13.4 L18.4 5.6 M20 4.1 L20.1 4"/>`,
  sidebar: `<path d="M5.9 4.6 H18.6 A2.8 2.8 0 0 1 21.4 7.4 V16.1 A2.8 2.8 0 0 1 18.6 18.9 H5.9 A2.8 2.8 0 0 1 3.1 16.1 V7.4 A2.8 2.8 0 0 1 5.9 4.6 M9.6 4.6 V18.9"/><path d="M5.2 7.7 H7.6 M5.2 10 H7.6 M5.2 12.3 H7.6" stroke-width="1"/>`,
  account: `<circle cx="11.75" cy="11.75" r="7.6"/><circle cx="11.75" cy="9.6" r="2.7" fill="currentColor" stroke="none"/><path d="M6.6 16.6 C7.4 14.6 9.4 13.5 11.75 13.5 C14.1 13.5 16.1 14.6 16.9 16.6 C15.6 18.1 13.8 18.9 11.75 18.9 C9.7 18.9 7.9 18.1 6.6 16.6 Z" fill="currentColor" stroke="none"/>`,
  gear: `<path d="M9.92 4.37 L10.43 2.04 L13.57 2.04 L14.08 4.37 L16.21 5.21 L18.31 3.91 L20.52 6.01 L19.15 8.00 L20.04 10.03 L22.48 10.51 L22.48 13.49 L20.04 13.97 L19.15 16.00 L20.52 17.99 L18.31 20.09 L16.21 18.79 L14.08 19.63 L13.57 21.96 L10.43 21.96 L9.92 19.63 L7.79 18.79 L5.69 20.09 L3.48 17.99 L4.85 16.00 L3.96 13.97 L1.52 13.49 L1.52 10.51 L3.96 10.03 L4.85 8.00 L3.48 6.01 L5.69 3.91 L7.79 5.21 Z"/><circle cx="12" cy="12" r="3.5"/>`,
  hand: `<path d="M4.2 14.4 V7.7 A1.6 1.6 0 0 1 7.4 7.7 V11.8 M7.4 11.8 V4.6 A1.6 1.6 0 0 1 10.6 4.6 V11.2 M10.6 4.6 V3.8 A1.6 1.6 0 0 1 13.8 3.8 V11.2 M13.8 5.6 A1.6 1.6 0 0 1 17 5.6 V14.4 L18 11.7 C18.5 10.4 20.5 10.8 20.2 12.4 C20 13.6 19.2 15.8 18.3 18 C17.2 20.8 15.2 22 12.1 22 C7.2 22 4.2 19.2 4.2 14.4"/>`,
  chip: `<rect x="5.6" y="5.6" width="12.8" height="12.8" rx="1.8"/><rect x="9" y="9" width="6" height="6" rx="0.6"/><path d="M8.8 2.8 V5.6 M12 2.8 V5.6 M15.2 2.8 V5.6 M8.8 18.4 V21.2 M12 18.4 V21.2 M15.2 18.4 V21.2 M2.8 8.8 H5.6 M2.8 12 H5.6 M2.8 15.2 H5.6 M18.4 8.8 H21.2 M18.4 12 H21.2 M18.4 15.2 H21.2"/>`,
  mind: `<path d="M7.3 21 V20.2 C7.3 19.5 6.9 19.1 6.2 19.1 H5.5 C4.7 19.1 4.3 18.6 4.3 17.9 V15.4 L3.2 14.7 C2.8 14.4 2.7 14 2.9 13.6 L4.3 10.6 C4.3 5.6 7.9 2.2 12.6 2.2 C17.4 2.2 20.6 5.4 20.6 9.8 C20.6 13 19.4 14.6 18.3 16.6 C17.8 17.5 17.7 18.2 17.7 19.2 V20.8 C17.7 21.8 17 22.4 16 22.4 H8.7 C7.8 22.4 7.3 21.9 7.3 21 Z"/><path d="M13 13.1 C12.4 12.1 11.2 11.9 10 12 C8.2 12.1 7 11.1 7.2 9.6 C6.9 8 7.9 6.9 9.2 6.8 C10 5.2 12 4.7 13.4 5.5 C15.2 5.1 16.8 6.2 17 7.8 C18.1 8.9 18 10.7 16.8 11.6 C16.8 13 15.6 13.6 14.8 13.1 M9.4 9.4 C10.2 8.5 11.6 8.6 12 9.6 M11.6 5.6 C11.4 6.7 12.2 7.5 13.3 7.3 M17 8 C15.8 7.7 14.7 8.5 14.9 9.7 C15 10.8 14.2 11.4 13.2 11" stroke-width="1.1"/>`,
  text: `<path d="M3.5 18.4 L7.9 6.6 H8.3 L12.7 18.4 M5 14.4 H11.2 M15.4 3.5 H20.1 M15.4 21 H20.1 M17.75 3.5 V21"/>`,
};
const systemGlyph = (name, stroke = 1.3) => `<svg id="icon/${name}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${SYSTEM_GLYPHS[name]}</svg>`;
const GROW = `<div class="flex-1"></div>`;

// The sidebar's chats, the same in every frame: a state is given by naming the chat it applies to.
const CHATS = [
  ["Pinned", ["Weekly meal plan for two", "Notes for the team retro"]],
  ["Today", ["Ball and bat puzzle", "Regex for invoice numbers", "Kyoto in April"]],
  ["Yesterday", ["Explain the CAP theorem", "Cover letter, second draft", "Best way to cook rice"]],
  ["Previous 7 days", ["Swift concurrency questions", "Budget spreadsheet formulas", "Bike chain keeps slipping", "Names for a small bakery"]],
  ["Older", ["Reading list on typography", "Sourdough starter schedule", "Learn Bézier curves"]],
];
// The chats of the App Store slides and posters (`chats="store"`), the same people as on the iPhone's.
const STORE_CHATS = [
  ["Pinned", ["Questions for my doctor", "Savings plan for the house"]],
  ["Today", ["Ask my boss for a raise", "Why can’t I sleep lately?"]],
  ["Yesterday", ["Letter to my landlord", "How do I say sorry to Sam?"]],
  ["Previous 7 days", ["Compare two job offers", "Help with my tax return", "Names for the baby", "What to ask a therapist"]],
  ["Older", ["Cover letter, second try", "Birthday speech for Dad"]],
];
// Where a reply comes from: the glyph beside the model's name.
const WHERE = { mac: "laptop", cloud: "cloud", apple: "sparkles", none: null };
// name, glyph, and where the system puts its tab in a window 560 wide: leading edge and width.
const PANES = [
  ["General", systemGlyph("gear", 1.5), 130, 55],
  ["Ollama", systemGlyph("chip", 1.5), 185.5, 55.5],
  ["Memory", systemGlyph("mind", 1.5), 241.5, 55],
  ["Text Actions", systemGlyph("text", 1.3), 297.5, 77],
  ["Privacy", systemGlyph("hand", 1.5), 375.5, 55],
];
const MENUS = ["File", "Edit", "View", "Chat", "Model", "Window", "Help"];
const FINDER_MENUS = ["File", "Edit", "View", "Go", "Window", "Help"];
const COLUMNS = {
  local: [["Name", "name"], ["Parameters", "params"], ["Quantization", "quant"], ["Size", "size"], ["Memory", "memory"]],
  cloud: [["Name", "name"], ["Good For", "good"], ["Images", "images"], ["Context", "context"], ["Usage", "usage"]],
};
const USAGE = ["Low", "Medium", "High", "Extra High"];
const I_BEAM = "M1 1 C3 1 4.5 1.6 4.5 3 C4.5 1.6 6 1 8 1 M4.5 3 V15 M1 17 C3 17 4.5 16.4 4.5 15 C4.5 16.4 6 17 8 17";
const POINTERS = {
  arrow: `<svg width="13" height="19" viewBox="0 0 14 21"><path d="M1 1 L1 16.5 L4.6 13.2 L7.3 19.6 L9.9 18.5 L7.3 12.3 L12.2 12.3 Z" fill="#000000" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round"/></svg>`,
  text: `<svg width="11" height="20" viewBox="-1 -1 11 20"><path d="${I_BEAM}" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/><path d="${I_BEAM}" fill="none" stroke="#000000" stroke-width="1.2" stroke-linecap="round"/></svg>`,
};

// "Cancel" is a plain button, "*Download" the default one, "!Delete" destructive, "-Resume" disabled.
const BUTTON_KINDS = { "*": "primary", "!": "danger", "-": "off" };
function button(label, size) {
  const kind = BUTTON_KINDS[label[0]];
  const name = kind ? label.slice(1) : label;
  return tag(`qm-btn${size === "lg" ? " qm-btn-lg" : ""}${kind ? ` qm-btn-${kind}` : ""}`, name, `<span>${name}</span>`);
}
const buttons = (value, size) => list(value).map((label) => button(label, size)).join("");

// `held` is a window with an alert in front: only Close waits for the answer.
function lights(isCloseOnly, isBehind, isHeld) {
  const light = (id, color, isOff) =>
    tag(`qm-light${isOff ? (isHeld ? " qm-light-held" : " qm-light-off") : ""}`, id, "", isOff ? "" : `background: var(--qm-${color}); border-color: var(--qm-${color}-rim)`);
  return tag("qm-lights", "Window controls",
    light("Close", "close", isBehind || isHeld) + light("Minimize", "minimize", isCloseOnly) + light("Zoom", "zoom", isCloseOnly));
}

// On the sidebar's panel the button is bare; with the sidebar hidden it stands in a glass of its own.
const sidebarToggle = (isHidden) => tag(`qm-toggle-sidebar${isHidden ? " qm-glass" : ""}`, "Show or hide sidebar", systemGlyph("sidebar"));

function row({ title, snippet, state = "" }) {
  const states = new Set(state.split(" ").filter(Boolean));
  const isFocused = states.has("focused");
  const background = ["focused", "selected", "hover"].find((name) => states.has(name));
  const dot = states.has("unread")
    ? tag("qm-dot", "Unread", "", `background: var(--q-${isFocused ? "on-accent" : "accent"})`)
    : states.has("answering")
      ? tag("flex-row items-center", "Answering · animated",
        [1, 0.6, 0.3].map((opacity) => `<div style="width: 4px; height: 4px; border-radius: 999px; background: var(--q-live); opacity: ${opacity}"></div>`).join(""), "gap: 2px")
      : "";
  const name = states.has("rename")
    ? tag("qm-rename", "Title field", `<div class="qm-focus" style="border-radius: 8px"></div>` + tag("", "Selected text", `<div class="qm-text-selection"></div>${text(title)}`))
    : text(title, `qm-row-title${states.has("unread") ? " font-semibold" : ""}`);
  // "…back from *Kyoto* on Sunday": the match is a semibold run of its own.
  const runs = (snippet ?? "").split("*").map((run, i) =>
    `<span class="text-subhead${i % 2 ? " font-semibold" : ""}" style="white-space: pre${isFocused ? "" : "; color: var(--q-label-2)"}">${run.replace(/^ | $/g, "&nbsp;")}</span>`).join("");
  const body = snippet
    ? tag("flex-1", "", name + tag("flex-row", "Snippet", runs, "overflow: hidden"), "gap: 2px")
    : name;
  return tag(`qm-row${snippet ? " qm-row-tall" : ""}${background ? ` qm-${background}` : ""}`, `Row · ${title}`,
    body + (dot ? tag("qm-row-slot", "", dot) : "") + (states.has("target") ? `<div class="qm-row-target" id="Menu target"></div>` : ""));
}

const section = (label) => text(label, "qm-section");

function status({ text: words, action, spinner, stack, glyph = "circle-alert" }) {
  if (stack === "true")
    return tag("qm-status qm-status-tall", "Ollama status",
      `<div>${icon(glyph, 14)}</div>` + tag("flex-1", "", text(words) + text(action, "qm-link"), "gap: 2px"));
  return tag("qm-status", "Ollama status",
    `<div>${icon(spinner === "true" ? "loader" : glyph, 14)}</div>${text(words, "flex-1")}${action ? text(action, "qm-link") : ""}`);
}

function sidebar(a, content) {
  const named = (key, title) => list(a[key]).includes(title);
  const stateOf = (title) =>
    [["focused", "focus"], ["selected", "selected"], ["hover", "hover"], ["unread", "unread"], ["answering", "answering"], ["target", "target"], ["rename", "rename"]]
      .filter(([, key]) => named(key, title)).map(([state]) => state).join(" ");
  // Today starts with a chat that is not in the list, then with the ones being answered.
  const withNewest = (label, titles) =>
    label === "Today" ? [...list(a.newest), ...titles.filter((title) => named("answering", title)), ...titles.filter((title) => !named("answering", title))] : titles;
  const chats = (a.chats === "store" ? STORE_CHATS : CHATS).map(([label, titles]) => section(label) + withNewest(label, titles).filter((title) => !named("without", title)).map((title) => row({ title, state: stateOf(title) })).join("")).join("");
  const field = a.query === undefined
    ? text("Search", "flex-1 text-label-secondary")
    : `<span class="text-foreground" style="white-space: nowrap">${a.query}</span><div class="qm-caret" style="position: relative; top: 0; height: 15px; margin-left: -5px"></div>${GROW}<div>${icon("circle-x", 13)}</div><div class="qm-focus"></div>`;
  return tag(`qm-sidebar${a.over === "true" ? " qm-sidebar-over" : ""}`, "Sidebar",
    (a.toggle === "none" ? "" : sidebarToggle(false)) +
    tag("qm-search", "Search", `<div>${icon("search", 13, 2.2)}</div>${field}`) +
    tag("flex-1", "Chats", content.trim() || chats, `overflow: hidden; margin-bottom: ${a.over === "true" ? 0 : 8}px`) +
    (a.status ? tag("qm-sidebar-foot", "Foot", hairline("top") + status({ text: a.status, action: a.action, spinner: a.spinner })) : "") +
    (a.over === "true" ? "" : `<div class="qm-sidebar-rim" id="Rim"></div>`));
}

// The account, in a glass circle of its own: the first letter of its name, or a person when nobody is signed in.
function profile(value = "") {
  const states = new Set(value.split(" ").filter(Boolean));
  const face = states.has("signed-out") ? systemGlyph("account") : tag("qm-profile", "Letter", "<span>A</span>");
  return tag(`qm-glass qm-glass-round${states.has("signed-out") ? "" : " qm-glass-letter"}${states.has("open") ? " qm-glass-open" : ""}`,
    `Profile${states.has("signed-out") ? " · signed out" : ""}${states.has("open") ? " · menu open" : ""}`, face);
}

// The chat window's toolbar, the same in every state; `actions="models"` is the Models window's. With a sheet or an
// alert in front (`held`) the app dims what it holds. Over a sheet's scrim it goes in a layer of its own, `.qm-content.qm-held`.
function toolbar(a) {
  const isHidden = a.sidebar === "hidden";
  const isModels = a.actions === "models";
  const isHeld = a.held === "true";
  const isAddOff = a.add === "off" || isHeld;
  const isShareOff = a.share === "off" || isHeld;
  const segment = (label, isOn) => tag(`qm-seg-item${isOn ? " qm-seg-on" : ""}`, label, `<span>${label}</span>`);
  const tools = isModels
    ? tag(`qm-seg${isHeld ? " qm-tool-off" : ""}`, "Models shown", segment("On This Mac", a.tab !== "cloud") + segment("Ollama Cloud", a.tab === "cloud")) +
      tag(`qm-glass qm-glass-round${isAddOff ? " qm-tool-off" : ""}`, `Add model${isAddOff ? " · disabled" : ""}`, icon("plus", 18, 1.9))
    : tag("qm-glass qm-glass-pair", "Share · New chat",
      tag(`qm-tool${isShareOff ? " qm-tool-off" : ""}`, `Share${isShareOff ? " · disabled" : ""}`, systemGlyph("share")) +
      tag(`qm-tool${isHeld ? " qm-tool-off" : ""}`, `New chat${isHeld ? " · disabled" : ""}`, systemGlyph("compose"))) +
      profile(a.profile);
  return (isModels || isHeld ? "" : `<div class="qm-edge-top" id="Toolbar edge"></div>`) +
    (isHidden ? sidebarToggle(true) : isHeld && !isModels ? tag("qm-toggle-sidebar qm-toggle-held", "Show or hide sidebar", systemGlyph("sidebar")) : "") +
    text(a.title, `qm-title${isHidden ? " qm-title-hidden" : a.sidebar === "over" ? " qm-title-over" : ""}`) +
    tag("qm-tools", "Toolbar", tools);
}

// Stands on the aura, so the greeting and its light move together when the window changes.
function hero({ title = "Good morning, Alex", sub = "What can I help with?" }) {
  return tag("qm-hero", "Greeting",
    tag("qm-bear", "Bear", `<kit-aura size="200" left="-72" top="-72"></kit-aura>` + tag("qm-bear-tile", "Bear tile", `<i data-asset="Quock" data-size="32"></i>`)) +
    text(title, "text-title-1 font-semibold") +
    text(sub, "text-body text-label-secondary", "margin-top: 4px"));
}

const notice = ({ glyph = "circle-alert", title, detail, actions, stack }) => {
  const isStacked = stack === "true";
  const row = tag("flex-row", "", buttons(actions), `gap: 8px${isStacked ? "; margin-top: 8px" : ""}`);
  return tag(`qm-notice${isStacked ? " qm-notice-stack" : ""}`, "Notice",
    `<div style="color: var(--q-label-2)">${icon(glyph, 16)}</div>` +
    tag("flex-1", "", (title ? text(title, "text-headline font-semibold") : "") + (detail ? `<span class="text-callout${title ? " text-label-secondary" : ""}">${detail}</span>` : "") + (isStacked ? row : ""), "gap: 2px") +
    (isStacked ? "" : row));
};

function toast({ title, detail, action, glyph = "circle-check" }) {
  return tag("qm-toast", "Toast",
    `<div style="color: var(--q-label-2)">${icon(glyph, 15)}</div>${text(title, "font-medium")}` +
    (detail ? text(detail, "text-label-secondary") : "") + (action ? text(action, "qm-link") : ""));
}

function composer(a, content) {
  const isNarrow = a.narrow === "true";
  const toggle = (name, glyph, label, isOn, chevron) =>
    tag(`qm-pill${isOn ? " qm-pill-on" : ""}${a.pressed === name.toLowerCase() ? " qm-hover" : ""}`, `${name} · ${isOn ? "on" : "off"}`,
      `<div>${icon(glyph, 14)}</div>${isNarrow ? "" : `<span>${label}</span>`}${chevron ? `<div>${icon("chevron-down", 9, 2.6)}</div>` : ""}`);
  const thinking = a.thinking ?? "auto";
  const isSet = thinking !== "auto";
  const where = WHERE[a.where ?? "mac"];
  const hasCaret = a.caret !== "off";
  const lines = list(a.text);
  const caret = hasCaret ? `<div class="qm-caret" id="Caret" style="${lines.length ? "right: -2px" : "left: 0"}"></div>` : "";
  const words = a.drop === "true"
    ? tag("flex-row items-center", "Drop to attach", `<div>${icon("paperclip", 15, 2)}</div>${text("Drop to attach", "font-medium")}`, "gap: 6px; color: var(--q-accent)")
    : lines.length
    ? lines.map((line, i) => `<div class="flex-row"><div>${text(line)}${i === lines.length - 1 ? caret : ""}</div></div>`).join("")
    : `<div class="flex-row"><div>${text("Ask anything", "q-placeholder")}${caret}</div></div>`;
  const send = a.send === "stop"
    ? tag("qm-round qm-send", "Stop", `<div class="qm-stop"></div>`)
    : tag(`qm-round qm-send${a.send === "on" ? "" : " qm-send-off"}`, `Send${a.send === "on" ? "" : " · disabled"}`, icon("arrow-up", 15, 2.4));
  const bar =
    tag("qm-round", "Attach", icon("plus", 15, 2.2)) +
    (a.search === "none" ? "" : toggle("Search", "globe", "Search", a.search === "on")) +
    (thinking === "none" ? "" : toggle("Thinking", "brain", isSet ? `Thinking: ${thinking}` : "Thinking", isSet, true)) +
    GROW +
    tag(`qm-pill qm-pill-model${a.pressed === "model" ? " qm-hover" : ""}`, "Model",
      (where ? `<div style="color: var(--q-label-2)">${icon(where, 14)}</div>` : "") + text(a.model) + `<div style="color: var(--q-label-2)">${icon("chevrons-up-down", 10, 2.6)}</div>`) +
    send;
  return tag("qm-dock", "Composer area",
    (a.jump === "true" ? tag("qm-glass qm-glass-round self-center", "Jump to latest", icon("arrow-down", 15), "width: 32px; height: 32px") : "") +
    (a.toast ? toast({ title: a.toast, detail: a["toast-detail"], action: a["toast-action"], glyph: a["toast-glyph"] }) : "") +
    (a.notice ? tag("qm-column", "", notice({ detail: a.notice, actions: a["notice-actions"] })) : "") +
    tag("qm-column", "", tag("qm-composer", "Composer", content.trim() + tag("qm-composer-text", "Text", words) + tag("qm-composer-bar", "Bar", bar) + (a.drop === "true" ? `<div class="qm-drop" id="Drop ring"></div>` : ""))) +
    (a.note === "true" ? text("Quock can make mistakes. Check important info.", "qm-note text-subhead text-label-secondary") : ""));
}

// An attachment in the composer: a picture when the tag holds one, else a file with its name and one line under it.
function chip(a, content) {
  const isPicture = content.trim() !== "";
  const remove = a.hover === "true" ? tag("qm-chip-remove", "Remove", icon("x", 10, 3)) : "";
  const ink = a.error ? "var(--q-danger)" : "var(--q-label-2)";
  const file = `<div style="color: ${ink}">${icon(a.error ? "circle-alert" : a.glyph ?? "file-text", 18, 1.8)}</div>` +
    tag("", "", text(a.name, "text-callout font-medium") + text(a.error ?? a.detail ?? "", "text-subhead", `color: ${ink}`), "gap: 1px");
  return tag(`qm-chip${isPicture ? " qm-chip-picture" : ""}${a.error ? " qm-chip-error" : ""}`, `Attachment · ${a.name}`,
    (isPicture ? tag("qm-chip-image", "Picture", content) : file) + remove);
}

// A step of the model's thinking on its rail: a check, or a dot in the live colour while it runs. Text inside it is unfolded.
function step(a, content) {
  const isLive = a.state === "live";
  const isOpen = content.trim() !== "";
  const mark = isLive
    ? `<div class="qm-dot" id="Running · animated" style="background: var(--q-live)"></div>`
    : icon("check", 11, 2.8);
  return tag("qm-step", `Step · ${a.title}`,
    tag("qm-step-rail", "", tag("qm-step-mark", isLive ? "Running" : "Done", mark) + (a.last === "true" ? "" : `<div class="qm-step-line" id="Rail"></div>`)) +
    tag("flex-1", "",
      tag("qm-step-head", "", text(a.title, "font-medium text-foreground") + (a.time ? text(a.time) : "") + `<div>${icon(isOpen ? "chevron-down" : "chevron-right", 9, 2.8)}</div>`) +
      (isOpen ? tag("qm-step-text", "Text", content.trim()) : "")));
}

function actions(a) {
  const isUser = a.for === "user";
  const names = isUser ? [["Copy", "copy"], ["Edit", "pencil"]] : [["Copy", "copy"], ["Retry", "rotate-cw"], ["Branch", "git-branch"], ["Share", "share"]].filter(([name]) => name !== "Retry" || a.retry !== "off");
  const pager = a.versions
    ? tag("qm-meta", "Versions", `<div>${icon("chevron-left", 12)}</div><span>${a.versions}</span><div>${icon("chevron-right", 12)}</div>`, "align-self: center; margin: 0 6px")
    : "";
  return tag(`qm-actions${isUser ? " qm-actions-user" : ""}`, isUser ? "Message actions" : "Reply actions",
    pager + names.map(([name, glyph]) => tag(`qm-action${a.hover === name ? " qm-hover" : ""}`, name, icon(glyph, 14, 1.9))).join(""));
}

// Keys stand in two columns, the modifiers and the key. Inter draws Control as a small caret and has no globe or microphone,
// so those signs are icons.
const KEY_ICONS = { "⌃": ["chevron-up", 11, 2.2], "🌐": ["globe", 11, 2], "🎤": ["mic", 12, 2] };
const keySign = (sign) => (KEY_ICONS[sign] ? `<div>${icon(...KEY_ICONS[sign])}</div>` : text(sign));
const keys = (value, style) => {
  const signs = value.match(/[a-z]{2,}|./giu);
  const key = signs.pop();
  const isIconFirst = signs[0] in KEY_ICONS;
  return tag("flex-row items-center", "Keys",
    (isIconFirst ? keySign(signs[0]) : "") + text(signs.slice(isIconFirst ? 1 : 0).join("")) + tag("qm-menu-key", "", keySign(key), key.length > 2 ? "width: auto" : ""), style);
};

function menuItem(a) {
  const [isOn, isOff] = ["on", "off"].map((state) => a.state === state);
  const quiet = isOn ? "inherit" : isOff ? "var(--qm-menu-quiet)" : "var(--q-label-2)";
  const ink = isOn ? "var(--q-on-accent)" : isOff ? "var(--qm-menu-quiet)" : "";
  return tag(`qm-menu-item${a.sub ? " qm-menu-item-tall" : ""}`, a.label,
    (a.column === "none" ? tag("", "", a.glyph ? icon(a.glyph, 14, 2) : "", `width: ${a.glyph ? 31 : 5}px${a.glyph ? "; padding-left: 9px" : ""}`) : tag("qm-menu-check", "", a.check === "true" ? icon("check", 13, 2.6) : "", "padding-left: 3px")) +
    tag("flex-1", "", text(a.label) + (a.sub ? text(a.sub, "text-subhead", `color: ${quiet}`) : ""), "gap: 1px") +
    (a.key ? keys(a.key, `margin-left: 24px; color: ${isOn ? quiet : "var(--qm-menu-quiet)"}`) : "") +
    (a.submenu === "true" ? `<div style="margin-left: 16px; color: ${quiet}">${icon("chevron-right", 12, 2.4)}</div>` : ""),
    [isOn && "background: var(--q-accent)", a.state === "open" && "background: var(--color-mac-selection)", ink && `color: ${ink}`].filter(Boolean).join("; "));
}

// As macOS draws an alert that has no icon: the title, the text 10 under it and the buttons 16 under both.
const alert = (a) =>
  tag("qm-alert", "Alert",
    `<span class="qm-alert-title">${a.title}</span>${a.message ? `<span style="margin-top: 10px">${a.message}</span>` : ""}` +
    tag(`qm-alert-buttons${a.stack === "true" ? " qm-alert-stack" : ""}`, "Buttons", buttons(a.buttons, "lg")), a.style);

function popover(a, content) {
  const up = "M0 10 C5 10 9 1 12 1 C15 1 19 10 24 10 Z";
  const down = "M0 0 C5 0 9 9 12 9 C15 9 19 0 24 0 Z";
  const arrow = a.arrow
    ? `<div class="qm-popover-arrow" id="Arrow" style="${a.arrow}: -10px${a["arrow-at"] ? `; left: ${a["arrow-at"]}px` : ""}"><svg width="24" height="10" viewBox="0 0 24 10"><path d="${a.arrow === "top" ? up : down}" fill="currentColor"/></svg></div>`
    : "";
  return tag("qm-popover", "Popover", arrow + tag("qm-popover-body", "Body", content), a.style);
}

function table(a, content) {
  const head = COLUMNS[a.view ?? "local"].map(([label, key]) =>
    tag(`qm-col qm-col-${key}`, label, `<span>${label}</span>${(a.sort ?? "Name") === label ? `<div>${icon(a.order === "down" ? "chevron-down" : "chevron-up", 10, 2.8)}</div>` : ""}`)).join("");
  return tag("qm-table", "Models table",
    tag("qm-table-head", "Table head", head + tag("qm-col-action", "", "") + hairline("bottom")) + tag("", "Rows", content, "padding-top: 4px"));
}

// The maker's logo; `monogram` for a maker without one, `glyph` for what has no maker.
function makerMark(a, ink = "var(--q-label-2)") {
  if (a.monogram) return tag("qm-monogram", "Maker", `<span>${a.monogram}</span>`);
  return a.glyph ? `<div style="color: ${ink}">${icon(a.glyph, 16, 1.9)}</div>` : `<div><i data-asset="providers/${a.mark}" data-size="16"></i></div>`;
}

function model(a) {
  const isFocused = a.state === "focused";
  const badge = (label) => tag("qm-tag", label, `<span>${label}</span>`, isFocused ? "color: var(--q-on-accent); background: transparent; border: 1px solid var(--q-on-accent)" : "");
  const ownMark = makerMark(a, isFocused ? "var(--q-on-accent)" : "var(--q-label-2)");
  // On the accent a logo keeps its colours on a small white plate.
  const mark = isFocused && a.mark ? tag("qm-mark-plate", "Mark plate", ownMark) : ownMark;
  const eye = a.images === "true" ? `<div style="color: ${isFocused ? "var(--q-on-accent)" : "var(--q-label-2)"}">${icon("eye", 14)}</div>` : "";
  const col = (key, content) => tag(`qm-col qm-col-${key}`, "", content, isFocused ? "color: var(--q-on-accent)" : "");
  const name = (extra) => col("name", mark + text(a.name) + extra);
  const cells = a.usage
    ? name((a.pro === "true" ? badge("Pro") : "") + (a.narrow === "true" ? eye : "")) + col("good", text(a.good, "qm-row-title")) + col("images", eye) + col("context", text(a.context)) +
      col("usage", tag("q-meter", "Usage", USAGE.map((_, i) => `<div class="q-meter-bar${i < Number(a.usage) ? " q-meter-on" : ""}"${isFocused ? ` style="background: var(--q-on-accent); opacity: ${i < Number(a.usage) ? 1 : 0.35}"` : ""}></div>`).join("")) + text(USAGE[a.usage - 1]))
    : name((a.default === "true" ? badge("Default") : "") + eye) +
      col("params", text(a.params ?? "")) + col("quant", text(a.quant ?? "")) + col("size", text(a.size ?? "")) +
      col("memory", a.memory ? `<div class="qm-dot" id="In memory" style="background: var(--q-ok)"></div>${text(a.memory)}` : "");
  const action = a.action ? tag("qm-action qm-hover", "Row action", icon(a.action, 14)) : "";
  return tag(`qm-table-row${a.state ? ` qm-${a.state}` : ""}`, a.name, cells + tag("qm-col-action items-end", "", action) + (a.state === "target" ? `<div class="qm-row-target" id="Menu target" style="border-radius: 6px"></div>` : ""));
}

// A download above the table: `progress` is the bar, in percent; the accent is for the one that moves.
function download(a) {
  const isRunning = a.state === "running";
  const bar = a.progress
    ? tag("qm-progress", "Progress", `<div style="width: ${a.progress}%; height: 4px; border-radius: 999px; background: var(--${isRunning ? "q-accent" : "q-label-3"})"></div>`)
    : "";
  // Solid, as the system draws them; lucide has them in outline only.
  const solid = (path) => `<svg width="12" height="12" viewBox="0 0 12 12"><path d="${path}" fill="currentColor"/></svg>`;
  const glyphs = { Pause: solid("M2.5 1.5 H5 V10.5 H2.5 Z M7 1.5 H9.5 V10.5 H7 Z"), Resume: solid("M3 1.2 L10.6 6 L3 10.8 Z"), Stop: icon("x", 13, 2.2) };
  const control = (name) => tag(`qm-download-glyph${a.hover === name ? " qm-hover" : ""}`, name, glyphs[name]);
  return tag("qm-download", `Download · ${a.name}`,
    makerMark(a) + tag("flex-1", "", text(a.name) + text(a.detail, "text-subhead text-label-secondary"), "gap: 1px") + bar +
    tag("qm-download-controls", "Controls", buttons(a.button) + list(a.actions ?? "Resume").map(control).join("") + control("Stop")) + hairline("bottom"));
}

// A model Ollama suggests, in the Add Model sheet: `here` when this Mac has it, `dim` when it is too large for this Mac.
const suggestion = (a) =>
  tag(`qm-suggestion${a.dim === "true" ? " qm-suggestion-dim" : ""}`, `Suggestion · ${a.name}`,
    `<div${a.dim === "true" ? ` style="opacity: 0.5"` : ""}><i data-asset="providers/${a.mark}" data-size="16"></i></div>` +
    tag("flex-1", "",
      tag("flex-row items-center", "", text(a.name, "flex-1") +
        (a.here === "true" ? `<div class="text-label-secondary">${icon("check", 12, 2.6)}</div>` : "") +
        text(a.here === "true" ? "On This Mac" : a.memory, "text-subhead text-label-secondary"), "gap: 4px") +
      text(a.text, "text-subhead text-label-secondary"), "gap: 1px") + hairline("bottom"));

const fact = (a) => tag("qm-fact", a.label, text(a.label, "qm-fact-label") + text(a.value));

const filter = (a) =>
  tag("qm-field qm-filter", "Filter", `<div style="color: var(--q-label-2)">${icon("list-filter", 13, 2.2)}</div>${a.text ? text(a.text) : text("Filter", "text-label-secondary")}`);
const foot = (a) => tag("qm-foot", "Foot bar", hairline("top") + text(a.left) + text(a.right ?? ""));

function settings(a, content) {
  const panes = PANES.map(([name, glyph, left, width]) => tag(`qm-pane${name === a.pane ? " qm-pane-on" : ""}`, name, tag("qm-pane-glyph", "", glyph) + `<span>${name}</span>`, `left: ${left}px; width: ${width}px`)).join("");
  return tag("qm-window qm-settings", "Settings window",
    lights(true) + text(a.pane, "qm-settings-title") + tag("qm-panes", "Panes", panes) + tag("qm-form", a.pane, content), a.style);
}

const group = (a, content) =>
  tag("", a.label ?? "Group",
    (a.label ? text(a.label, "qm-group-label") : "") + tag("qm-group", "Rows", content) + (a.footer ? `<span class="qm-group-footer">${a.footer}</span>` : ""));

const toggleSwitch = (state) => tag(`qm-switch${state === "off" ? " qm-switch-off" : ""}`, `Switch · ${state}`, `<div class="qm-knob"></div>`);

function setting(a) {
  const dot = a.dot ? `<div class="qm-dot" id="Dot" style="background: var(--${a.dot === "on" ? "q-ok" : a.dot === "warn" ? "color-orange" : "q-label-3"})"></div>` : "";
  const control =
    (a.popup ? tag("qm-popup", "Pop-up", text(a.popup) + `<div style="color: var(--q-label-2)">${icon("chevrons-up-down", 11, 2.4)}</div>`) : "") +
    (a.switch ? toggleSwitch(a.switch) : "") +
    buttons(a.buttons);
  return tag("qm-setting", a.label || "Row", hairline("top") + (a.label ? text(a.label) : "") + GROW + dot + (a.value ? text(a.value, "text-label-secondary") : "") + control);
}

// A first-run page: one centred column, no sidebar and no toolbar. "Your chats stay *yours*": the word between stars is set in serif.
function firstRun(a, content) {
  const title = a.title.split("*").map((run, i) =>
    i % 2 ? `<span style="font-family: Georgia, 'New York', serif; font-style: italic; font-weight: 400">${run}</span>` : run).join("");
  const foot = list(a.foot).map((words) => text(words)).join(`<div style="width: 2px; height: 2px; border-radius: 999px; background: var(--q-label-2)"></div>`);
  return tag("qm-first", "First run",
    (a.bear === "true" ? tag("qm-bear qm-bear-lg", "Bear", `<kit-aura size="220" left="-78" top="-78"></kit-aura>` + tag("qm-bear-tile", "Bear tile", `<i data-asset="Quock" data-size="36"></i>`)) : "") +
    `<span class="text-title-1 font-semibold" style="white-space: nowrap">${title}</span>` +
    (a.sub ? text(a.sub, "text-body text-label-secondary", "margin-top: 4px") : "") +
    tag("qm-first-body", "Body", content) +
    tag("qm-first-buttons", "Buttons", buttons(a.buttons, "lg")) +
    (foot ? tag("qm-first-foot", "Foot", foot) : ""));
}

// What Quock found on this Mac: a row that reports, with a check when it is ready or the one button that helps.
const finding = (a) =>
  tag("qm-finding", a.label, hairline("top") +
    `<div style="color: var(--q-label-2)">${icon(a.glyph, 20, 1.7)}</div>` +
    tag("flex-1", "", text(a.label, "font-semibold") + text(a.value, "text-callout text-label-secondary"), "gap: 2px") +
    (a.ready === "true" ? `<div id="Ready" style="color: var(--q-ok)">${icon("check", 16, 2.6)}</div>` : "") + buttons(a.button));

const promise = (a) =>
  tag("qm-promise", a.title,
    `<div style="color: var(--q-label-2)">${icon(a.glyph, 20, 1.7)}</div>` +
    tag("flex-1", "", text(a.title, "font-semibold") + `<span class="text-callout text-label-secondary" style="max-width: 366px">${a.text}</span>` + (a.link ? text(a.link, "text-callout qm-link", "margin-top: 2px") : ""), "gap: 2px") +
    (a.switch ? toggleSwitch(a.switch) : ""));

// A view with nothing to show: what it is for, and the one way on.
const blank = (a) =>
  tag("qm-blank", "Nothing here yet",
    `<div style="opacity: 0.3; margin-bottom: 14px">${icon(a.glyph, 40, 1.4)}</div>` +
    text(a.title, "text-title-2 font-semibold") + `<span class="text-body text-label-secondary" style="margin-top: 6px; text-align: center">${a.text}</span>` +
    tag("qm-blank-actions", "Actions", buttons(a.button, "lg") + (a.link ? text(a.link, "qm-link") : "")));

function menubar(a) {
  const item = (label, className = "") => tag(`qm-menubar-item${list(a.open).includes(label) ? " qm-menubar-open" : ""}`, label, `<span${className}>${label}</span>`);
  return tag("qm-menubar", "Menu bar",
    item(a.app ?? "Quock", ` class="font-bold"`) + (a.app ? FINDER_MENUS : MENUS).map((label) => item(label)).join("") + GROW +
    tag("flex-row items-center", "System items", `<div>${icon("wifi", 15)}</div><div>${icon("battery-full", 18)}</div>${text("Tue 1 Dec  9:41")}`, "gap: 14px; padding-right: 8px"));
}

const WINDOW_KINDS = { models: " qm-window-models" };

// name: [the attributes it takes, the markup it draws from them and from what it holds].
const TAGS = {
  window: ["kind controls style", (a, content) => tag(`qm-window${WINDOW_KINDS[a.kind] ?? ""}`, a.kind === "models" ? "Models window" : "Window", lights(a.controls === "close" || a.controls === "off", a.controls === "off", a.controls === "held") + content, a.style)],
  toolbar: ["title share profile actions tab sidebar add held", toolbar],
  sidebar: ["chats selected focus hover unread answering query over status action spinner target rename without newest toggle", sidebar],
  section: ["label", (a) => section(a.label)],
  row: ["title snippet state", row],
  status: ["text action spinner glyph stack", status],
  hero: ["title sub", hero],
  composer: ["model where search thinking text send caret note narrow pressed jump notice notice-actions toast toast-detail toast-action toast-glyph drop", composer],
  chip: ["name detail glyph error hover", chip],
  notice: ["glyph title detail actions stack", notice],
  toast: ["title detail action glyph", toast],
  actions: ["for hover versions retry", actions],
  step: ["title time state last", step],
  menu: ["style", (a, content) => tag("qm-menu", "Menu", content, a.style)],
  "menu-title": ["label column", (a) => text(a.label, `qm-menu-title${a.column === "none" ? " qm-menu-title-bare" : ""}`)],
  "menu-item": ["label sub key check submenu state column glyph", menuItem],
  "menu-rule": ["", () => `<div class="qm-menu-rule" id="Rule"></div>`],
  menubar: ["open app", menubar],
  alert: ["title message buttons stack style", alert],
  sheet: ["style", (a, content) => tag("qm-sheet", "Sheet", content, a.style)],
  popover: ["arrow arrow-at style", popover],
  tooltip: ["text style", (a) => tag("qm-tooltip", "Tooltip", `<span>${a.text}</span>`, a.style)],
  pointer: ["kind style", (a) => tag("qm-pointer", "Pointer", POINTERS[a.kind ?? "arrow"], a.style)],
  button: ["label size", (a) => button(a.label, a.size)],
  table: ["view sort order", table],
  model: ["name mark monogram glyph params quant size memory default images good context usage pro narrow state action", model],
  download: ["name mark monogram glyph detail progress state actions button hover", download],
  suggestion: ["name mark memory text here dim", suggestion],
  fact: ["label value", fact],
  filter: ["text", filter],
  foot: ["left right", foot],
  settings: ["pane style", settings],
  group: ["label footer", group],
  setting: ["label value dot buttons switch popup", setting],
  "first-run": ["title sub bear buttons foot", firstRun],
  finding: ["glyph label value ready button", finding],
  promise: ["glyph title text link switch", promise],
  blank: ["glyph title text button link", blank],
};

// Innermost tags first, so a tag can hold others.
const INNERMOST = /<kit-mac-([a-z-]+)((?:\s+[\w-]+="[^"]*")*)\s*>((?:(?!<kit-mac-)[\s\S])*?)<\/kit-mac-\1\s*>/;
function expandMac(html) {
  let out = html;
  for (let found = out.match(INNERMOST); found; found = out.match(INNERMOST)) {
    const [whole, name, attrs, content] = found;
    if (!TAGS[name]) throw new Error(`Unknown tag <kit-mac-${name}>`);
    const [takes, draw] = TAGS[name];
    const given = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    const wrong = Object.keys(given).filter((key) => !takes.split(" ").includes(key));
    if (wrong.length) throw new Error(`<kit-mac-${name}> does not take ${wrong.join(", ")}: it takes ${takes}`);
    out = out.slice(0, found.index) + draw(given, content) + out.slice(found.index + whole.length);
  }
  const left = out.match(/<\/?kit-mac-[^>]*>/);
  if (left) throw new Error(`${left[0]} is not closed, or an attribute has no quotes`);
  return out;
}

module.exports = { expandMac };
