# Discord Multi-Agent AI Job Hunter - Cheat Sheet & Commands Guide

Welcome to your Discord Multi-Agent AI Job Hunter team! Here is the complete list of commands and workflows you can run in your Discord server.

---

## 1. Main Channel Commands (Finding & Selecting Jobs)

These commands are run in your main Discord channel (`#jobs` or `#general`).

| Command | What it does | Example |
| :--- | :--- | :--- |
| `@scout find <query> in <location>` | Searches JSearch & SerpApi for live postings matching your preferences. | `@scout find frontend intern in Bengaluru` |
| `@scout go 1, 3, 4` | Selects specific jobs from the search results, creates folders under `jobs/`, opens threads, and kicks off `@research`. | `@scout go 1, 2` |
| `@scout go all` | Selects all returned jobs and creates threads for each. | `@scout go all` |
| `@scout help` or `/help` | Displays this cheat sheet of all agent commands and options. | `@scout help` |

---

## 2. Inside a Job Thread (Application Lifecycle)

Once `@scout` creates a dedicated thread for a job (e.g. `#rubrik-software-engineer-ui`), run these commands inside that thread:

### Phase 1: Research & Referral Finding
* **Automatic trigger:** `@scout` automatically tags `@research jobs/<folder>`.
* **Manual trigger:** `@research` (re-runs company analysis and referral prospect search).
* **Next action:** Review the prospect list and reply:
  * `approved` — Approves the list and automatically hands off to `@resume`.
  * *"remove 2, find someone in UI team"* — Tells `@research` to update `people.json`.

---

### Phase 2: Resume Tailoring & PDF Generation
* **Automatic trigger:** Runs automatically when you reply `approved` to `@research`.
* **Manual trigger:** `@resume` (re-tailors resume against `job.md`).
* **Next action:** Review the ATS keywords and PDF. Reply:
  * `approved` — Approves the tailored resume and automatically hands off to both `@email` and `@linkedin`.
  * *"add Docker in project bullet 2"* — Re-tailors and recompiles `resume.pdf`.

---

### Phase 3: Cold Emailing
* **Automatic trigger:** Runs automatically when you approve the resume.
* **On-Demand Custom Email:**
  ```discord
  @email to: deepanshu.rana@rubrik.com
  ```
  *(Generates tailored email draft using the approved template and gives 1-click Gmail compose link)*

---

### Phase 4: LinkedIn Outreach
* **Automatic trigger:** Runs alongside `@email` when you approve the resume.
* **On-Demand Custom LinkedIn Note:**
  ```discord
  @linkedin to: Deepanshu Rana
  ```
  *(Generates connection note <280 chars and follow-up referral message for that specific person)*

---

### Phase 5: Interview Preparation
When a company replies to your application or invites you to an interview:
* **Trigger:**
  ```discord
  @prep I got an interview call for next Monday!
  ```
* **What it does:**
  * Analyzes past interview experiences on LeetCode Discuss & GeeksforGeeks.
  * Generates company-specific DSA patterns and architecture questions in `interview-prep.md`.
  * Formulates STAR-method behavioral stories based on your Hawk Aerospace & Orion Eduverse internships.
  * Offers mock interview practice directly in the Discord chat.

---

## 3. Terminal & Storage Management Commands

Run these directly in your PowerShell terminal to manage jobs and tracking:

* **View Active Jobs:**
  ```powershell
  node scripts/archive.mjs --list
  ```
* **Archive an Old Job Folder:**
  ```powershell
  node scripts/archive.mjs --archive 2026-11-27-rubrik-software-engineer-ui-winter-intern
  ```
* **Archive Jobs Older than 30 Days:**
  ```powershell
  node scripts/archive.mjs --olderThanDays 30
  ```
* **Check Follow-ups Due:**
  ```powershell
  node scripts/tracker.mjs due --days 5
  ```
* **List All Outreach Tracker Status:**
  ```powershell
  node scripts/tracker.mjs list
  ```
