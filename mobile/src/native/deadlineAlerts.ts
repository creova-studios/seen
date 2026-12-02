import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { api } from '@seen/services';
import type { FundingOpportunity } from '@seen/services/contracts';
import { FUNDING_LISTINGS, t, type Language } from './data';
import { navRef } from './navRef';

const CHANNEL_ID = 'seen-deadlines';
const KIND = 'seen.funding-deadline';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Pings this many days before the deadline, and again on the day itself. */
const REMINDER_OFFSETS = [3 * DAY_MS, 0];

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** The moments a tracked deadline should ping, given right now. Pure for tests. */
export function deadlineAlertTimes(deadline: Date, now: Date): Date[] {
  return REMINDER_OFFSETS.map(offset => new Date(deadline.getTime() - offset)).filter(at => at.getTime() > now.getTime() + 60_000);
}

let lastSync: { tracked: string[]; lang: Language } | null = null;

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Funding deadlines',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

/** Asks for permission only when there is actually a reminder worth sending. */
async function permissionGranted(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'granted') return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.status === 'granted';
}

async function cancelOurs() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(r => (r.content.data as { kind?: string } | undefined)?.kind === KIND)
      .map(r => Notifications.cancelScheduledNotificationAsync(r.identifier)),
  );
}

function formatDeadline(o: FundingOpportunity, lang: Language): string {
  if (!o.deadline) return '';
  const locale = lang === 'fr' ? 'fr-CA' : lang === 'es' ? 'es-CA' : 'en-CA';
  return new Date(o.deadline).toLocaleDateString(locale, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: o.deadlineTimeZone ?? 'America/Toronto',
  });
}

/**
 * Rebuilds the on-device reminder schedule for tracked funding deadlines.
 * Respects the "Funding deadlines" notification preference and the OS-level
 * permission; anything that goes wrong leaves the app usable without alerts.
 */
export async function syncDeadlineAlerts(tracked: string[], lang: Language) {
  lastSync = { tracked, lang };
  try {
    const now = new Date();
    const upcoming = tracked
      .map(id => FUNDING_LISTINGS.find(o => o.id === id))
      .filter((o): o is FundingOpportunity => !!o?.deadline)
      .map(o => ({ o, times: deadlineAlertTimes(new Date(o.deadline as string), now) }))
      .filter(x => x.times.length > 0);

    let remindersOn = true;
    try {
      remindersOn = (await api.preferences.get()).fundingDeadlines;
    } catch {
      /* prefs unavailable: fall back to the default-on behaviour */
    }

    await ensureChannel();
    await cancelOurs();
    if (!remindersOn || upcoming.length === 0) return;
    if (!(await permissionGranted())) return;

    for (const { o, times } of upcoming) {
      for (const at of times) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: t('native.alert.deadline.title', lang),
            body: t('native.alert.deadline.body', lang, { title: o.title, date: formatDeadline(o, lang) }),
            data: { kind: KIND, id: o.id },
            sound: 'default',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: at,
            ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}),
          },
        });
      }
    }
  } catch {
    /* notifications module unavailable (tests, unsupported platform) */
  }
}

/** Re-runs the last sync — call after the notification preferences change. */
export async function refreshDeadlineAlerts() {
  if (!lastSync) return;
  await syncDeadlineAlerts(lastSync.tracked, lastSync.lang);
}

/** Removes every SEEN deadline reminder (account deletion, sign-out scrub). */
export async function cancelDeadlineAlerts() {
  try {
    await cancelOurs();
  } catch {
    /* nothing scheduled or module unavailable */
  }
}

/** Routes a tapped deadline notification to the funding detail screen. */
export function observeDeadlineAlertTaps(): () => void {
  const open = (data: unknown) => {
    const d = data as { kind?: string; id?: string } | undefined;
    if (d?.kind === KIND && d.id && navRef.isReady()) (navRef as any).navigate('FundingDetail', { id: d.id });
  };
  const sub = Notifications.addNotificationResponseReceivedListener(res => open(res.notification.request.content.data));
  void Notifications.getLastNotificationResponseAsync()
    .then(res => {
      if (res) {
        open(res.notification.request.content.data);
        void Notifications.clearLastNotificationResponseAsync();
      }
    })
    .catch(() => {});
  return () => sub.remove();
}
