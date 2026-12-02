import { createContext, useContext } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { readPushDevice } from '../../infra/web-push.ts';
import {
  notificationPreferencesQuery,
  saveNotificationChannel,
  type ReminderChannel,
} from './data/notification-preferences.ts';

export const ReminderFeedback = createContext<(() => void) | null>(null);

export function useReminderFeedback() {
  return useContext(ReminderFeedback);
}

export function pushDeviceQuery(account: string) {
  return {
    queryKey: ['push-device', account] as const,
    queryFn: () => readPushDevice(account),
    retry: false,
  };
}

export function useNotificationChannel(account: string) {
  const client = useQueryClient();
  return useMutation({
    scope: { id: `notification-preferences:${account}` },
    mutationFn: ({
      channel,
      enabled,
    }: {
      channel: ReminderChannel;
      enabled: boolean;
    }) => saveNotificationChannel(account, channel, enabled),
    onSuccess: async () => {
      await client.invalidateQueries({
        queryKey: notificationPreferencesQuery(account).queryKey,
      });
    },
  });
}
