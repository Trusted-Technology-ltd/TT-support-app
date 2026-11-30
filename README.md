# Trusted Technology support

A mobile-first support ticket app for Trusted Technology engineers. It is a progressive web app: open it in the phone browser and add it to the home screen. It signs people in with Microsoft 365, reads and (later) sends mail through the shared mailbox `support@trustedtechnology.co.uk`, and keeps a copy of the Airtable client list in its own database.

monday.com stays in charge during the shadow run. This app only watches the mailbox until shadow mode is turned off on purpose.

## What Lindsey needs to arrange

Three things are not in the repo, and the app is built to run without them:

1. A Microsoft 365 admin grants the Entra app registration below. Until that exists, local development uses the placeholder sign-in.
2. An Airtable personal access token with read access to the Clients base. Until that exists, the seeded clients are used and Airtable is not called.
3. A Vercel project and a Postgres database (Supabase or similar) in Trusted Technology's name, so the system is not tied to one person.

Placeholder staff, until the real list replaces them:

| Name | Role | Email |
| --- | --- | --- |
| Lindsey Stevenson | Admin | lindsey.stevenson@trustedtechnology.co.uk |
| Andy | Office | andy@trustedtechnology.co.uk |
| Martin | Engineer | martin@trustedtechnology.co.uk |

Contact details on the sample clients (Paul Wright, Mica Redd Ltd, and the others) are placeholders. They are not live addresses or phone numbers.

## Run it locally

```bash
cp .env.example .env
npm install
npx prisma db push
npm run db:seed
npm run dev
```

Open http://localhost:3000 and choose a development sign-in. That list only appears when `AUTH_DEV_MODE=true` and the app is not a production build.

Useful checks from the phone-sized browser:

- Tickets, with Mine / New / Visit needed / Awaiting customer / Urgent.
- A ticket: TrustPack badge, raise-to-resolve timer, client phone link, email thread, internal note.
- Reply. With shadow mode on, the reply is stored and marked not sent.
- Resolved asks for confirmation and records the client email without sending it. Closed does not record a client email.
- Settings → Simulate an email, including The Anchor (lands on Mica Redd Ltd) and a Hikvision alert (closes, no email).
- Settings → Sync clients. In mock mode it does not call Airtable.
- Stats for the timer averages, stale tickets, and digests.

```bash
npm test
```

## Shadow mode

Shadow mode is the default, and it is the first rollout step in the plan: the app may read `support@` but it never sends.

Sending needs both of these:

1. `SHADOW_MODE=false` in the environment.
2. An admin turning shadow mode off in Settings, by typing `SEND`.

Either one on its own still blocks mail. Messages saved during the shadow run are not sent later. A resolved ticket that was closed in shadow does not email the client when shadow mode is switched off afterwards. Send a normal reply if the client still needs that message.

Notes are never emailed, in shadow mode or out of it. Closed never emails anyone. Resolved emails the client once, and only when sending is actually switched on.

## Microsoft 365: app registration and admin consent

Do this once, in the Trusted Technology tenant, as a Microsoft 365 / Entra administrator. The same app registration is used for staff sign-in and for the shared mailbox.

1. Open [Entra admin center](https://entra.microsoft.com) → **Identity** → **Applications** → **App registrations** → **New registration**.
2. Name: `Trusted Technology Support`.
3. Supported account types: **Accounts in this organizational directory only** (single tenant). Personal Microsoft accounts must not be allowed.
4. Redirect URI, platform **Web**:
   - `http://localhost:3000/api/auth/callback` for local testing
   - `https://<your-vercel-domain>/api/auth/callback` for the hosted app
5. Register, then copy **Application (client) ID** and **Directory (tenant) ID**.
6. **Certificates & secrets** → **New client secret**. Copy the value immediately. This is `ENTRA_CLIENT_SECRET`.
7. **API permissions** → **Add a permission** → **Microsoft Graph**:
   - Delegated: `openid`, `profile`, `email`, `User.Read` (sign-in).
   - Application: `Mail.Read`, `Mail.ReadWrite`, `Mail.Send` (the shared mailbox). `Mail.ReadWrite` is what lets a reply stay on the same email thread.
8. **Grant admin consent** for the tenant. This is the one-off consent screen. Delegated sign-in and the application mailbox permissions both need that grant.

Application permissions are tenant-wide until Exchange limits them to one mailbox. Do that next, or the app could read other mailboxes.

### Limit Graph to support@

In Exchange Online PowerShell, as an admin:

```powershell
Connect-ExchangeOnline

# A mail-enabled security group whose only member is the shared mailbox.
# Create the group in the Exchange admin center if it does not exist yet,
# add support@trustedtechnology.co.uk, then use the group's address here.
New-ApplicationAccessPolicy `
  -AppId "<application-client-id>" `
  -PolicyScopeGroupId "support-app-mailbox@trustedtechnology.co.uk" `
  -AccessRight RestrictAccess `
  -Description "TT support app may only use the support@ mailbox"

Test-ApplicationAccessPolicy -Identity "support@trustedtechnology.co.uk" -AppId "<application-client-id>"
```

The policy can take up to an hour to apply. `Test-ApplicationAccessPolicy` should grant `support@` and deny a normal user mailbox.

### Environment variables for Entra and Graph

```bash
ENTRA_TENANT_ID="<directory tenant id>"
ENTRA_CLIENT_ID="<application client id>"
ENTRA_CLIENT_SECRET="<client secret>"
ENTRA_REDIRECT_URI="https://<your-domain>/api/auth/callback"
GRAPH_MAILBOX="support@trustedtechnology.co.uk"
GRAPH_MODE="live"
```

Leave `SHADOW_MODE=true` for the shadow run even after `GRAPH_MODE=live`. The app will pull new inbox mail and will not send.

Sign-in accepts only tokens whose tenant id matches `ENTRA_TENANT_ID`. Anyone in the tenant who is not already on the staff list is created as an Engineer when `AUTO_PROVISION=true` (the default). Set `AUTO_PROVISION=false` if unknown accounts should be refused. Roles are stored in the app: add the real staff list under Settings before go-live, using each person's work email. Disabling the Microsoft account stops the next sign-in. Sessions last 12 hours, and switching a person off in Settings ends their access on the next page load.

The first live mailbox check looks back `MAIL_INITIAL_LOOKBACK_HOURS` (default 24) so a first switch-on does not import the whole history as new tickets. Raise it only if you want a longer catch-up. Messages already stored are skipped.

How mail is matched:

- A subject containing `[TT-1797]`, or the email's `In-Reply-To` / `References` headers, adds the message to that ticket and sets **New reply**. The timer resumes if the ticket had been resolved or closed.
- Otherwise a new ticket is opened. The sender address is matched to a client with the case ignored. Current Clients and Commercial records win over Old Client Database when the same address is on more than one record. Extra addresses on a client are included.
- Mail whose from-name, address or subject is The Anchor or Waterside Brasserie is assigned to the client **Mica Redd Ltd**.
- Hikvision portal mail, UniFi alert senders, and EMCS reports are closed as junk. Nobody is emailed. A client writing about a UniFi problem is not treated as junk.

Outbound replies are sent as the shared mailbox, with the thread quoted, the engineer's name, and `[TT-number]` in the subject. Graph uses `createReply` when it still has the original message id, and `saveToSentItems` otherwise, so the copy is in Outlook Sent Items as well as in the app.

## Airtable

Clients are copied into the app database. Pages do not call Airtable.

- Base: `appHY0iMORvfBOPbb`
- Table: `tblyzmWGOWjQcI1Mu`
- Token: an [Airtable personal access token](https://airtable.com/create/tokens) with scope `data.records:read`, limited to that base.

```bash
AIRTABLE_TOKEN="<token>"
AIRTABLE_BASE_ID="appHY0iMORvfBOPbb"
AIRTABLE_TABLE_ID="tblyzmWGOWjQcI1Mu"
AIRTABLE_MODE="live"
```

Mapped fields: Client ID (for example `TT-0001`), Name, Surname, Email, Email 2, Phone, Address, Post Code, TrustPack, TP Renewal Date. Company, Source and Sites are used when those columns exist. TrustPack values such as `Monthly`, `Annual`, `TrustPack Monthly` and `TrustPack Annual` are recognised. A renewal date before today (London) shows as expired.

Sync runs from **Settings → Sync clients**, and from `GET /api/cron/sync-clients` with `Authorization: Bearer <CRON_SECRET>`. The hosted schedule is nightly at 02:00 UTC (`vercel.json`). Records are upserted by Airtable id or client code. Clients that disappear from Airtable are left in place, so a bad export cannot wipe the list.

`AIRTABLE_MODE=mock` (the default) does not call Airtable.

## Deploy

Target cost is about £35 a month or less.

- **Vercel Pro**, one seat, about $20 / £16 a month. The 5-minute mailbox check needs Pro cron jobs. The Hobby plan is not for a company app, and its cron is daily.
- **Supabase Postgres** on the free tier is enough for the shadow run (the client list is a few thousand rows). Move to the paid tier if the free project limits get in the way. A quiet free project can pause; this app is used on weekdays, which keeps it awake, but don't rely on the free tier forever.
- Domain: whatever Trusted Technology already uses, pointed at Vercel.

Together that sits under the budget while the shadow run is on the free database. Supabase Pro plus Vercel Pro is the point at which it reaches roughly £35.

1. Create a Supabase project in the company account. Copy the Postgres connection string (pooler is fine for the app; use the direct connection for `prisma db push` if the pooler refuses DDL).
2. In `prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`. The models only use types both databases support.
3. From a trusted machine, with the production URL:

   ```bash
   DATABASE_URL="postgresql://..." npx prisma db push
   ```

   Do not run `npm run db:seed` against production unless you intend to replace the data. The seed refuses to run when `NODE_ENV=production` unless `SEED_CONFIRM=yes`.

4. Import the git repository into Vercel. Set every variable from `.env.example`. In particular:

   ```bash
   DATABASE_URL="postgresql://..."
   AUTH_SECRET="<openssl rand -base64 32>"
   AUTH_DEV_MODE="false"
   SHADOW_MODE="true"
   GRAPH_MODE="live"
   AIRTABLE_MODE="live"
   CRON_SECRET="<openssl rand -base64 32>"
   ENTRA_REDIRECT_URI="https://<your-domain>/api/auth/callback"
   APP_BASE_URL="https://<your-domain>"
   ```

5. Deploy. Build command is `prisma generate && next build` (the `npm run build` script).
6. Open the site on a phone, sign in with Microsoft, then **Add to Home Screen** (Safari: Share → Add to Home Screen; Chrome on Android: Install app).

Cron routes, all requiring `Authorization: Bearer $CRON_SECRET` (Vercel sends this when `CRON_SECRET` is set):

| Path | Schedule (UTC) | What it does |
| --- | --- | --- |
| `/api/cron/ingest` | every 5 minutes | Read new inbox mail |
| `/api/cron/sync-clients` | 02:00 daily | Refresh clients from Airtable |
| `/api/cron/digest-visit` | 07:45 weekdays | Visit needed list for Lindsey and Andy |
| `/api/cron/digest-new` | 08:00 and 16:00 weekdays | New and new-reply summary |
| `/api/cron/digest-junk` | 17:00 weekdays | What was auto-closed |

07:45 UTC is 07:45 in winter and 08:45 in summer. Change the schedule in `vercel.json` if the summer hour matters. Digests are stored in the app during shadow mode and are not emailed. Recipients are `DIGEST_TO`.

## monday.com import

Optional. Export open tickets (and, if you want them, older ones) to JSON and run:

```bash
npm run import:monday -- ./data/monday-sample.json
```

`data/monday-sample.json` shows the shape. Closed and `historical: true` tickets are stored as read-only. Nothing is emailed during import. The app does not write status back to monday; that belongs to the later pilot, not this version.

## Decisions taken for the open questions

These were unanswered in the plan, so the first version picks a default that can be changed:

- The timer runs from the moment the email arrives until Resolved or Closed. It does not pause for Awaiting customer or Visit booked. A client reply that reopens a ticket starts it again. Averages on the Stats page are that full span, by engineer and by type.
- Every signed-in person can see every ticket. **Mine** filters to the assignee.
- Engineers can set Resolved themselves. The screen asks them to confirm, because it emails the client once sending is on.
- Replies are signed with the person's name and "Trusted Technology". Set `REPLY_SIGNATURE_MODE=generic` for an unsigned company signature.
- There is no automatic "we have received your email". A holding reply is one tap in the composer, so a person sends it. That also keeps the shadow run quiet.
- Photos, visit notes, push notifications and offline mode wait, as the plan marked them later. A visit date and engineer are included, because Visit booked needs them.
- VPN files and other sensitive files are not stored. There is a files note field only.

Ticket statuses match the board: New, New reply, In progress, TT action needed, Awaiting customer, Visit needed, Visit booked, Resolved, Closed. Types: TrustPack, Support, Under warranty, Quote, None. An active TrustPack suggests type TrustPack. A lapsed plan does not. Priority (Low, Normal, High, Urgent) and urgency (Standard, Urgent) are both on the ticket.

## What is stubbed

- Microsoft sign-in, until the Entra values are set. Development sign-in covers local use.
- Graph, while `GRAPH_MODE=mock`. Use **Simulate an email** and **Check mailbox**.
- Airtable, while `AIRTABLE_MODE=mock`.
- The staff list. Replace the three placeholder people in Settings.
- Summaries are the first sentence of the email, not a separate AI service.
- Digests are prepared and stored. They are emailed only when shadow mode is off and Graph is live.
- Hosting accounts. Nothing here is deployed.
