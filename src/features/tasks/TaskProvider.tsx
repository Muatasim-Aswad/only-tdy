import { lazy, Suspense } from 'react';
import { clearGuidanceEvents } from './guidance/events.ts';
const Guidance = lazy(() =>
  import('./guidance/Guidance.tsx').then((m) => ({ default: m.Guidance })),
);
import { appLocale } from '../../shared/i18n.ts';
import { takeLocaleIntent } from '../../infra/locale.ts';
import { t } from './messages.ts';
import { PageShell } from '../../shared/PageShell.tsx';
import { useAuthSession } from '../auth/session.ts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { accountTimezoneQueryOptions } from './data/queries.ts';
import { DateTimezoneContext } from './date-timezone.ts';
import { DEFAULT_TIMEZONE } from './domain/task-dates.ts';
import { subscribeDuePromotion } from './due-promotion.ts';
import { TaskSessionContext } from './task-session.ts';
import { preferencesStore } from './preferences/store.ts';
import { usePreferences } from './preferences/usePreferences.ts';
import { TaskNotifications } from './notifications.tsx';

export function TaskProvider({ children }: { readonly children: ReactNode }) {
  const account = useAuthSession()?.uid;
  const timezone = useQuery(accountTimezoneQueryOptions());
  const client = useQueryClient();
  const preferences = usePreferences();
  useEffect(() => {
    if (preferences.account !== null && preferences.status !== 'loading') {
      const chosen = takeLocaleIntent();
      if (chosen !== null || preferences.settings.locale === null) {
        preferencesStore.update({ locale: chosen ?? appLocale() });
      }
    }
  }, [preferences.account, preferences.status, preferences.settings.locale]);
  const [captureValue, onCaptureChange] = useState('');
  useEffect(() => {
    void preferencesStore.start(account ?? undefined);
    const synchronize = () => {
      void preferencesStore.sync();
    };
    window.addEventListener('online', synchronize);
    window.addEventListener('focus', synchronize);
    return () => {
      window.removeEventListener('online', synchronize);
      window.removeEventListener('focus', synchronize);
      preferencesStore.stop();
      clearGuidanceEvents();
    };
  }, [account]);
  const session = useMemo(
    () => ({ captureValue, onCaptureChange }),
    [captureValue],
  );
  useEffect(() => {
    let previous = preferencesStore.getSnapshot().settings;
    const stopSettings = preferencesStore.subscribe(() => {
      const next = preferencesStore.getSnapshot().settings;
      if (
        previous.datedBacklog !== next.datedBacklog ||
        previous.daysBeforeDue !== next.daysBeforeDue
      ) {
        void client.invalidateQueries({ queryKey: ['tasks'] });
      }
      previous = next;
    });
    const stopPromotion = subscribeDuePromotion(() => {
      void client.invalidateQueries({ queryKey: ['task-date-sync'] });
      void client.invalidateQueries({ queryKey: ['tasks'] });
    });
    return () => {
      stopSettings();
      stopPromotion();
    };
  }, [client]);
  return (
    <TaskSessionContext value={session}>
      <DateTimezoneContext value={timezone.data ?? DEFAULT_TIMEZONE}>
        {preferences.status !== 'loading' ? (
          <>
            {account ? (
              <TaskNotifications key={account} account={account}>
                {children}
              </TaskNotifications>
            ) : (
              children
            )}
            <Suspense fallback={null}>
              <Guidance key={preferences.account ?? 'anonymous'} />
            </Suspense>
          </>
        ) : (
          <PageShell>
            <div className="focus-listing mt-0 min-h-30" aria-live="polite">
              {t('taskProvider.loading')}
            </div>
          </PageShell>
        )}
      </DateTimezoneContext>
    </TaskSessionContext>
  );
}
