// Content that is read before it can be drawn: loading, then failed, then empty, then the content itself, always in that
// order and always drawn the same way for its layout. A screen hands over its read and describes each state.

import React from "react";
import { View } from "react-native";
import Reanimated, { FadeOut } from "react-native-reanimated";
import { DeferredSpinner } from "@/components/patterns/DeferredSpinner";
import { Skeleton, type SkeletonShape } from "@/components/patterns/Skeleton";
import { StateView, type StateContent, type StateLayout } from "@/components/patterns/StateView";
import { Spinner } from "@/components/ui/Spinner";
import { componentLayout, iconSize, timings } from "@/lib/design/tokens";
import type { AsyncStatus } from "@/lib/hooks/asyncStatus";
import { useThemeColors } from "@/lib/theme/ThemeContext";

export interface AsyncContentProps<T> {
  status: AsyncStatus;
  data?: T;
  error?: unknown;
  retry?: () => void;
  layout: StateLayout;
  // A skeleton in the list's shape, or a spinner where the wait has no shape to stand in for.
  loading: SkeletonShape | "spinner";
  failed?: (error: unknown, retry: () => void) => StateContent;
  empty?: StateContent;
  isEmpty?: (data: T) => boolean;
  children?: (data: T) => React.ReactNode;
  // Room a failed or empty state keeps clear at the bottom (see StateView).
  bottomInset?: number;
}

const noop = (): void => undefined;

function Loading({ layout, loading }: Pick<AsyncContentProps<unknown>, "layout" | "loading">): React.ReactElement {
  const colors = useThemeColors();
  if (layout === "screen") {
    // A whole screen waits behind a deferred spinner: most reads land before it would show.
    return (
      <View className="absolute inset-0 items-center justify-center" testID="screen-loading">
        {loading === "spinner" ? <DeferredSpinner /> : <Skeleton shape={loading} />}
      </View>
    );
  }
  const body =
    loading === "spinner" ? (
      <View
        className="items-center"
        style={{ paddingTop: componentLayout.stateView.inline.lone.padTop, paddingBottom: componentLayout.stateView.inline.lone.padBottom }}
      >
        <Spinner size={iconSize.xl} color={colors.labelSecondary} />
      </View>
    ) : (
      <Skeleton shape={loading} />
    );
  // The drawer's list fades in over its placeholder, so the placeholder holds its place while it fades out.
  return layout === "drawer" ? (
    <Reanimated.View className="flex-1 overflow-hidden" exiting={FadeOut.duration(timings.slow)}>
      {body}
    </Reanimated.View>
  ) : (
    body
  );
}

export function AsyncContent<T>({
  status,
  data,
  error,
  retry = noop,
  layout,
  loading,
  failed,
  empty,
  isEmpty,
  children,
  bottomInset,
}: AsyncContentProps<T>): React.ReactElement | null {
  if (status === "loading") return <Loading layout={layout} loading={loading} />;
  if (status === "error") return failed !== undefined ? <StateView layout={layout} bottomInset={bottomInset} {...failed(error, retry)} /> : null;
  if (data === undefined) return null;
  if (empty !== undefined && isEmpty?.(data) === true) return <StateView layout={layout} bottomInset={bottomInset} {...empty} />;
  return <>{children?.(data)}</>;
}
