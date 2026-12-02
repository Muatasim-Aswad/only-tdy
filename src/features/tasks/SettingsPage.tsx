import { useTranslation } from 'react-i18next';
import { appLocale, t as commonT, type Locale } from '../../shared/i18n.ts';
import { t } from './messages.ts';
import { PageShell } from '../../shared/PageShell.tsx';
import { useState } from 'react';
import { routePath } from '../../config/routes.ts';
import {
  handleLinkNavigation,
  pageReturnPath,
} from '../../infra/navigation.ts';
import { HelpTip } from '../../shared/HelpTip.tsx';
import { Select } from '../../shared/Select.tsx';
import { BackLink } from './components/BackLink.tsx';
import { NotificationSettings } from './components/NotificationSettings.tsx';
import { SettingsSwitch } from './components/SettingsSwitch.tsx';
import { DEFAULT_PREFERENCES, type Preferences } from './preferences/model.ts';
import {
  preferencesStore,
  type PreferencesState,
} from './preferences/store.ts';
import { usePreferences } from './preferences/usePreferences.ts';

export function SettingsPage() {
  useTranslation('tasks');
  const PROMOTION_HELP = t('settingsPage.automaticallyMovesDueAndOverdueTasks');
  const BACKLOG_HELP = t('settingsPage.hiddenTasksRemainAvailableInAll');
  const { settings, status, account, cached } = usePreferences();
  const [daysDraft, setDaysDraft] = useState({
    source: settings.daysBeforeDue,
    value: String(settings.daysBeforeDue),
  });
  const days =
    daysDraft.source === settings.daysBeforeDue
      ? daysDraft.value
      : String(settings.daysBeforeDue);
  const daysError = !validDays(days);
  const update = (changes: Partial<Preferences>) => {
    preferencesStore.update(changes);
  };
  const backHref = pageReturnPath(routePath({ kind: 'tasks' }));
  const disabled = account === null || status === 'loading';

  return (
    <PageShell>
      <header className="focus-head flex items-center justify-between gap-4">
        <BackLink
          label={t('settingsPage.backLabel')}
          href={backHref}
          onNavigate={(event) => {
            handleLinkNavigation(event, backHref);
          }}
        />
        <span
          className="focus-settings__save-state text-end text-meta text-muted"
          role="status"
        >
          {settings.datedBacklog === 'before' && daysError
            ? t('settingsPage.notSaved')
            : status === 'synced'
              ? t('settingsPage.saved')
              : status === 'saving'
                ? t('settingsPage.saving')
                : status === 'loading'
                  ? t('settingsPage.loading')
                  : t('settingsPage.notSynced')}
        </span>
      </header>
      <h1 className="mt-2 text-product">{t('settingsPage.title')}</h1>
      {status === 'local' || status === 'unavailable' || !cached ? (
        <div className="focus-settings__sync-error [&_p]:m-0 [&_button]:min-h-11 [&_button]:text-accent [&_button]:cursor-pointer [&_button:focus-visible]:text-accent hover:[&_button]:text-accent text-muted text-meta">
          <p>{syncMessage(status, cached)}</p>
          {status === 'local' || status === 'unavailable' ? (
            <button
              type="button"
              className="text-action"
              onClick={() => {
                void preferencesStore.sync();
              }}
            >
              {t('settingsPage.retrySync')}
            </button>
          ) : null}
        </div>
      ) : null}
      <section
        className="focus-settings__section mt-7 text-task"
        aria-labelledby="settings-general-heading"
      >
        <h2 id="settings-general-heading" className="mb-1.5 font-semibold">
          {t('settingsPage.generalLabel')}
        </h2>
        <div className="divide-y divide-line">
          <div className="focus-settings__row">
            <label htmlFor="settings-language">
              {commonT('language.label')}
            </label>
            <div className="focus-settings__value">
              <Select
                controlClassName="min-h-11"
                id="settings-language"
                value={settings.locale ?? appLocale()}
                disabled={disabled}
                onChange={(value) => {
                  update({ locale: value as Locale });
                }}
              >
                <option value="en" lang="en">
                  English
                </option>
                <option value="ar" lang="ar">
                  العربية
                </option>
              </Select>
            </div>
          </div>
          <div className="focus-settings__row">
            <label htmlFor="settings-theme">{t('settingsPage.theme')}</label>
            <div className="focus-settings__value">
              <Select
                controlClassName="min-h-11"
                id="settings-theme"
                value={settings.theme}
                disabled={disabled}
                onChange={(value) => {
                  update({ theme: value as Preferences['theme'] });
                }}
              >
                <option value="system">{t('settingsPage.system')}</option>
                <option value="light">{t('settingsPage.light')}</option>
                <option value="dark">{t('settingsPage.dark')}</option>
              </Select>
            </div>
          </div>
          <div className="focus-settings__row">
            <div className="focus-settings__label">
              <label htmlFor="settings-tips">{t('settingsPage.tips')}</label>
              <HelpTip
                label={t('settingsPage.aboutTipsLabel')}
                text={t('settingsPage.tipsHelp')}
              />
            </div>
            <SettingsSwitch
              id="settings-tips"
              checked={settings.guidanceTips}
              disabled={disabled}
              onChange={(guidanceTips) => {
                update({ guidanceTips });
              }}
            />
          </div>
          <div className="focus-settings__row">
            <label htmlFor="settings-completion-sound">
              {t('settingsPage.completionSound')}
            </label>
            <SettingsSwitch
              id="settings-completion-sound"
              checked={settings.completionSound}
              disabled={disabled}
              onChange={(completionSound) => {
                update({ completionSound });
              }}
            />
          </div>
        </div>
      </section>
      <section
        className="focus-settings__section mt-7 text-task"
        aria-labelledby="settings-planning-heading"
      >
        <h2 id="settings-planning-heading" className="mb-1.5 font-semibold">
          {t('settingsPage.planningLabel')}
        </h2>
        <div className="divide-y divide-line">
          <div className="focus-settings__row focus-settings__row--stack">
            <div className="focus-settings__label">
              <label htmlFor="settings-promotion">
                {t('settingsPage.moveDueTasksToToday')}
              </label>
              <HelpTip
                label={t('settingsPage.aboutMovingDueTasksToTodayLabel')}
                text={PROMOTION_HELP}
              />
            </div>
            <div className="focus-settings__value">
              <Select
                controlClassName="min-h-11"
                id="settings-promotion"
                value={settings.autoDuePromotion ? 'auto' : 'manual'}
                disabled={disabled}
                description={PROMOTION_HELP}
                onChange={(value) => {
                  update({ autoDuePromotion: value === 'auto' });
                }}
              >
                <option value="auto">{t('settingsPage.automatically')}</option>
                <option value="manual">{t('settingsPage.manually')}</option>
              </Select>
            </div>
          </div>
          <div className="focus-settings__row focus-settings__row--stack">
            <div className="focus-settings__label">
              <label htmlFor="settings-dated">
                {t('settingsPage.showDatedTasksInBacklog')}
              </label>
              <HelpTip
                label={t('settingsPage.aboutDatedTasksInBacklogLabel')}
                text={BACKLOG_HELP}
              />
            </div>
            <div className="focus-settings__value">
              {settings.datedBacklog === 'before' ? (
                <input
                  id="settings-days"
                  className="focus-settings__number h-9 flex-none rounded-fill border border-line bg-surface px-1 text-center text-task tabular-nums [appearance:textfield] focus-visible:border-accent"
                  type="number"
                  min="1"
                  max="365000"
                  step="1"
                  inputMode="numeric"
                  aria-label={t('settingsPage.daysBeforeDueLabel')}
                  disabled={disabled}
                  value={days}
                  style={{
                    width: `calc(${String(Math.max(3, days.length))}ch + 14px)`,
                  }}
                  aria-invalid={daysError || undefined}
                  aria-describedby={
                    daysError ? 'settings-days-error' : undefined
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    const number = Number(value);
                    const valid = validDays(value);
                    setDaysDraft({
                      source: valid ? number : settings.daysBeforeDue,
                      value,
                    });
                    if (valid) update({ daysBeforeDue: number });
                  }}
                />
              ) : null}
              <Select
                controlClassName="min-h-11"
                id="settings-dated"
                value={settings.datedBacklog}
                disabled={disabled}
                description={BACKLOG_HELP}
                onChange={(value) => {
                  update({
                    datedBacklog: value as Preferences['datedBacklog'],
                  });
                }}
              >
                <option value="always">{t('settingsPage.always')}</option>
                <option value="before">
                  {settings.datedBacklog === 'before'
                    ? t(
                        Number(days) === 1
                          ? 'settingsPage.dayBeforeDueText'
                          : 'settingsPage.daysBeforeDueText',
                      )
                    : t('settingsPage.nDaysBeforeDue')}
                </option>
                <option value="due">{t('settingsPage.onTheDueDate')}</option>
              </Select>
            </div>
          </div>
        </div>
        {settings.datedBacklog === 'before' && daysError ? (
          <p
            id="settings-days-error"
            className="text-end text-meta text-priority-high"
          >
            {t('settingsPage.enterAWholeNumberFrom1')}
          </p>
        ) : null}
      </section>
      {account && <NotificationSettings key={account} account={account} />}
      <div className="focus-settings__reset mt-5 pb-8">
        <button
          type="button"
          className="min-h-11 cursor-pointer text-meta text-priority-high underline-offset-[3px] hover:underline focus-visible:underline disabled:cursor-default disabled:opacity-50"
          disabled={disabled}
          onClick={() => {
            setDaysDraft({
              source: DEFAULT_PREFERENCES.daysBeforeDue,
              value: String(DEFAULT_PREFERENCES.daysBeforeDue),
            });
            update({
              ...DEFAULT_PREFERENCES,
              locale: settings.locale,
              guidance: settings.guidance,
            });
          }}
        >
          {t('settingsPage.resetSettings')}
        </button>
      </div>
    </PageShell>
  );
}

function validDays(value: string): boolean {
  const number = Number(value);
  return (
    value !== '' &&
    Number.isSafeInteger(number) &&
    number >= 1 &&
    number <= 365_000
  );
}

function syncMessage(
  status: PreferencesState['status'],
  cached: boolean,
): string {
  switch (status) {
    case 'synced':
      return cached
        ? t('settingsPage.syncMessage.saved')
        : t('settingsPage.syncMessage.savedToYourAccountBrowserStorage');
    case 'saving':
      return t('settingsPage.syncMessage.saving');
    case 'local':
      return cached
        ? t('settingsPage.syncMessage.usingBrowserSettingsChangesHavenT')
        : t('settingsPage.syncMessage.changesAreOnlyAvailableInThis');
    case 'unavailable':
      return t('settingsPage.syncMessage.couldnTLoadYourSettingsConnect');
    case 'loading':
      return t('settingsPage.syncMessage.loadingSettings');
  }
}
