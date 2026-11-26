import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';

export default function History() {
  const t = useT();
  return <Screen title={t('tabs.history')}>{null}</Screen>;
}
