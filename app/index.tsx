// Entry route — redirects to /c (authed) or /login; while the check runs, Home's outline holds the screen.

import { Redirect } from "expo-router";
import React from "react";
import { LaunchOutline } from "@/components/global/LaunchOutline";
import { Spinner } from "@/components/ui/Spinner";
import { timingsNamed } from "@/lib/design/tokens";
import { useAuthContext } from "@/modules/auth/context/AuthContext";

export default function Index(): React.ReactElement {
  const { status } = useAuthContext();
  const [shouldShowSpinner, setShouldShowSpinner] = React.useState(false);
  React.useEffect(() => {
    if (status !== "checking") {
      setShouldShowSpinner(false);
      return;
    }
    const timer = setTimeout(() => {
      setShouldShowSpinner(true);
    }, timingsNamed.routeSpinnerDefer);
    return () => clearTimeout(timer);
  }, [status]);
  if (status === "checking") {
    return (
      <LaunchOutline>{shouldShowSpinner ? <Spinner /> : null}</LaunchOutline>
    );
  }
  if (status === "authenticated") {
    return <Redirect href="/c" />;
  }
  return <Redirect href="/login" />;
}
