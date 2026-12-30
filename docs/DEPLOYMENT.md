# Deploying Seekers

Everything runs on one Linux server with Docker. Visitors reach only Caddy, which gets and renews the
HTTPS certificate by itself. Databases and services stay on a private network.

## What you need

| | |
|---|---|
| Server | Ubuntu 24.04 or similar, 4 CPU cores and 8 GB memory or more, 60 GB disk, ports 80 and 443 open |
| Software | [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin, Node.js 20 or newer (only for the setup script), Git |
| Domain | An `A` record pointing at the server. Leave out an `AAAA` record: Docker hides IPv6 visitors behind one address, so they would share one rate limit |
| Firebase project | For sign-in. The free plan is enough to start |
| SMTP account | Optional, to send job alert emails |

Without Firebase, job search, apply links, the ATS check and the resume maker still work. Accounts,
saved jobs, applications and alerts do not.

## 1. Set up Firebase sign-in

1. Create a project at <https://console.firebase.google.com>.
2. Authentication > Sign-in method: turn on **Email/Password**.
3. Authentication > Settings > Authorized domains: add your domain.
4. Project settings > General: add a **Web app**. Note its `apiKey`, `authDomain` and `projectId`.
5. Project settings > Service accounts: **Generate new private key**. This file is a secret. Never commit it.

## 2. Set up the server

```bash
git clone <your repository> seekers && cd seekers
node scripts/init-production.js
```

This creates `.env` with strong random secrets and a `secrets/` folder. Git ignores both.

1. Copy the Firebase key to `secrets/firebase-service-account.json`, then run
   `chmod 644 secrets/firebase-service-account.json && chmod 755 secrets` so the service can read it.
2. Edit `.env`:

```ini
SITE_ADDRESS=jobs.example.com
PUBLIC_URL=https://jobs.example.com
OPERATOR_NAME=...      # you or your company, shown on the privacy and terms pages
CONTACT_EMAIL=...      # shown publicly on those pages
FIREBASE_PROJECT_ID=...
FIREBASE_WEB_API_KEY=...
FIREBASE_AUTH_DOMAIN=...
SMTP_HOST=...          # leave empty to record alert emails without sending them
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM='Seekers Job Alerts <alerts@jobs.example.com>'
```

Elasticsearch needs this once per server:

```bash
echo 'vm.max_map_count=262144' | sudo tee /etc/sysctl.d/99-seekers.conf && sudo sysctl --system
```

## 3. Start

```bash
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml ps
```

The first build takes several minutes. Job collection starts right away and the first listings are
searchable within a few minutes. Open your domain and search.

The Firebase web settings and `PUBLIC_URL` are built into the pages. After changing them, run the `up -d --build` command again.

## 4. Let staff into the admin page

The admin page at `https://your-domain/admin/` opens with sample data. To manage the real site, each person needs
their own staff key. Make it on the server, in the project folder:

```bash
node scripts/create-staff-key.js "Full Name" name@example.com admin
```

| Role | What they can do |
|---|---|
| `admin` | Everything, including pausing job sources and rebuilding search |
| `operator` | Manage job listings, rejected jobs and user reports |
| `read-only` | Look, but not change anything |

A key works for 30 days. Add a number at the end for a different length, up to 365 days. Send it privately, like a
password: it is shown once and saved nowhere. The person opens the admin page, opens the menu at the top right,
chooses **Sign in to the live site** and enters the key.

**If a key gets out, or someone leaves,** cancel all keys at once: clear the value after `ADMIN_TOKEN_SECRET=` in
`.env`, then run these and make new keys for everyone who still needs one. A single key cannot be cancelled by itself.

```bash
node scripts/init-production.js
docker compose -f docker-compose.prod.yml up -d
```

## 5. Before you open it to the public

- [ ] `https://your-domain/privacy` and `/terms` show your name and contact address. Have someone who knows the law
      where you operate read both pages: they describe what the software does, but are not legal advice.
- [ ] **Arbeitnow** asks for an agreed monthly fee for commercial use
      ([terms](https://www.arbeitnow.com/blog/job-board-api)). Agree it with them, or pause the source in the admin page.
- [ ] **Jobicy**: its terms could not be read when this list was written. Read them
      ([page](https://jobicy.com/jobs-rss-feed)), or pause the source in the admin page.
- [ ] Create an account, reset its password, save a job, make an alert and delete the account. This needs the real
      Firebase and SMTP settings, so it cannot be tested before they are filled in.
- [ ] Take a [backup](#backups), restore it on another machine, and schedule it to run every day.
- [ ] Have something outside the server check `https://your-domain/health` and tell you when it fails.
- [ ] Add the site to [Google Search Console](https://search.google.com/search-console) and submit
      `https://your-domain/sitemap.xml`. Test one job page from a company board with the
      [Rich Results Test](https://search.google.com/test/rich-results).

## Updating

```bash
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

Database changes are applied when `user-service` starts. Take a backup first.

## Backups

These hold everything that cannot be collected again: accounts, uploaded resumes, and alert history
with unsubscribes.

```bash
mkdir -p backups
docker compose -f docker-compose.prod.yml exec -T user-postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > backups/users-$(date +%F).sql.gz
docker run --rm -v seekers_user_storage:/storage:ro -v seekers_notification_data:/notifications:ro -v "$PWD/backups:/out" alpine tar czf /out/files-$(date +%F).tar.gz /storage /notifications
```

Copy the files off the server, keep `.env` somewhere safe, and practise a restore before you depend on it.

## Looking after it

| Task | Command |
|---|---|
| Follow the logs | `docker compose -f docker-compose.prod.yml logs -f --tail 100` |
| See job collection | `docker compose -f docker-compose.prod.yml logs scraper-service --tail 50` |
| Start monitoring | `docker compose -f docker-compose.prod.yml --profile monitoring up -d`, then `ssh -L 3004:localhost:3004 your-server` and open <http://localhost:3004> |
| Admin page | `https://your-domain/admin/`, with a [staff key](#4-let-staff-into-the-admin-page) |
| Load test | See the top of `scripts/load-test.js`. Never point it at a site that people are using |

## Good to know

- **Many visitors at once.** The resume service runs 4 worker processes; set `RESUME_WORKERS` in `.env` to match
  the number of CPU cores if people make many PDFs. Keep other heavy programs off the server: search is the first
  thing to slow down when the processor is full.
- **Job sources.** Listings come from public job APIs: Greenhouse, Ashby and Lever company boards, Himalayas,
  Arbeitnow, Jobicy, Remote OK and Remotive. Set `GREENHOUSE_BOARDS`, `ASHBY_BOARDS` or `LEVER_BOARDS` in
  `.env` to choose companies. Sites that forbid automated collection, such as LinkedIn and
  Indeed, are not used. Several boards ask to be credited with a link, which the job pages do. Check each source's terms
  before charging money for the service.
- **Google.** The sitemap and Google's job markup cover only jobs from company boards. Himalayas and Remotive forbid passing
  their listings to Google Jobs, so job board listings are left out. `googleJobs` in `frontend-next/lib/sources.ts` decides this.
- **Removed jobs.** A listing expires at its deadline, or once its source stops showing it (3 days for company
  boards, 21 days for job boards).
- **Signing out everywhere.** To handle many visitors, a checked sign-in is trusted for up to 60 seconds, so a revoked
  session can keep working that long on ordinary pages. Data export, account deletion and admin actions are always checked.
- **One server.** Alert delivery keeps its state in a file, so run one `notification-service`. If the server is down, the
  site is down.
