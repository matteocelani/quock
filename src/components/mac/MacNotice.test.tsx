import { render, screen } from "@testing-library/react-native";
import Gauge from "lucide-react-native/icons/gauge";
import React from "react";
import { StyleSheet, View } from "react-native";
import { MacNotice } from "@/components/mac/MacNotice";
import { macNotice } from "@/lib/design/tokens/components/mac";

jest.mock("@/components/ui/Icon", () => ({ Icon: () => null }));

describe("MacNotice", () => {
  it("keeps one gap between the words and the buttons under them", async () => {
    await render(
      <MacNotice icon={Gauge} title="Title" detail="Detail" isStacked>
        <View testID="button" />
      </MacNotice>,
    );
    let row = screen.getByTestId("button").parent;
    while (row !== null && StyleSheet.flatten(row.props.style)?.marginTop === undefined) row = row.parent;
    const { marginTop } = StyleSheet.flatten(row?.props.style);
    // The column sets its own small gap between every two lines, the buttons included.
    expect(marginTop + macNotice.textGap).toBe(macNotice.gap);
  });
});
