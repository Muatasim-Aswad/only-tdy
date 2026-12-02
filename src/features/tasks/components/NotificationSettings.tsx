import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  disablePushDevice,
  enablePushDevice,
} from '../../../infra/web-push.ts';
import { SubmitButton } from '../../../shared/SubmitButton.tsx';
import { HelpTip } from '../../../shared/HelpTip.tsx';
import {
  notificationPreferencesQuery,
  reminderChannels,
} from '../data/notification-preferences.ts';
import { t } from '../messages.ts';
import {
  pushDeviceQuery,
  useNotificationChannel,
} from '../notification-state.ts';
import { SettingsSwitch } from './SettingsSwitch.tsx';

export function NotificationSettings({
  account,
}: {
  readonly account: string;
}) {
  const client = useQueryClient();
  const deviceOptions = pushDeviceQuery(account);
  const device = useQuery(deviceOptions);
  const channels = useQuery(notificationPreferencesQuery(account));
  const channel = useNotificationChannel(account);
  const [busy, setBusy] = useState(false);
  const [deviceError, setDeviceError] = useState(false);
  const deviceState =
    device.data ?? (device.isError ? 'unavailable' : undefined);
  const canToggleDevice = deviceState === 'on' || deviceState === 'off';

  async function toggleDevice() {
    setBusy(true);
    setDeviceError(false);
    try {
      if (deviceState === 'on') {
        await disablePushDevice(account);
        client.setQueryData(deviceOptions.queryKey, 'off');
      } else {
        const state = await enablePushDevice(account);
        client.setQueryData(deviceOptions.queryKey, state);
      }
    } catch {
      setDeviceError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="focus-settings__section mt-7 text-task"
      aria-labelledby="notifications-heading"
    >
      <h2 id="notifications-heading" className="mb-1.5 font-semibold">
        {t('notifications.heading')}
      </h2>
      <div className="focus-settings__row">
        <div className="min-w-0 py-2">
          <p>{t('notifications.device')}</p>
          <p
            className={
              canToggleDevice && !deviceError
                ? 'sr-only'
                : 'mt-1 text-meta text-muted'
            }
            role="status"
          >
            {deviceError
              ? t('notifications.deviceFailed')
              : t(`notifications.device.${deviceState ?? 'loading'}`)}
          </p>
        </div>
        {canToggleDevice && (
          <SubmitButton
            type="button"
            className="-me-2 text-task"
            disabled={busy}
            onClick={() => void toggleDevice()}
          >
            {t(
              deviceState === 'on'
                ? 'notifications.turnOff'
                : 'notifications.turnOn',
            )}
          </SubmitButton>
        )}
      </div>
      <fieldset
        className="m-0 mt-1 min-w-0 p-0"
        disabled={channels.data === undefined || channel.isPending}
      >
        <legend className="w-full text-meta text-muted">
          <span className="focus-settings__label relative">
            {t('notifications.alertTypes')}
            <HelpTip
              label={t('notifications.aboutAlertTypes')}
              text={t('notifications.alertTypesHelp')}
            />
          </span>
        </legend>
        <div className="divide-y divide-line border-t border-line">
          {reminderChannels.map((key) => {
            const switchId = `notifications-channel-${key}`;
            return (
              <label
                key={key}
                htmlFor={switchId}
                className="focus-settings__row cursor-pointer"
              >
                <span>{t(`notifications.channel.${key}`)}</span>
                <SettingsSwitch
                  id={switchId}
                  checked={channels.data?.[key] ?? false}
                  onChange={(enabled) => {
                    channel.mutate({ channel: key, enabled });
                  }}
                />
              </label>
            );
          })}
        </div>
      </fieldset>
      {channels.isError && (
        <div className="text-meta text-muted" role="status">
          {t('notifications.channelsFailed')}{' '}
          <SubmitButton type="button" onClick={() => void channels.refetch()}>
            {t('copy.retry')}
          </SubmitButton>
        </div>
      )}
      {channel.isError && (
        <p className="text-meta text-priority-high" role="alert">
          {t('notifications.channelSaveFailed')}
        </p>
      )}
    </section>
  );
}
