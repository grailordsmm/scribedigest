# Scribe Flipbook — standalone

A Next.js app for publishing PDF flipbooks without WordPress. The admin dashboard and sign-in use Tailwind CSS and shadcn/ui components, with layouts adapted from [shadcn-admin](https://github.com/satnaing/shadcn-admin). The reader is adapted from the Scribe Flipbook plugin in this repository.

## Run locally

Requires Node.js 22 or newer and npm.

```powershell
cd "D:\Codex\Scribe Digest"
npm install
npm run setup
npm run dev
```

Enter an admin username and a password of at least 12 characters when prompted. The setup command creates `.env.local` and will not overwrite an existing file. Password input is visible in the terminal. Restart the app after changing configuration. Configure Turnstile as described below, then open http://localhost:3000 and sign in. Upload an unlocked PDF (maximum 300 MB), then use the actions in the library to open it, edit its title, or copy an iframe embed code. Reader links use eight-digit IDs, for example `https://flipbook.scribedigest.com/12345678`; old `/flipbook/<UUID>` links continue to redirect. Reader links and PDFs are public to anyone who has the link. Eight-digit IDs are easier to guess and are not a privacy control. Embed code uses the address currently in the browser, so generate it from the final HTTPS subdomain, not localhost.

## Production

Run `npm ci`, then `npm run build` and `npm start` on a Node server behind an HTTPS reverse proxy for the chosen subdomain. Configure the admin variables from `.env.local` securely on the server, and protect and back up that file. Use a long unique password. Secure cookies require HTTPS in production.

By default PDFs and metadata are stored on the server filesystem in `data/books`. Set `DATA_DIR` to an **absolute path on a persistent, writable disk**, outside the public web root. Back up that directory. Ephemeral/serverless filesystems and multiple app instances do not provide shared durable storage; use one persistent server for this version. Uploads are sent in chunks of up to 8 MiB; configure the reverse proxy to allow those requests and enough time for PDF processing and transfer to storage. PDF validation still loads the full document into memory, and uploads temporarily occupy disk space. Interrupted uploads can leave files under `DATA_DIR/uploads`; periodically remove old, inactive upload directories. Rate limiting is process-local and resets on restart; add durable rate limiting at the proxy before exposing the login publicly. Configure the proxy to overwrite forwarded host headers, and limit direct access to the app server.

For production, enforce durable login rate limits at the reverse proxy, restrict access to the admin where practical, and protect the origin server from direct access. Signing out only removes the current cookie; rotate the session secret to revoke all previously issued sessions.

### Login protection with Cloudflare Turnstile

Create a Turnstile widget for the hostname serving the app, then set these server environment variables (the secret must remain private):

```dotenv
TURNSTILE_SITE_KEY=<widget-site-key>
TURNSTILE_SECRET_KEY=<widget-secret-key>
TURNSTILE_HOSTNAME=flipbook.example.com
```

Use the exact hostname without a scheme or port. The app checks the token on the server and requires its hostname and `login` action to match. Login fails closed if configuration is missing or Cloudflare verification is unavailable. Restart after changes.

For local development with a real widget, allow `localhost` in Cloudflare and set `TURNSTILE_HOSTNAME=localhost`. To use Cloudflare's test widget instead, leave the site key and secret unset, add `TURNSTILE_LOCAL_TEST=1` to `.env.local`, and bind the dev server to localhost with `npm run dev -- --hostname localhost`. Leave `TURNSTILE_HOSTNAME` unset or set it to `localhost`. This mode accepts Cloudflare's test response only on `localhost` during development. The admin password is still required.

In Cloudflare Security > Security rules, create a rate-limiting rule for the deployed hostname and path `/api/login`, counting by client IP, and block excessive requests (for example, more than 5 per minute, where the plan supports it). Restrict the origin so clients cannot bypass Cloudflare, and configure the proxy to overwrite forwarded headers. Supported rule fields and thresholds vary by plan; on Free, match the path and scope it to the intended zone. The app also applies a shared process-local limit of 8 attempts per 15 minutes as a backstop; it resets on restart and can temporarily block all users, so it does not replace Cloudflare's rule. No Cloudflare rule is created automatically.

### Cloudflare R2

Create a bucket-scoped R2 API token with object read and write permissions. Add the following to `.env.local` on the server (never commit the file or share the secret):

```dotenv
STORAGE_DRIVER=r2
R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
R2_BUCKET=<bucket-name>
R2_ACCESS_KEY_ID=<access-key-id>
R2_SECRET_ACCESS_KEY=<secret-access-key>
```

Use the account-level S3 endpoint without the bucket name at the end. Restart the app after changing the configuration. New PDFs are stored privately in R2 and served through the app; old local books stay local. Titles, ID mappings, and other metadata remain on the server, so back up the complete `DATA_DIR` as well as the R2 bucket. Existing books retain their original storage keys. Deleting a book deletes its PDF from its original storage and then removes its local metadata; previously cached copies may remain until they expire. Configure an R2 lifecycle rule to abort incomplete multipart uploads as an additional safeguard.

This version creates, reads, renames, replaces the PDF for, and deletes publications and generates iframe embed code. Replacing a PDF keeps the publication title and link and updates its page count. PDF URLs are public and should contain only material intended for readers. Embedding requires the hosting proxy to permit framing of the reader URL. See [FLIPBOOK-AUDIT.md](./FLIPBOOK-AUDIT.md) for operational risks.

## Analytics

Sign in to the executive overview at /dashboard. Manage books at /dashboard/flipbooks and open the reports at /dashboard/analytics. The reporting API uses the same admin session. Google Analytics stores the reporting data and the app caches responses in server memory.

Use /dashboard/settings for workspace preferences and /dashboard/settings/integrations for Google Tag Manager and GA4 reporting. The app saves these preferences and IDs in settings.json under DATA_DIR. The file also records the most recent GA4 connection result. Back it up with the rest of the data directory.

For local UI testing before GA4 has data, set GA4_LOCAL_DATA=1 in .env.local and run the development server. Remove it or set it to 0 to use a real property locally. Production builds ignore this setting. These values live in the reporting layer and do not create library entries.

### Connect Google Analytics

1. Create or select a Google Cloud project and enable the Google Analytics Data API.
2. Create a dedicated service account. In Google Analytics, open the property’s **Property access management**, add the service account email and grant **Viewer** access.
3. Enter the numeric GA4 property ID for the flipbook website in **Settings → Integrations**. If the property contains other streams, enter the flipbook stream ID to scope realtime reports to that stream.
4. Set the service account credentials in the server environment and restart the app. Save the GA4 settings and select **Test connection**. A successful request can return zero rows when the property is new.

```dotenv
GA4_CLIENT_EMAIL=
GA4_PRIVATE_KEY=
```

Use a quoted PEM private key with escaped newline characters, or omit GA4_CLIENT_EMAIL and GA4_PRIVATE_KEY when using Application Default Credentials. Set the workspace time zone to the property’s reporting time zone. GA4_FLIPBOOK_PROPERTY_ID, GA4_PROPERTY_ID, GA4_FLIPBOOK_STREAM_ID and GA4_TIME_ZONE act as defaults until you save the corresponding settings. [Google’s Data API quickstart](https://developers.google.com/analytics/devguides/reporting/data/v1/quickstart)

Historical reports use the flipbook hostname. Realtime reports use the flipbook stream when its ID is supplied, or the full configured flipbook property otherwise.

Realtime data is cached for one minute. Recent overview reports are cached for 15 minutes, acquisition, audience, content, publications and advertiser reports for 30 minutes, and technology reports for one hour. Date ranges ending more than a week ago are cached for six hours. Refresh fetches a new report unless the same selection was fetched in the last 30 seconds. Google Analytics can revise recent historical data, and it may apply reporting thresholds.

### Install Google Tag Manager

Save the web container ID beginning with GTM- and enable it under **Tracking & Measurement**. The application uses a single container on public production pages served from the flipbook hostname. The Google Tag Manager script loads after the visitor grants analytics consent. Authentication pages, dashboard screens and PDF routes stay outside this integration.

Create and publish your Google tag, consent checks, triggers and event tags in Google Tag Manager. Previous installations using the application’s direct GA4 reader tag should configure their Google tag in GTM and use the Integrations page to enable the container. For the main website hosted outside this repository, install its container in that site’s own project. [Google’s Tag Manager installation guide](https://support.google.com/tagmanager/answer/14842164)

### Reader and advertiser reports

After opt-in, the reader exposes flipbook_open, flipbook_page_turn, flipbook_download and flipbook_share in the GTM data layer. To send those signals to GA4, configure Custom Event triggers and GA4 Event tags in the container. Register flipbook_page as an event-scoped custom dimension in GA4 to see turns by page. Publication reports identify books by their stable numeric reader path.

To show sponsored links, set GA4_READER_PROMOTIONS to a JSON object keyed by flipbook ID. Each entry includes a stable promotion ID, advertiser name, link label and HTTPS destination. An optional page number limits the link to that reader page.

```dotenv
GA4_READER_PROMOTIONS='{"12345678":[{"id":"sponsor-a","advertiser":"Example advertiser","label":"Visit sponsor","url":"https://example.com/","page":2}]}'
```

Sponsored links expose view_promotion and select_promotion data-layer signals with an ecommerce object. Configure the container to forward the ecommerce data to GA4. The advertiser report groups impressions and clicks by advertiser and placement. [Google’s promotion tracking guide](https://developers.google.com/analytics/devguides/collection/ga4/ecommerce#apply_promotions)

The vendored reader is GPL-2.0-or-later, as is the source plugin. Its PDF.js and PageFlip vendors retain their respective license notices.
