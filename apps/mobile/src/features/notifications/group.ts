import type { AppNotification } from '../../api/types';
import { getLanguage, t } from '../../i18n';
import { formatDate } from '../../lib/format';

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Newest-first notifications grouped by calendar day: "Hari ini, …", "Kemarin", then the date. */
export function groupByDay(items: AppNotification[], now: Date): { title: string; items: AppNotification[] }[] {
  const today = dayKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(now.getDate() - 1);
  const yesterday = dayKey(yesterdayDate);
  const lang = getLanguage();

  const groups = new Map<string, { title: string; items: AppNotification[] }>();
  for (const n of items) {
    const d = new Date(n.created_at);
    const key = dayKey(d);
    if (!groups.has(key)) {
      const title =
        key === today ? t('notif.today', { date: formatDate(d, lang) }) : key === yesterday ? t('notif.yesterday') : formatDate(d, lang);
      groups.set(key, { title, items: [] });
    }
    groups.get(key)!.items.push(n);
  }
  return [...groups.values()];
}

export function relativeTime(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return t('notif.just_now');
  if (minutes < 60) return t('notif.minutes_ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('notif.hours_ago', { n: hours });
  return t('notif.days_ago', { n: Math.floor(hours / 24) });
}
