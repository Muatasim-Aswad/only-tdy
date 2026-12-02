import { createTududiClient } from '../../../infra/tududi-client.ts';
import { isObject } from '../../../infra/tududi-profile.ts';

const client = createTududiClient();
const profilePath = '/api/profile';

export const reminderChannels = [
  'taskReminders',
  'dueTasks',
  'overdueTasks',
] as const;
export type ReminderChannel = (typeof reminderChannels)[number];

async function readProfile(account: string): Promise<Record<string, unknown>> {
  const profile = await client.request(profilePath);
  if (!isObject(profile) || profile.uid !== account)
    throw new Error('Account changed.');
  const value = profile.notification_preferences;
  const preferences: unknown =
    typeof value === 'string' ? JSON.parse(value) : value;
  if (preferences == null) return {};
  if (!isObject(preferences))
    throw new Error('Invalid Tududi notification preferences.');
  return preferences;
}

function isPushEnabled(
  preferences: Record<string, unknown>,
  channel: ReminderChannel,
) {
  const value = preferences[channel];
  return isObject(value) && value.push === true && value.inApp !== false;
}

export function notificationPreferencesQuery(account: string) {
  return {
    queryKey: ['notification-preferences', account] as const,
    queryFn: async () => {
      const preferences = await readProfile(account);
      return {
        taskReminders: isPushEnabled(preferences, 'taskReminders'),
        dueTasks: isPushEnabled(preferences, 'dueTasks'),
        overdueTasks: isPushEnabled(preferences, 'overdueTasks'),
      };
    },
    retry: false,
  };
}

export async function saveNotificationChannel(
  account: string,
  channel: ReminderChannel,
  enabled: boolean,
) {
  const preferences = await readProfile(account);
  const current = preferences[channel];
  await client.mutate(profilePath, 'PATCH', {
    notification_preferences: {
      ...preferences,
      [channel]: {
        ...(isObject(current) ? current : {}),
        // Tududi only generates these alerts with its In-app channel enabled.
        ...(enabled ? { inApp: true } : {}),
        push: enabled,
      },
    },
  });
}
