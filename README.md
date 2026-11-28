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
* **Single On-Demand Cold Emails:** Supports `@email to: <email>` in main channels without extra parameters, auto-inferring company from the email domain and the recruiter's name.
* **Automated Batch Cold Email Campaigns:** Ingests local spreadsheets (`.xlsx`, `.xls`, `.csv`) or public Google Sheets URLs with auto-column detection, skipping nulls, and sorting by company.
* **Always Attaches Base Resume:** Automatically attaches the candidate's verified base PDF resume (`assets/AbhijithKumar_Resume.pdf`) compiled directly from the master LaTeX template.
* **Multi-Day Background Automation:** Persistent queue in `data/campaign_manifest.json` with native Windows Task Scheduler integration (`scripts/schedule-cold-email.mjs`) to dispatch safe daily morning batches (25–35 emails/day) with 35–60s human-like jitter delays without opening Discord.
* **Direct Gmail Auto-Send:** Authenticated via Gmail App Password using Nodemailer, with optional Discord Webhook progress alerts.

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
| `cold-email-batch.mjs` | `node scripts/cold-email-batch.mjs --init "<sheet_url_or_file>"` | Ingests Google Sheets/Excel, detects schema, groups by company & sends safe batches with jitter delays. |
| `schedule-cold-email.mjs` | `node scripts/schedule-cold-email.mjs register --time 10:00` | Registers Windows Task Scheduler for set-and-forget morning batch outreach (no Discord needed). |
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
  * `email status` — View active campaign progress (sent, pending, failed counts).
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
