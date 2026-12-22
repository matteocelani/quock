// Account, pushed from the profile header: the facts Ollama holds about the signed-in user. Links out to ollama.com
// to manage or delete the account are not offered, so Quock stays clear of any external purchase or plan flow (App Store 3.1.1).

import React from "react";
import Crown from "lucide-react-native/icons/crown";
import Mail from "lucide-react-native/icons/mail";
import User from "lucide-react-native/icons/user";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { Row } from "@/components/patterns/Row";
import { Section } from "@/components/patterns/Section";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { formatPlanLabel } from "@/modules/settings/lib/accountFacts";

export interface AccountPageProps {
  sample?: SettingsSample;
}

// design: 50-settings.html#Settings · account
export function AccountPage({ sample }: AccountPageProps): React.ReactElement {
  const { user } = useAuth();
  const name = sample?.name ?? user?.name ?? "";
  const email = sample?.email ?? user?.email ?? "";
  const plan = formatPlanLabel(sample?.plan ?? user?.plan);
  // With no account facts yet (still loading, or none to show) the page holds no card rather than an empty one.
  const hasFacts = name.length > 0 || email.length > 0 || plan !== null;
  return (
    <SettingsPage title="Account" testID="settings-account">
      {hasFacts ? (
        <Section label="Ollama account">
          {name.length > 0 ? <Row icon={User} label="Name" value={name} /> : null}
          {email.length > 0 ? <Row icon={Mail} label="Email" value={email} /> : null}
          {plan !== null ? <Row icon={Crown} label="Plan" value={plan} isValueBadge /> : null}
        </Section>
      ) : null}
    </SettingsPage>
  );
}
