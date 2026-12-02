import { classNames } from '../../../shared/classNames.ts';

export function SettingsSwitch({
  id,
  checked,
  disabled,
  onChange,
}: {
  readonly id: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="focus-settings__switch grid h-11 w-11 flex-none cursor-pointer place-items-center rounded-fill focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50"
      onClick={() => {
        onChange(!checked);
      }}
    >
      <span
        className={classNames(
          'flex h-6 w-11 items-center rounded-full border p-[3px] forced-colors:[forced-color-adjust:none]',
          checked
            ? 'justify-end border-accent bg-accent forced-colors:border-[Highlight] forced-colors:bg-[Highlight]'
            : 'justify-start border-muted forced-colors:border-[ButtonText]',
        )}
        aria-hidden="true"
      >
        <span
          className={classNames(
            'block size-4 rounded-full forced-colors:[forced-color-adjust:none]',
            checked
              ? 'bg-canvas forced-colors:bg-[HighlightText]'
              : 'bg-muted forced-colors:bg-[ButtonText]',
          )}
        />
      </span>
    </button>
  );
}
