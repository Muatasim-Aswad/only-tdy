# Architecture

only-tdy is a static React frontend. Tududi owns tasks, projects, tags, account timezone, authorization and persistence. only-tdy has no backend, database, migrations or telemetry. Task data is cached in memory; UI state holds drafts and selections. Preferences live in Tududi's `ui_settings.onlyTdy` with an account-scoped browser copy.

## Repository layout

```text
only-tdy/
├── src/            React and TypeScript frontend styled with Tailwind CSS
│   ├── app/        Shell, routing, providers, composition and reload recovery
│   ├── features/   Task contracts, rules, UI, state, queries, mutations and Tududi adapters
│   ├── infra/      Same-origin HTTP/session/CSRF transport and browser storage
│   ├── shared/     Reusable primitives
│   ├── config/     Base path, app identity and configuration
│   └── assets/     Bundled fonts and other static assets
├── deploy/         nginx configuration for the static app
├── tests/          Playwright browser tests
└── docs/           Project guides
```

[README](../README.md) · [Development](development.md)

## Ownership and dependency direction

Dependencies flow from app to features, infrastructure, configuration and shared code. Features may use infrastructure, configuration and shared code; infrastructure may use configuration and shared code; configuration may use shared code. Shared code imports none of these areas; nothing imports app internals.

Use focused public APIs, including task page/provider entrypoints. Task-specific code and tests stay with their owner; production imports exclude fixtures. `src/app/architecture.test.ts` enforces direction, cycles, entrypoints and fixture isolation. `src/features/tasks/data/tududi-api.ts` adapts raw Tududi payloads.

Component styling uses Tailwind utilities and shared layout, field-row and button primitives. Custom CSS owns theme/base rules, synchronized growing text layers, native picker/date fallbacks, completion drawings and keyframes. `TaskInput` owns list-page typing and mode shortcuts; pages retain separate Add/Search drafts, and the editor owns its save shortcut.

## API authority

Tududi controls the API schema and guarantees. The task feature owns internal models and payload adaptation; generic transport has no task-model dependency. Update adapters and contract fixtures together, then verify a real backend before declaring support. Mocks verify client expectations only.

HTTP calls use same-origin `/api/`, session cookies and CSRF tokens for writes. Requests and body reads have a 15-second deadline; public errors hide task payloads. Tests inject dependencies and time. See [limitations](limitations.md) for unsupported server guarantees.

## Planning invariants

- Recurring schedules live in Repeating and are excluded from Backlog, its search, selection and counts. Due occurrences use normal Today promotion and ordering; completion advances the same server task. Completed occurrences have a separate row identity and cannot reopen the schedule.
- Today includes planned, in-progress and waiting tasks; Backlog contains not-started tasks. Completed tasks require explicit reopening. Archived/cancelled tasks are excluded.
- Ordinary capture without `/today` normally enters Backlog; an already due date can move it to Today. `/repeating` opens a draft schedule from any Add field without writing a task. Explicit saves apply date rules independently of list-sync promotion.
- Due/overdue Backlog promotion is on by default and can be disabled in Settings. List sync scans due-ordered pages through the account's current day, then writes promotions. Preferences load before task lists can initiate promotion. There is no polling or background worker.
- Dated Backlog tasks are visible by default. Settings can reveal them N calendar days before due (initially 1) or on the due date. Explicit Hide until dates take precedence. All stays unfiltered; Backlog search, selection and counts use the same visibility rule.
- Moving or saving a task to Today clears Hide until. Changing an existing Today task's due date to a future date returns it to Backlog; clearing the date or leaving an unchanged future date retains its status. Hide until cannot exceed the due date.
- Dates use the account timezone from `/api/profile`. Relative tokens use calendar days; Hide until uses account midnight. Labels use day-month-year.
- The editor omits unchanged due dates and reminders from PATCH. Changed nonempty due dates carry the server's current due time; clearing a date clears its time. An explicit reminder change stores the selected account-local time as a UTC instant independently of the due date.
- Unfinished tasks sort by priority, then `#urgent`, then oldest creation; completed rows sink. Completed history uses newest completion first.
- Search submits one phrase, exact tag, resolved project or priority; unknown/ambiguous projects are refused. Typing narrows loaded rows; Today search stays local.
- Backlog selection lifts chosen rows while preserving the reading position of nearby unselected rows. The selection count and move action stay sticky while scrolling.

## Runtime and recovery

Preferences load from the server, merge only pending local fields, and refresh the browser copy. A successfully read profile without `onlyTdy` is seeded from its scoped cache or defaults. Failed reads never trigger initialization writes. Saves serialize fresh-profile read/merge/PATCH operations, preserving unrelated JSON and unknown preference fields; Tududi offers no concurrency precondition. Retry on reconnect, window focus or explicit action. Reset saves explicit defaults. Browser copies and pending changes are scoped to origin and user UID; legacy browser preferences migrate to the first verified account only. Theme and editor-layout mirrors support first paint and existing controls.

The query provider loads after language confirmation, with one cache per mounted application.

The PWA precaches the shell and bundled assets, including lazy screens and fonts; `/api/` stays network-only. The static server and worker resolve `/only-tdy/` navigation to the shell. No external font service is used.

Tududi owns alert preferences, scheduling, and Web Push delivery. only-tdy opts the current worker registration in per device. The worker shows generic alert text and maps Tududi task links to the task view with completion and edit actions. Ordinary list links open the task editor.

Failed optimistic updates restore the prior view and retain editable drafts. Reloading loses drafts; server write outcomes may remain ambiguous. About compares the running identity with uncached `version.json`, offers Reload for a different build, shows check failures and records a one-time update notice. See [recovery](limitations.md#recovery) before reloading.

Sign-in lives in `src/features/auth/`. The shell verifies `/api/current_user` before mounting task queries. A 401 opens the local sign-in screen at the requested address. Same-account reauthentication retains mounted drafts; a different account or sign-out clears the query cache and task UI. Session generations reject stale API responses and invalidate cached CSRF tokens. Password authentication, registration, verification and authorization remain Tududi’s responsibility. Servers without password authentication link to Tududi’s sign-in.

Language confirmation uses a browser preference before sign-in; authenticated `ui_settings.onlyTdy.locale` takes precedence and synchronizes between devices. English is the fallback and Arabic adds RTL layout and a self-hosted font. Language changes rerender existing controls without remounting drafts. Token symbols and canonical English commands remain stable; Arabic aliases and argument digits normalize only inside the token grammar. User-authored text is preserved. API dates, identifiers and stored task values remain locale-independent.

Guidance belongs to `features/tasks/guidance/`. A lazy React Joyride renderer owns contextual tips and the optional tour; task controls emit bounded, content-free usage signals. Tips are on by default, controlled in Settings. Versioned progress lives in the account’s `ui_settings.onlyTdy.guidance` preference. The incremental scheduler chooses one visible, relevant lesson per fresh action; dismissal never queues another lesson, and reminders require a later app visit. Popup placement stays within the visual viewport, centers when an anchor cannot fit, and scrolls content separately from actions. Unusable presentations release the overlay without completing the lesson. Full-tour lessons count as viewed after their popup and actions are visibly reachable; automatic guidance resumes after ending or finishing and skips those lessons. The full tour opens the ordinary task editor with a temporary example task; saves remain local to the example, and its layout toggle does not change account preferences.
