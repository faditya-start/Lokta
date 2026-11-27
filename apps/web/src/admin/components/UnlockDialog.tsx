import { unlockRisksOrder, type AdminCompartment } from '@lokta/shared';
import { copy } from '../../copy';
import { ReasonDialog } from './ReasonDialog';

type Props = { compartment: AdminCompartment; onConfirm: (reason: string) => Promise<void>; onCancel: () => void };

/** Remote unlock: a reason is required, and an occupied compartment says what closing it empty will do. */
export function UnlockDialog({ compartment, onConfirm, onCancel }: Props) {
  const t = copy.admin.detail;
  return (
    <ReasonDialog
      title={t.unlockTitle(compartment.number)}
      warning={unlockRisksOrder(compartment) && compartment.order_code ? t.unlockWarning(compartment.order_code) : undefined}
      confirmLabel={t.unlockConfirm}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}
