// The Settings "Answer notifications" switch: asks iOS when turned on and stays in step with the real permission.

import { useCallback, useEffect, useState } from "react";
import { onAppReturn } from "@/lib/device/appFront";
import { isMac } from "@/lib/device/idiom";
import { useToast } from "@/lib/hooks/useToast";
import { notifyFailedToast } from "@/lib/hooks/toastCatalog";
import { notificationsDeniedToast } from "@/lib/hooks/systemToasts";
import { useSettingsStore } from "@/lib/stores/settings.store";
import {
  hasAnswerNotificationPermission,
  requestAnswerNotificationPermission,
} from "@/lib/notifications/answerNotification";

export interface UseAnswerNotificationSettingResult {
  isEnabled: boolean;
  onChange: (isNextEnabled: boolean) => void;
  // The system refused, here or in its own settings; the Mac says so under the switch.
  isDenied: boolean;
}

export function useAnswerNotificationSetting(): UseAnswerNotificationSettingResult {
  const isEnabled = useSettingsStore((s) => s.isAnswerNotificationEnabled);
  const setEnabled = useSettingsStore((s) => s.setAnswerNotificationEnabled);
  const toast = useToast();
  const [isDenied, setIsDenied] = useState<boolean>(false);
  // iOS asks only once, so after a denial the toast is the one way back to the permission.
  const onChange = useCallback(
    (isNextEnabled: boolean): void => {
      if (!isNextEnabled) {
        setEnabled(false);
        return;
      }
      // Try Again runs this same request, so a retry that is denied or fails again still says why.
      const request = (): void => {
        requestAnswerNotificationPermission()
          .then((isGranted) => {
            setEnabled(isGranted);
            setIsDenied(!isGranted);
            if (!isGranted && !isMac()) {
              toast(notificationsDeniedToast());
            }
          })
          .catch((err: unknown) => {
            console.warn("[settings] notification permission failed:", err);
            setEnabled(false);
            toast(notifyFailedToast(request));
          });
      };
      request();
    },
    [setEnabled, toast],
  );
  // A permission revoked in iOS Settings, or a backup restored onto a new phone, would leave the switch promising a
  // banner iOS drops. Checked on open and on every return from iOS Settings.
  useEffect(() => {
    if (!isEnabled && !isDenied) return undefined;
    const syncWithPermission = (): void => {
      hasAnswerNotificationPermission()
        .then((isAllowed) => {
          if (!isAllowed) setEnabled(false);
          setIsDenied(!isAllowed);
        })
        .catch((err: unknown) => {
          console.warn("[settings] notification permission check failed:", err);
        });
    };
    syncWithPermission();
    return onAppReturn(syncWithPermission);
  }, [isEnabled, isDenied, setEnabled]);
  return { isEnabled, onChange, isDenied };
}
