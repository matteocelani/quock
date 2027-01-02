// The system's own cache of past requests, in a file of the app that JS cannot reach. The native module ships for Apple only.

import { requireOptionalNativeModule } from "expo";

interface SystemCacheModule {
  // Optional only for dev builds made before it.
  forgetRequests?: () => void;
}

const native = requireOptionalNativeModule<SystemCacheModule>("BackgroundAssertion");

/** Empties the cache, where older builds left the last chat and the account. Android's keeps no POST. */
export function forgetRequests(): void {
  native?.forgetRequests?.();
}
