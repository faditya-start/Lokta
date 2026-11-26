import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';

export default function Tasks() {
  const t = useT();
  return <Screen title={t('tabs.tasks')}>{null}</Screen>;
}
