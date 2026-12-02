// Account, pushed from the profile header: the facts Ollama holds about the signed-in user. Links out to ollama.com
// to manage or delete the account are not offered, so Quock stays clear of any external purchase or plan flow (App Store 3.1.1).

import React from "react";
import { Text, View } from "react-native";
import Crown from "lucide-react-native/icons/crown";
import Mail from "lucide-react-native/icons/mail";
import User from "lucide-react-native/icons/user";
import type { SettingsSample } from "@/components/settings/settingsSample";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { ListRow } from "@/components/ui/ListRow";
import { Section } from "@/components/ui/Section";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { formatPlanLabel } from "@/modules/settings/lib/accountFacts";

function PlanBadge({ label }: { label: string }): React.ReactElement {
  return (
    <View
      className="items-center justify-center rounded-full bg-fill-secondary"
      style={{ height: 24, paddingHorizontal: 10 }}
    >
      <Text className="font-sans font-semibold text-footnote text-label-secondary">{label}</Text>
    </View>
  );
}

export function AccountPage({ sample }: { sample?: SettingsSample }): React.ReactElement {
  const { user } = useAuth();
  const name = sample?.name ?? user?.name ?? "";
  const email = sample?.email ?? user?.email ?? "";
  const plan = formatPlanLabel(sample?.plan ?? user?.plan);
  return (
    <SettingsPage title="Account" testID="settings-account">
      <Section label="Ollama account">
        {name.length > 0 ? <ListRow icon={User} label="Name" value={name} /> : null}
        {email.length > 0 ? <ListRow icon={Mail} label="Email" value={email} /> : null}
        {plan !== null ? <ListRow icon={Crown} label="Plan" trailing={<PlanBadge label={plan} />} /> : null}
      </Section>
    </SettingsPage>
  );
}
