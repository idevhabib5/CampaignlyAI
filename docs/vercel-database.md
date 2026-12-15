# Persistent Google sign-in on Vercel

The callback, onboarding API and dashboard must read the same database. A SQLite
file in a function's temporary directory cannot provide that guarantee.

1. In the Vercel project for campaignlyai.ihabib.tech, check Storage and the
   Production environment variables. Identify the database that owns existing
   profiles. Back up accessible records before switching deployments. A new
   empty database will not recover data from older temporary SQLite files.
2. Use a shared PostgreSQL database. Keep preview data separate. Set
   `DATABASE_URL` to its PostgreSQL connection string at build time and runtime.
   Keep `JWT_SECRET` stable across instances. Keep credentials out of Git.
3. For a **new empty database only**, set `DATABASE_URL` in a private shell to
   its direct PostgreSQL URL and run the following from the repo root.

   ```sh
   node scripts/prepare-db.mjs --schema-only
   npx prisma db push --schema prisma/schema.postgres.prisma --skip-generate
   ```

   For an existing database, review the schema difference and migrate safely.
   Restore any recovered accounts and business profiles with their original
   IDs and onboarding flags before opening the deployment to users.
4. Redeploy the updated code. The build generates the PostgreSQL client when
   the URL begins with `postgresql://` or `postgres://`. It leaves the shared
   schema untouched. Local development still defaults to SQLite.
5. Use a test Google account to complete onboarding, sign out, and sign in
   again in a fresh browser. Verify that the dashboard displays the same
   business and draft after another deployment. Check that signed-out visitors
   still reach login. If the account cannot be found, inspect database selection
   before repeating onboarding.
