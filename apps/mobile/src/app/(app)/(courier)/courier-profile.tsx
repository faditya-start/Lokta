import { LanguageCard, LogoutButton } from '../../../components/ProfileMenu';
import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';

export default function CourierProfile() {
  const t = useT();
  return (
    <Screen title={t('profile.title')}>
      <LanguageCard />
      <LogoutButton />
    </Screen>
  );
}
