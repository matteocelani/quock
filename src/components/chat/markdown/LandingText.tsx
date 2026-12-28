// The change of renderer as a reply lands: from the text it streamed in to the native views that draw it from then on.

import clsx from "clsx";
import React, { useCallback, useState } from "react";
import { View } from "react-native";

export interface LandingTextProps {
  // The reply has landed where the native text view exists.
  isNative: boolean;
  streamed: React.ReactNode;
  renderNative: (onMeasured: () => void) => React.ReactElement;
}

// The native views start one point tall, and a list that shrank to that for a frame jumped back to its first message.
// So the streamed text stays until they, laid over it unseen, know their heights.
export function LandingText({ isNative, streamed, renderNative }: LandingTextProps): React.ReactElement {
  const [isReady, setIsReady] = useState<boolean>(isNative);
  // A reply that goes on streams again, and lands again.
  if (!isNative && isReady) setIsReady(false);
  const handleMeasured = useCallback((): void => setIsReady(true), []);
  const isLanding = isNative && !isReady;
  return (
    <>
      {isNative && isReady ? null : streamed}
      {isNative ? (
        <View
          className={clsx(isLanding && "absolute inset-x-0 top-0 opacity-0")}
          pointerEvents={isLanding ? "none" : "auto"}
          accessibilityElementsHidden={isLanding}
          testID="native-reply"
        >
          {renderNative(handleMeasured)}
        </View>
      ) : null}
    </>
  );
}
