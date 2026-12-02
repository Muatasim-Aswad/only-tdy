import { t } from './i18n.ts';
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { classNames } from './classNames.ts';

export interface FeedbackToastProps {
  readonly message?: string | undefined;
  readonly tone?: 'neutral' | 'error';
  readonly className?: string;
  readonly action?: ReactNode;
  readonly dismissText?: string | undefined;
  readonly onDismiss?: (() => void) | undefined;
  readonly duration?: number;
}

export function FeedbackToast({
  message,
  className = 'focus-feedback',
  ...props
}: FeedbackToastProps) {
  return createPortal(
    <div className={className} aria-live="polite">
      {message === undefined || message === '' ? null : (
        <ToastContent key={message} message={message} {...props} />
      )}
    </div>,
    document.getElementById('toast-root') ?? document.body,
  );
}

function ToastContent({
  message,
  tone = 'neutral',
  action,
  dismissText,
  onDismiss,
  duration = 5000,
}: FeedbackToastProps) {
  const [dismissed, setDismissed] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;

  useEffect(() => {
    if (dismissed || paused) return;
    const timer = window.setTimeout(() => {
      setDismissed(true);
      onDismiss?.();
    }, duration);
    return () => {
      window.clearTimeout(timer);
    };
  }, [dismissed, paused, duration, onDismiss]);

  if (dismissed) return null;

  return (
    <div
      className="focus-toast flex items-center gap-2 pt-1 pe-1.5 pb-1 ps-4 text-ink bg-surface border border-line rounded-[10px] pointer-events-auto animate-appear motion-reduce:animate-none text-action"
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
    >
      <p
        className={classNames(
          'focus-toast__message min-w-0 m-0 wrap-anywhere',
          tone === 'error' &&
            'focus-message--error [&.focus-message--error]:text-priority-high',
        )}
      >
        {message}
      </p>
      {action}
      <button
        type="button"
        className={classNames(
          'focus-toast__icon inline-flex h-11 flex-none items-center justify-center rounded-[6px] text-muted focus-visible:bg-selection focus-visible:text-accent hover:bg-selection hover:text-accent',
          dismissText ? 'px-2 text-meta' : 'w-11',
        )}
        aria-label={
          dismissText ??
          t('feedbackToast.ToastContent.dismissNotificationLabel')
        }
        title={dismissText ?? t('feedbackToast.ToastContent.dismissLabel')}
        onClick={() => {
          setDismissed(true);
          onDismiss?.();
        }}
      >
        {dismissText ?? (
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        )}
      </button>
    </div>
  );
}
