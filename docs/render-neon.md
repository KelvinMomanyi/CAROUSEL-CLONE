# Deploying to Render with Neon

The app uses PostgreSQL, including for Shopify sessions. A successful asset build
does not verify database access. A `Can't reach database server` error from
`prisma.session.count()` means the connection failed; the session adapter's later
`Prisma session table does not exist` message does not establish that a table is
missing.

## Render configuration

Set these values on the existing Render web service:

| Setting | Value |
| --- | --- |
| Build Command | `npm ci && npx prisma generate && npm run build` |
| Start Command | `npm run start` |
| `NODE_ENV` | `production` |
| `SHOPIFY_APP_URL` | `https://carousel-slider.onrender.com` |
| `DATABASE_URL` | The pooled connection string from Neon for the app's database and branch |
| `DIRECT_URL` | The direct connection string from Neon for the same database and branch (recommended for migrations) |

Keep the app's existing Shopify credentials and scopes in Render's environment.
Use Neon's Connect dialog to copy both connection strings. The pooled hostname
contains `-pooler`; the direct hostname does not. Preserve the connection string's
credentials, database name, and SSL parameters. For Prisma 6, add
`connect_timeout=30` to both URLs to allow time for Neon to wake from idle. Use `&`
when adding it to an existing query string, and preserve any explicit timeout
chosen for your deployment. For example, with placeholder credentials:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@ENDPOINT-pooler.us-east-1.aws.neon.tech/DB?sslmode=require&connect_timeout=30
DIRECT_URL=postgresql://USER:PASSWORD@ENDPOINT.us-east-1.aws.neon.tech/DB?sslmode=require&connect_timeout=30
```

Set real values in Render's Environment page, without wrapping quotes. Credentials
containing URL-reserved characters must be URL-encoded; the Connect dialog
provides the correct form.

`npm start` and `npm run start` automatically run the `prestart` hook, which
generates Prisma Client and calls `npm run db:deploy` before opening the HTTP server. That command applies the
checked-in migrations using `DIRECT_URL` when set, otherwise `DATABASE_URL`. A
connection or migration failure exits with a nonzero status before the app can be
marked live by an HTTP probe. Pending migrations run during startup, so allow
enough startup time for them to finish. `npm run setup` also generates Prisma
Client and deploys these migrations. Docker startup generates the client and uses
the same startup hook. Vercel continues to use `npm run setup` during its build.

Redeploy after updating the environment and start/build commands. A healthy
startup shows Prisma applying migrations or reporting no pending migrations,
then starts `react-router-serve`.

## If the connection still fails

1. In Neon, verify the original project, branch, and endpoint still exist and are
   available. Idle computes wake automatically; a disabled or deleted endpoint
   requires a Neon configuration fix. Check for project usage limits or service
   incidents if the endpoint is unavailable.
2. Replace stale connection strings using that branch's Connect dialog. Keep
   `DATABASE_URL` and `DIRECT_URL` on the same database and branch.
3. If Neon has an IP allowlist, allow the Render service's outbound IP ranges.
   Test from Render's Shell when available; connectivity from a laptop does not
   prove Render can connect.
4. Run `npm run db:deploy` in Render's Shell to verify connectivity and migration
   deployment without starting the web server. This command applies pending
   migrations; it is not a read-only diagnostic. Fix any reported connectivity,
   authentication, or migration error before restarting.

Do not use `prisma migrate reset` to resolve a connection error. Dependency audit
findings, empty client chunks for server routes, and React Router future-flag
warnings are separate from the failed database connection.

References:

- [Prisma 6: Neon connection timeouts](https://www.prisma.io/docs/orm/v6/overview/databases/neon#resolving-connection-timeouts)
- [Neon connection errors](https://neon.com/docs/connect/connection-errors)
- [Render: deploy Prisma ORM](https://render.com/docs/deploy-prisma-orm)
- [Shopify Prisma session adapter troubleshooting](https://github.com/Shopify/shopify-app-js/tree/main/packages/apps/session-storage/shopify-app-session-storage-prisma#troubleshooting)
