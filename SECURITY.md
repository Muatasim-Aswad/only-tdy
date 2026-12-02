# Security

Report vulnerabilities through [GitHub private vulnerability reporting](https://github.com/Muatasim-Aswad/only-tdy/security/advisories/new), with the affected version, synthetic reproduction and likely impact. Keep credentials and real task data out of public issues and Discussions. Support is best effort; no response time is promised.

## Supported versions

Only the latest release receives security fixes; upgrade older versions.

## Trust boundary

only-tdy is a static frontend sharing Tududi's HTTPS origin, session cookie, CSRF token, authorization and storage. Its sign-in form sends credentials directly to Tududi’s same-origin API; it never stores passwords. Tududi remains the authentication authority. The proxy must keep `/api/` and login routes on Tududi, strip `/only-tdy` from forwarded static requests, and reach only-tdy on loopback only.

Trust every application sharing that origin: its scripts can access preferences and authenticated APIs. Do not host untrusted sites there. Public access requires secure HTTPS, correct Tududi authentication/proxy settings and regular updates of both apps. Cross-origin APIs are unsupported. Back up and restore through Tududi; only-tdy's container stores no task data.

The worker caches static assets, never API responses. Tasks and drafts stay in memory. Preferences persist in Tududi's profile and account-scoped browser copies, including pending preference changes; the last seen build identity is also local. There is no analytics, telemetry, external runtime font service or persisted task-write queue. See [data handling and recovery](docs/limitations.md) and [deployment checks](docs/deployment.md).

Optional Web Push registers the browser subscription with Tududi. Tududi sends alerts through the browser's push service. only-tdy displays generic text without the task title or notes, and opening an alert still requires an authorized Tududi session.
