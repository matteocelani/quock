import { act } from "@testing-library/react-native";
import { router, Slot, Stack } from "expo-router";
import { renderRouter } from "expo-router/testing-library";
import React, { useEffect } from "react";
import { MacBackToChats } from "@/components/mac/MacBackToChats";
import { MacLinkFailed } from "@/components/mac/MacLinkFailed";
import { macAlert } from "@/lib/mac/macAlert";

jest.mock("@/lib/mac/macAlert", () => ({ macAlert: jest.fn() }));

describe("a link that leads nowhere on the Mac", () => {
  it("leaves one chat section", async () => {
    let sections = 0;
    const Section = (): React.ReactElement => {
      useEffect(() => {
        sections += 1;
        return (): void => {
          sections -= 1;
        };
      }, []);
      return <Slot />;
    };
    const screen = renderRouter(
      {
        _layout: () => <Stack />,
        "c/_layout": Section,
        "c/index": () => null,
        "c/[chatId]": () => null,
        "settings/_layout": MacBackToChats,
        "settings/index": () => null,
        "+not-found": MacLinkFailed,
      },
      { initialUrl: "/c/one" },
    );
    for (const address of ["/nowhere", "/settings", "/nowhere"]) {
      await act(async () => router.push(address as never));
      expect(sections).toBe(1);
      // The chat that was open is still there.
      expect(screen.getPathname()).toBe("/c/one");
    }
    expect(macAlert).toHaveBeenCalledTimes(2);
  });

  it("goes to a new chat when the link started Quock", async () => {
    const screen = renderRouter(
      { _layout: () => <Stack />, "c/_layout": () => <Slot />, "c/index": () => null, "+not-found": MacLinkFailed },
      { initialUrl: "/nowhere" },
    );
    await act(async () => undefined);
    expect(screen.getPathname()).toBe("/c");
  });
});
