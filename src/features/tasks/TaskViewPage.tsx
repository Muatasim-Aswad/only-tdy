import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { routePath, taskPath } from '../../config/routes.ts';
import { handleLinkNavigation } from '../../infra/navigation.ts';
import { useOnlineStatus } from '../../infra/useOnlineStatus.ts';
import { PageShell } from '../../shared/PageShell.tsx';
import { SubmitButton } from '../../shared/SubmitButton.tsx';
import { BackLink } from './components/BackLink.tsx';
import type { TaskDetail, TaskStatus } from './contracts.ts';
import { taskErrorMessage } from './data/errors.ts';
import { useSetTaskStatusMutation } from './data/mutations.ts';
import { queryKeys, useTaskQuery } from './data/queries.ts';
import { useDateTimezone } from './date-timezone.ts';
import { recurrenceLabel } from './domain/recurrence.ts';
import {
  displayDate,
  displayReminder,
  isTodayStatus,
} from './domain/task-dates.ts';
import { t } from './messages.ts';
import { deriveTaskDetailState } from './task-detail-state.ts';

const todayHref = routePath({ kind: 'tasks' });
const statusNames = {
  not_started: 'taskEditor.not_started',
  planned: 'taskEditor.planned',
  in_progress: 'taskView.inProgress',
  waiting: 'taskView.waiting',
  done: 'focusScreen.completed',
} as const satisfies Record<TaskStatus, string>;

export function TaskViewPage({ uid }: { readonly uid: string }) {
  useTranslation('tasks');
  const client = useQueryClient();
  const taskQuery = useTaskQuery(uid);
  const state = deriveTaskDetailState(false, taskQuery);
  const { mutateAsync, isPending } = useSetTaskStatusMutation();
  const online = useOnlineStatus();
  const [completed, setCompleted] = useState<TaskDetail>();
  const [error, setError] = useState<string>();
  const task = completed ?? (state.kind === 'ready' ? state.task : undefined);
  const editHref = taskPath(uid);

  async function complete(task: TaskDetail) {
    setError(undefined);
    try {
      const saved = await mutateAsync({ task, status: 'done' });
      // Tududi advances a repeating task in place. Keep the occurrence just completed visible.
      if (task.recurrence) {
        setCompleted({ ...task, status: 'done' });
      } else {
        client.setQueryData<TaskDetail>(queryKeys.task(uid), (current) =>
          current === undefined
            ? undefined
            : { ...current, status: saved.status },
        );
      }
    } catch (error) {
      setError(taskErrorMessage(error, t('copy.completionFailed')));
    }
  }

  return (
    <PageShell>
      <header className="focus-head mb-5 flex items-center justify-between gap-4">
        <BackLink
          href={todayHref}
          label={t('taskView.backToToday')}
          onNavigate={(event) => {
            handleLinkNavigation(event, todayHref);
          }}
        />
        {task && (
          <a
            href={editHref}
            className="inline-flex min-h-11 items-center gap-2 text-action text-accent focus-visible:underline"
            onClick={(event) => {
              handleLinkNavigation(event, editHref);
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m15 5 4 4M4 20l5-.8L20 8l-4-4L4.8 15z" />
            </svg>
            {t('taskView.edit')}
          </a>
        )}
      </header>
      {task ? (
        <article className="pb-8">
          <h1 className="wrap-anywhere text-capture text-ink" dir="auto">
            {task.title}
          </h1>
          <p className="mt-1 text-meta text-muted" role="status">
            {t(statusNames[task.status])}
          </p>
          {task.note && (
            <p
              className="mt-5 whitespace-pre-wrap wrap-anywhere text-task"
              dir="auto"
            >
              {task.note}
            </p>
          )}
          <TaskFacts task={task} />
          {task.status !== 'done' &&
            (!task.recurrence || isTodayStatus(task.status)) && (
              <SubmitButton
                type="button"
                className="focus-complete mt-4 -ms-2 inline-flex items-center gap-2"
                disabled={!online || isPending}
                onClick={() => {
                  void complete(task);
                }}
              >
                <span
                  className="focus-complete__box shrink-0 border-current"
                  aria-hidden="true"
                />
                {t('taskView.markDone')}
              </SubmitButton>
            )}
          {error && (
            <p className="text-meta text-priority-high" role="alert">
              {error}
            </p>
          )}
        </article>
      ) : (
        <div className="text-task text-muted" role="status">
          {state.kind === 'not-found'
            ? t('copy.taskMissing')
            : state.kind === 'error'
              ? t('copy.taskLoadFailed')
              : state.kind === 'session-expired'
                ? t('copy.sessionExpired')
                : t('copy.taskLoading')}
          {state.kind === 'error' && (
            <SubmitButton
              type="button"
              onClick={() => void taskQuery.refetch()}
            >
              {t('copy.retry')}
            </SubmitButton>
          )}
        </div>
      )}
    </PageShell>
  );
}

function TaskFacts({ task }: { readonly task: TaskDetail }) {
  const timezone = useDateTimezone();
  return (
    <dl className="mt-5 divide-y divide-line border-y border-line">
      {task.dueDate && (
        <Fact label={t('taskEditor.dueDateLabel')}>
          {displayDate(task.dueDate)}
          {task.dueTime ? ` · ${task.dueTime.slice(0, 5)}` : ''}
        </Fact>
      )}
      {task.reminderAt && (
        <Fact label={t('notifications.remindMe')}>
          {displayReminder(task.reminderAt, timezone)}
        </Fact>
      )}
      {task.deferUntil && (
        <Fact label={t('taskEditor.hideUntilLabel')}>
          {displayDate(task.deferUntil)}
        </Fact>
      )}
      {task.recurrence && (
        <Fact label={t('taskView.repeats')}>
          {recurrenceLabel(task.recurrence)}
        </Fact>
      )}
      {task.recurrence?.endDate && (
        <Fact label={t('taskView.repeatEnds')}>
          {displayDate(task.recurrence.endDate)}
        </Fact>
      )}
      {task.projectName && (
        <Fact label={t('taskEditor.projectLabel')}>{task.projectName}</Fact>
      )}
      {task.tags.length > 0 && (
        <Fact label={t('taskEditor.tagsLabel')}>
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {task.tags.map((tag) => (
              <li
                key={tag}
                dir="auto"
                className="rounded-fill bg-selection px-2 py-0.5"
              >
                #{tag}
              </li>
            ))}
          </ul>
        </Fact>
      )}
      <Fact label={t('taskEditor.priorityLabel')}>
        {t(`copy.${task.priority}`)}
      </Fact>
    </dl>
  );
}

function Fact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid gap-1 py-3 min-[360px]:grid-cols-[6rem_minmax(0,1fr)] min-[360px]:gap-3">
      <dt className="text-meta text-muted">{label}</dt>
      <dd className="m-0 min-w-0 wrap-anywhere text-task" dir="auto">
        {children}
      </dd>
    </div>
  );
}
