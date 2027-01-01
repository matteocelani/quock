import {
  accountMenu,
  mainToolbar,
  type MainToolbarState,
} from "@/components/mac/mainToolbar";
import type { User } from "@/gotypes";
import type { MacMenuItem } from "@/lib/mac/types";

const ADA = {
  kind: "signedIn",
  user: { id: "u1", name: "ada Lovelace", email: "ada@example.com" } as User,
} as const;
const CHAT: MainToolbarState = {
  title: "Kyoto in April",
  canShare: true,
  hasSheet: false,
  isPhotoOpen: false,
  account: ADA,
  isSigningIn: false,
};

const ids = (state: Partial<MainToolbarState> = {}): (string | undefined)[] =>
  mainToolbar({ ...CHAT, ...state }).buttons.map((item) => item.id);
const off = (state: Partial<MainToolbarState> = {}): (string | undefined)[] =>
  mainToolbar({ ...CHAT, ...state })
    .buttons.filter((item) => item.isDisabled === true)
    .map((item) => item.id);
const titles = (menu: readonly MacMenuItem[]): (string | undefined)[][] =>
  menu.map((section) => (section.children ?? []).map((item) => item.title));

describe("the chat window's toolbar", () => {
  it("ends the same way in every state, and only dims", () => {
    const all = ["shareChat", "newChat", "account"];
    expect(ids()).toEqual(all);
    expect(ids({ canShare: false })).toEqual(all);
    expect(ids({ hasSheet: true, account: { kind: "signedOut" } })).toEqual(
      all,
    );
    expect(off()).toEqual([]);
    expect(off({ canShare: false })).toEqual(["shareChat"]);
    expect(off({ hasSheet: true })).toEqual(all);
  });

  it("leaves an open picture alone", () => {
    expect(mainToolbar({ ...CHAT, isPhotoOpen: true })).toEqual({
      title: "",
      isBare: false,
      buttons: [],
    });
  });

  it("draws the account's first letter, or a person when there is no account", () => {
    const face = (
      account: MainToolbarState["account"],
    ): Partial<MacMenuItem> => {
      const { letter, symbol } =
        mainToolbar({ ...CHAT, account }).buttons[2] ?? {};
      return {
        ...(letter !== undefined ? { letter } : {}),
        ...(symbol !== undefined ? { symbol } : {}),
      };
    };
    expect(face(ADA)).toEqual({ letter: "A" });
    expect(
      face({
        kind: "signedIn",
        user: { id: "u2", name: "", email: "bob@example.com" } as User,
      }),
    ).toEqual({ letter: "B" });
    expect(face({ kind: "signedOut" })).toEqual({
      symbol: "person.crop.circle",
    });
    expect(face({ kind: "checking" })).toEqual({
      symbol: "person.crop.circle",
    });
  });
});

describe("the account's menu", () => {
  it("names the account, then the two windows, then the way out", () => {
    const menu = accountMenu(ADA, false);
    expect(titles(menu)).toEqual([
      ["ada Lovelace"],
      ["Manage Models…", "Settings…"],
      ["Sign Out…"],
    ]);
    expect(menu[0]?.children?.[0]).toEqual({
      title: "ada Lovelace",
      subtitle: "Ollama account",
      isDisabled: true,
    });
    expect(menu[1]?.children?.map((item) => [item.id, item.key])).toEqual([
      ["showModels", "2"],
      ["settings", ","],
    ]);
  });

  it("offers a sign-in once, and not while one is waiting", () => {
    expect(titles(accountMenu({ kind: "signedOut" }, false))[2]).toEqual([
      "Sign In…",
    ]);
    expect(
      accountMenu({ kind: "signedOut" }, true)[2]?.children?.[0]?.isDisabled,
    ).toBe(true);
  });

  it("offers neither until the account is known", () => {
    expect(accountMenu({ kind: "checking" }, false)).toHaveLength(2);
    expect(
      accountMenu({ kind: "unavailable", canRetry: true }, false),
    ).toHaveLength(2);
  });
});
