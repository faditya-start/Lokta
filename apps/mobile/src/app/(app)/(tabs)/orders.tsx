import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';

// Filled in by a later task of Plan 3b.
export default function Placeholder() {
  const t = useT();
  return <Screen title={t('tabs.orders')}>{null}</Screen>;
}
