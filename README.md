# Multi-Agent AI Job Hunter Platform 🚀

An autonomous, multi-agent AI job-hunting workforce powered by **Claude Code** and **Switch Rooms** (Discord bridge). Six specialized AI agents collaborate across dedicated Discord threads to discover fresh openings, research engineering teams, generate 1-page ATS-tailored LaTeX resumes, find verified referral inboxes, draft cold outreach, and coach you through interviews.

---

## 🏛️ Architecture Overview

The system mirrors a high-performance tech recruitment team. Each agent handles a specialized phase of the job-seeking lifecycle:

```mermaid
flowchart LR
    A[Scout Agent] -->|Discovers fresh jobs & creates thread| B[Research Agent]
    B -->|Verifies company, stack & SDE-1 contacts| C[Resume Agent]
    C -->|Tailors 1-page LaTeX resume & compiles PDF| D[Email Agent]
    C -->|Hands off to outreach simultaneously| E[LinkedIn Agent]
    D & E -->|Tracks applications in tracker.json| F[Prep Agent]
    F -->|Interviews & OA coaching| G[Offer 🎉]
```

---

## 🤖 The 6 Specialized AI Agents

### 1. 🔍 `@scout` (Job Discovery Scout)
* **Real-Time Job Scraping:** Queries JSearch (RapidAPI) and Google Jobs (SerpApi) simultaneously with intelligent deduplication.
* **Strict 24–72 Hour Recency:** Automatically applies date-posted filters (`--days 3`) to eliminate stale or expired listings.
* **Eligibility & Fresher Verification:** Automatically detects whether an opening is suitable for undergraduate/fresher batches (e.g. 2026–2027 grads) and drops roles requiring senior experience (3+ YOE).
* **Compensation Transparency:** Extracts stipend figures (e.g., ₹35k–₹50k/month, ₹4–6 LPA) or tags verified competitive product stipends.
* **Direct Career Portal Prioritization:** Filters out junk scraper aggregators (DivineSuite, Shine, JobLeads) and provides both direct apply links and 1-click official company career search URLs.

### 2. 🧠 `@research` (Company & Referral Intelligence)
* **Company Dossier:** Analyzes business model, headcount, engineering culture, UI/backend architecture, and recent news items from the past 3–6 months.
* **Targeted Referral Prospecting:** Prioritizes early-career engineers (SDE-1, 1–2 YOE) and college alumni who have high response and referral rates, strictly avoiding senior directors and VPs.
* **Hunter.io Corporate Email Verification:** Resolves verified corporate email addresses with real confidence scores (>= 70) and enforces strict zero-guesswork rules.

### 3. 📄 `@resume` (ATS Tailoring Specialist)
* **Keyword Synthesis:** Analyzes `job.md` to identify top 8–12 technical hard skills and architecture patterns (e.g., React, TypeScript, GraphQL, Docker, Microservices).
* **Native Overleaf LaTeX Engine:** Compiles authentic Overleaf LaTeX (`scripts/resume-template.tex`) directly using standalone XeTeX/Tectonic engine in ~1.8 seconds.
* **Zero-Hallucination Invariant:** Re-orders, emphasizes, and weaves role-relevant keywords into real experience bullet points without inventing fake jobs, degrees, or metrics.
* **Strict 1-Page Verification:** Auto-verifies single-page fit (`pages == 1`) with flate-decoded stream inspection, keeping critical sections (Hawk Aerospace, Position of Responsibility) protected.

### 4. ✉️ `@email` (Cold Outreach Specialist)
* **Single On-Demand Cold Emails:** Supports `@email to: <email>` in main channels without extra parameters, auto-inferring company from the email domain, prompting for 💼 HR Cold Email vs 🤝 Referral Request mode, and addressing contacts properly.
* **Always Attaches Base Resume:** Automatically attaches the candidate's verified base PDF resume (`assets/AbhijithKumar_Resume.pdf`) compiled directly from the master LaTeX template.
* **Automated Batch Cold Email Campaigns:** Ingests local spreadsheets (`.xlsx`, `.xls`, `.csv`) or public Google Sheets URLs with robust schema auto-detection, grouping contacts by company.
* **Zero-Guesswork Name Extraction:** Automatically parses real human first names directly from email handles (`first.last`, `first_last`), strips numbers and tag handles (e.g. `abhijithcool` $\to$ `Abhijith`, `ankitcool685` $\to$ `Ankit`), splits concatenated surnames (`himanshusharma` $\to$ `Himanshu`), and cross-verifies against LinkedIn slugs to fix typos (`akrathi` $\to$ `Akrati`). Blacklists awkward handles (`Reach`, `Scrty`) and safely defaults to `"Hiring Team"`.
* **Strict Zero-Bounce Pre-Send Verification (Catch-All Probe + Multi-API Cascade):**
  * **Resilient DNS MX Check:** Resolves domain MX records with automatic `1.1.1.1`/`8.8.8.8` and Google DoH (`dns.google`) fallbacks so temporary Wi-Fi hiccups never falsely blacklist real domains.
  * **Direct SMTP + Catch-All Control Probe:** Connects on port 25 to test `RCPT TO` on both the target email and a random nonexistent probe (`zz_verify_probe_...@domain`). Domains that accept everything (Catch-All) or firewall port 25 are escalated to verification APIs instead of guessing.
  * **Multi-Provider Verification API Cascade:** Automatically verifies escalated domains via `QUICKEMAILVERIFICATION_API_KEY` (100 free/day), `EMAILVALIDATION_API_KEY`, `ZEROBOUNCE_API_KEY`, `ABSTRACT_EMAIL_API_KEY`, or `HUNTER_API_KEY`.
  * **Strict Hold vs Block:** Proven dead/disposable mailboxes (`550`, `NXDOMAIN`) are permanently blocked (`invalid`), while unconfirmable catch-all/firewalled mailboxes are safely held (`unverified`) rather than risking `"Address not found"` bounces.
* **Concurrent Run Lock (`data/batch.lock`):** Prevents simultaneous Task Scheduler triggers from running overlapping batches.
* **Automated IMAP Bounce Scanner:** Scans your Gmail inbox over TLS IMAP for `mailer-daemon@googlemail.com` notices (with quoted-printable unfolding) and flags any dead mailboxes permanently in `data/campaign_manifest.json`.
* **Indestructible 4-Trigger Windows Scheduler (Lid Opening & Sleep Resume):** Native Windows Task Scheduler integration (`scripts/schedule-cold-email.mjs`) with 4 distinct trigger layers:
  1. *Daily Morning Trigger:* 10:00 AM daily with ACPI `WakeToRun`.
  2. *Casual Lid Opening Trigger:* Fires automatically when your laptop returns from sleep/low-power state (`Microsoft-Windows-Power-Troubleshooter` Event ID 1).
  3. *Screen Unlock Trigger:* Fires whenever you unlock your workstation (`ConsoleUnlock`).
  4. *Logon Catch-Up Trigger:* Catches up automatically if your laptop was completely powered off (`StartWhenAvailable`).
* **Seamless Mid-Batch Continuation:** If you close your laptop lid in the middle of a batch (e.g. after sending 12 emails), opening it again later calculates $30 - 12 = 18$ and automatically finishes the remaining 18 emails to complete today's quota. Once 30 emails are reached for the day, subsequent lid openings exit safely in 0.1s.
* **100% Silent Background Execution (Zero Popups):** Launches via native Windows `wscript.exe` running `scripts/run-daily-silent.vbs` with `SW_HIDE` mode. No black command prompt or terminal windows ever flash or pop up on your screen.
* **60-Second Network Readiness Guard:** When waking from sleep, Node.js waits up to 60s for Wi-Fi to establish a working connection before validating and sending emails, eliminating `0x8007042B` abort errors permanently.
* **Persistent File Logging:** Every background run, continuation event, and dispatch status is logged with IST timestamps to `data/scheduler.log`.
* **Executive Daily Summary:** Clutter-free daily progress card with visual progress bars, batch completion status, and company tracking (`node scripts/cold-email-batch.mjs --daily-report` or `@email status`).

### 5. 💼 `@linkedin` (LinkedIn Outreach Specialist)
* **Direct 1-Click Search Links:** Generates targeted LinkedIn search URLs without requiring scraping or LinkedIn API keys.
* **Concise Connection Notes:** Crafts notes strictly under 280 characters to comply with LinkedIn's 300-character limit.
* **Follow-Up Referral Script:** Provides the follow-up referral request message ready to paste as soon as the connection is accepted.
* **On-Demand Mode:** Supports `@linkedin to: <Person Name>` to instantly tailor notes for any contact.

### 6. 🎯 `@prep` (Interview Coach)
* **Pattern Breakdown:** Crawls public interview experiences from LeetCode Discuss, GeeksforGeeks, and Reddit for the specific company.
* **Tailored DSA & Architecture:** Focuses on high-frequency DSA patterns and system design tailored to the company's tech stack.
* **STAR-Method Behavioral Coaching:** Structures behavioral responses around your real projects and internship accomplishments.

---

## 🛠️ CLI Tools & Scripts

The repository contains modular, standalone Node.js ES modules:

| Script | Command | Purpose |
| :--- | :--- | :--- |
| `search-jobs.mjs` | `node scripts/search-jobs.mjs --query "sde intern" --location "India" --days 3` | Merges JSearch & Google Jobs results, applies recency filters, and extracts stipends. |
| `hunter.mjs` | `node scripts/hunter.mjs find --domain company.com --first John --last Doe` | Verifies corporate email addresses via Hunter.io with confidence scores. |
| `make-pdf.mjs` | `node scripts/make-pdf.mjs jobs/<slug>/resume.tex` | Compiles authentic Overleaf LaTeX via standalone Tectonic engine in ~1.8s & verifies single-page fit. |
| `cold-email-batch.mjs` | `node scripts/cold-email-batch.mjs --send` | Ingests sheets, verifies MX/SMTP (with catch-all probe) + Verification API cascade, holds unconfirmed catch-alls, sends safe batches with jitter, or reports daily summary (`--daily-report`, `--verify <email>`, `--reverify`). |
| `schedule-cold-email.mjs` | `node scripts/schedule-cold-email.mjs register --time 10:00` | Registers Indestructible 4-Trigger Windows Task Scheduler (10 AM + Lid Opening/Wake + Unlock + Logon catch-up) for silent daily outreach. |
| `run-daily-silent.vbs` | `wscript scripts/run-daily-silent.vbs` | Native Windows silent background runner (SW_HIDE) executing daily batches without any CMD/terminal window popup. |
| `check-posting.mjs`| `node scripts/check-posting.mjs --url "<apply-url>"` | Validates if Greenhouse, Lever, or Ashby job postings are still active. |
| `links.mjs` | `node scripts/links.mjs gmail --to "..." --subject "..." --body "..."` | Generates pre-filled 1-click Gmail compose links. |
| `archive.mjs` | `node scripts/archive.mjs --olderThanDays 30` | Safely moves old job folders to `jobs_archive/` to keep your workspace clean. |
| `tracker.mjs` | `node scripts/tracker.mjs list` | Tracks application and outreach statuses in `tracker.json`. |

---

## 🚀 Setup & Installation

### 1. Prerequisites
* **Node.js:** v20.12 or newer.
* **Switch Console & Discord:** Free Switch Console desktop app to run your agents in Discord.

### 2. Clone & Install Dependencies
```bash
git clone https://github.com/AbhijithKumar-07/multi-agent-ai-job-hunter.git
cd multi-agent-ai-job-hunter
npm install
```

### 3. Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```
Fill in your API keys (all optional; scripts will gracefully skip unconfigured services):
```env
# Optional: RapidAPI JSearch for real-time job listings
JSEARCH_RAPIDAPI_KEY=your_rapidapi_key

# Optional: SerpApi for Google Jobs engine
SERPAPI_KEY=your_serpapi_key

# Optional: Email Verification APIs (recommended for Catch-All / Port-25 blocked domains)
# QuickEmailVerification offers 100 free checks/day (no credit card)
QUICKEMAILVERIFICATION_API_KEY=your_quickemailverification_api_key
EMAILVALIDATION_API_KEY=
ZEROBOUNCE_API_KEY=
ABSTRACT_EMAIL_API_KEY=

# Optional: Hunter.io for finding & verifying corporate emails
HUNTER_API_KEY=your_hunter_api_key

# Gmail App Password for automated direct cold email dispatching
GMAIL_USER=abhiyandrapu1106@gmail.com
GMAIL_APP_PASSWORD=your_16_char_app_password

# Optional: Discord Webhook URL for automated daily morning outreach alerts
DISCORD_WEBHOOK_URL=your_discord_webhook_url
```

> **Security Note:** `.env`, `jobs/`, `jobs_archive/`, `tracker.json`, and `data/*.json` are strictly ignored by `.gitignore` so your personal credentials and leads never leave your machine.

---

## 💬 Discord Commands Cheat Sheet

* **Main Channel:**
  * `scout find <role> in <loc>` — Search fresh jobs matching preferences (e.g. `scout find sde intern in Bengaluru`).
  * `scout go 1, 3` — Select jobs from search results to open threads and kick off research.
  * `scout go all` — Open threads for all discovered openings.
  * `email to: <email>` — Single cold email or referral (prompts 💼 HR Cold Email vs 🤝 Referral Request, attaches base resume).
  * `email batch <file_or_url>` — Ingests Excel, CSV, or Google Sheets URL, groups by company & auto-schedules daily morning batches.
  * `email send now` — Immediately dispatch the next batch of cold emails without waiting for tomorrow morning.
  * `email resend-corrections` — Resends to contacts with corrected names, strictly skipping dead mailboxes.
  * `email status` — View clean executive daily summary and campaign progress bar.
  * `email scan-bounces` — Scans Gmail inbox for Mailer-Daemon bounce notices.
  * `email schedule <time>` — Auto-schedules daily morning batch runs via Windows Task Scheduler (e.g. `email schedule 10:00`).
  * `scout help` — Show the command reference card.
* **Inside a Job Thread:**
  * `research` — Run company analysis and find referral prospects.
  * Reply `approved` to research — Automatically triggers `@resume`.
  * `resume` — Re-tailors resume with ATS keywords and compiles 1-page `resume.pdf`.
  * Reply `approved` to resume — Automatically triggers `@email` and `@linkedin`.
  * `email to: <email>` — Drafts tailored referral email with 1-click Gmail link.
  * `linkedin to: <Person Name>` — Generates connection note (<280 chars) & follow-up message.
  * `prep` — Generates company-specific interview coaching notes & mock interview practice.

---

## 📄 License
This project is licensed under the [MIT License](LICENSE).
