# LearnHub

LearnHub is a Next.js App Router application using TypeScript, Prisma, MySQL, Auth.js, and encrypted HLS video hosted on Cloudflare R2.

## Local setup

1. Install Node.js 20.9 or later and pnpm.
2. Install dependencies and prepare local environment:

   ```powershell
   pnpm install
   Copy-Item .env.example .env
   ```

3. Set `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `AUTH_SECRET`, and `AUTH_URL` in `.env`. Start a MySQL database reachable at `DATABASE_URL`.
4. Apply migrations, generate Prisma Client, create the admin account, then run the app:

   ```powershell
   pnpm exec prisma migrate dev
   pnpm prisma:generate
   pnpm prisma:seed
   pnpm dev
   ```

`pnpm prisma:seed` creates or updates only the admin account using `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Add categories, courses, and lessons through the admin workspace. Keep those credentials private and use a strong password.

Edit all footer text and set the Facebook and YouTube links under **Admin → Footer settings**. Apply the committed Prisma migration before using these settings on an existing database.

Add or remove an unlimited number of images for the public **Gallery** page under **Admin → Gallery**. JPEG, PNG, WebP, and GIF files up to 10 MB each are supported; apply the committed Prisma migration before using the gallery on an existing database.

## Paid course payment verification

Students submit a bKash transaction ID from the paid course page. The payment request stores the course price and stays pending until an admin checks the transaction under **Admin → Payments**. Approving a pending payment grants access to that course only; rejecting it leaves the course locked so the student can submit a corrected transaction ID. Pending requests remain pending after the 72-hour review target and are marked overdue; they are not automatically approved or expired. Refunding an approved payment revokes the associated course enrollment.

Set `NEXT_PUBLIC_BKASH_RECEIVER` to the bKash number shown on course pages before deployment. The transaction ID must be verified manually in the bKash account before approving a request.

## Automatic email verification reminder (Railway)

Unverified registrations receive one automatic reminder after their verification link expires (24 hours after it was issued). The reminder is sent to the email address used at registration, and its new link is valid for another 24 hours. Manual resend remains available; automatic reminders are not repeated after the first reminder.

To run reminders on Railway:

1. Set a strong, private `CRON_SECRET` on the LearnHub web service.
2. Create a separate Railway service from this repository for the reminder task. Set its start command to `node scripts/run-verification-reminders.mjs`, and set `AUTH_URL` to the public base URL of the LearnHub web service and `CRON_SECRET` to the same value configured on that service.
3. In the reminder service's **Settings → Cron Schedule**, set `*/5 * * * *` so expired registrations are picked up within a few minutes. The task calls the web service and exits after each run.
4. Apply the committed Prisma migration before enabling the task.

## Video providers

Lessons can use YouTube, Bunny Stream, encrypted HLS on Cloudflare R2, or encrypted HLS on Backblaze B2. A course can mix providers. YouTube is public/free; YouTube lessons in paid courses must be marked as free previews. Bunny and HLS lessons require enrollment unless marked as previews; admins can access all lessons.

- **YouTube**: save the YouTube video ID on the lesson.
- **Bunny Stream**: set `BUNNY_LIBRARY_ID` to the numeric library ID and `BUNNY_TOKEN_KEY` to the **Token authentication key** from that library's Security page (not the Bunny API key). Each lesson's Bunny Video ID must be copied from that library and be a UUID.
- **R2**: set `R2_PUBLIC_URL` to the public HTTPS URL for the HLS bucket.
- **B2**: set `B2_PUBLIC_URL` for a public HLS bucket, or configure the server-side B2 credentials below for private playback.

The encoder defaults to Cloudflare R2. Add `--b2` to upload to Backblaze B2, or use `--local` for a local test without cloud credentials:

```powershell
# Default: Cloudflare R2
node --env-file=.env.encode scripts/encode-upload.mjs

# Backblaze B2
node --env-file=.env.encode scripts/encode-upload.mjs --b2

# Local test
node --env-file=.env.encode scripts/encode-upload.mjs --local
```

For B2 uploads, configure `B2_KEY_ID`, `B2_APPLICATION_KEY`, and `B2_BUCKET` in `.env.encode`; the native B2 API does not require `B2_ENDPOINT`. For private playback, configure the same credentials and bucket name in the app environment, using an application key with `readFiles` capability. The app authorizes and proxies HLS assets through its lesson access checks. `B2_PUBLIC_URL` remains an option for a public bucket. `--local` requires only `APP_URL` and copies files under `public/hls-test/`; for local playback, set the app's `R2_PUBLIC_URL` to `http://localhost:3000/hls-test`. Do not use `--local` for production. `NEXT_PUBLIC_SUPPORT_CONTACT` is shown to learners when playback fails.

## Course cover images

Course covers can be added from **Admin → Courses → Edit course** by uploading a JPEG, PNG, WebP, or GIF file up to 10 MB; images are stored with the course in the database. Apply the committed Prisma migration before uploading course images.

## Cloudflare R2 video setup

1. Create an R2 bucket for course videos.
2. In the bucket settings, attach a custom domain on a domain managed by Cloudflare. Wait until Cloudflare reports the domain as active; use this HTTPS domain rather than the development `r2.dev` URL for production.
3. Create an R2 API token with **Object Read & Write** permissions restricted to this bucket. Keep the token secret. Copy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET` into the local encoder configuration (`.env.encode`, not the app's `.env`).
4. Configure bucket CORS for the exact public origin of the LearnHub site. Allow `GET` and `HEAD`, allow the `Range` request header, and expose `Accept-Ranges`, `Content-Length`, and `Content-Range`. For example:

   ```json
   [
     {
       "AllowedOrigins": ["https://learn.example.com"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["Range"],
       "ExposeHeaders": ["Accept-Ranges", "Content-Length", "Content-Range"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

5. Set the app's `R2_PUBLIC_URL` to the custom domain URL. Set the local encoder's `APP_URL` to the final public LearnHub URL; it is embedded in the playlists for the protected key endpoint.

### Encode and upload lessons

The encoder runs on your PC, not on the web server. Configure `.env.encode` from `.env.encode.example`, then put each source video in `./videos` using its lesson ID as the file name (for example, `<lessonId>.mp4`). The lesson ID and copy button are available in **Admin → Lessons & videos**.

```powershell
New-Item -ItemType Directory -Force videos
# Copy videos to videos\<lessonId>.mp4
node --env-file=.env.encode scripts/encode-upload.mjs
pnpm exec prisma db execute --file updates.sql --schema prisma/schema.prisma
```

The encoder uploads encrypted HLS files to R2 by default or B2 with `--b2`; `--local` copies them into `public/hls-test/` for testing. It writes `updates.sql` with the lesson paths and keys. Run that generated SQL against the same MySQL database used by LearnHub. Do not expose or edit `hlsKey` in the admin UI. `videos/`, `public/hls-test/`, `.env.encode`, and `updates.sql` are ignored by Git.

## Hostinger Business Node.js deployment

- Select Node.js 20.9 or later and deploy the project with its `pnpm-lock.yaml`.
- Build command:

  ```sh
  pnpm install --frozen-lockfile && pnpm prisma:generate && pnpm build
  ```

- Start command:

  ```sh
  pnpm start
  ```

- Configure these environment variables in the Hostinger Node.js app:
  - `DATABASE_URL` — production MySQL connection string.
  - `AUTH_SECRET`, `AUTH_URL`, and `AUTH_TRUST_HOST=true` — Auth.js settings; use the final HTTPS site URL.
  - `ADMIN_EMAIL` and `ADMIN_PASSWORD` — bootstrap admin credentials; run the seed command once when setting up the database.
  - `R2_PUBLIC_URL` — Cloudflare R2 custom domain for HLS assets.
  - `B2_PUBLIC_URL` — public Backblaze B2 URL for public HLS assets (optional when using private playback).
  - `B2_KEY_ID`, `B2_APPLICATION_KEY`, and `B2_BUCKET` — a `readFiles`-capable B2 application key and bucket name for private HLS playback.
  - `BUNNY_LIBRARY_ID` and `BUNNY_TOKEN_KEY` — Bunny Stream library ID and token-authentication key.
  - `NEXT_PUBLIC_SUPPORT_CONTACT` — support contact shown when lesson playback fails.

- Apply committed migrations before serving traffic:

  ```sh
  pnpm exec prisma migrate deploy
  ```

- Run the encoder only on your PC. Never put its R2 API credentials or `.env.encode` on Hostinger. The application uses environment variables and does not require Vercel-specific configuration.
