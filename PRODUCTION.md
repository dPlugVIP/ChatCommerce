# Production operations

ChatCommerce is deployed as separate frontend, backend, PostgreSQL, and Redis services. Complete this checklist before treating a deployment as customer-facing production.

## Required configuration

Backend Railway variables:

- `APP_ENV=production`
- `DATABASE_URL` and `REDIS_URL` using Railway private-network URLs
- a unique, randomly generated `SESSION_SECRET`
- `ALLOWED_ORIGINS` containing only the deployed frontend origin
- `FRONTEND_URL` set to the deployed frontend origin
- bootstrap admin credentials; changing them later does not overwrite an existing administrator
- Cloudinary cloud name, API key, and API secret
- Resend API key and a sender under a Resend-verified domain (`EMAIL_FROM` may include a display name)

Frontend Railway variables:

- `NEXT_API_URL` set to the backend's Railway private or public URL reachable by the frontend service
- production `NODE_ENV`

Rotate any credential that has been pasted into chat, logs, tickets, or screenshots. Never place production credentials in tracked files.

## Deploy and rollback

The backend Docker deployment runs `alembic upgrade head` and the idempotent administrator/catalog bootstrap before starting. `/health/ready` checks PostgreSQL and Redis; Railway should only route traffic after that endpoint succeeds.

Before every schema-changing release:

1. Confirm the latest automated PostgreSQL backup completed.
2. Review the Alembic migration and generate offline SQL.
3. Deploy the backend before frontend code that requires the new contract.
4. Smoke-test login, catalog, one customer message, one admin reply, media upload, and logout.

For application rollback, redeploy the previous known-good commit. Do not downgrade a production database unless the migration has been reviewed and a fresh backup exists. Additive migrations can normally remain in place while application code is rolled back.

## Backups and recovery

- Enable Railway PostgreSQL backups with the retention appropriate for the business.
- Take an on-demand backup before migrations or bulk data changes.
- Test a restore into a non-production database at least quarterly.
- Cloudinary assets must use its backup/versioning capability or a separate export policy.
- Redis is rebuildable coordination/rate-limit state and is not a system-of-record backup target.

## Monitoring and alerts

Configure Railway notifications for failed deployments, restart loops, high memory/CPU, and `/health/ready` failures. Route structured backend JSON logs to the chosen log/error platform and alert on:

- sustained HTTP 5xx responses
- repeated `rate_limit_unavailable` events
- `password_reset_email_failed` events
- database or Redis readiness failures
- abnormal login 401/429 volume

Maintain an external uptime check for the frontend `/login` page and backend `/health/ready`. The backend attaches `X-Request-ID` to responses and logs it for incident correlation.

## Security and account operations

- Verify password recovery email delivery before launch.
- Change the bootstrap administrator password through Admin → Settings after first login.
- Revoke unfamiliar administrator sessions from the same panel.
- If email recovery is unavailable, run `uv run --no-dev python -m app.cli reset-admin-password` manually inside the backend service after setting a temporary strong bootstrap password, then rotate/remove that temporary value. This command is never run by the deploy hook.
- Review allowed origins after any domain change.
- Rotate the session secret only during a planned maintenance window because it invalidates every active session.

## Routine maintenance

- Review dependency and base-image updates monthly.
- Review active administrators, Resend delivery/activity, database capacity, Cloudinary usage, and Railway resource graphs weekly during launch.
- Run the repository's backend and frontend verification commands before every release.
