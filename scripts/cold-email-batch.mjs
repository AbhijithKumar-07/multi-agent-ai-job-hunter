#!/usr/bin/env node

/**
 * cold-email-batch.mjs
 * 
 * Production Batch Cold-Email Automation for Abhijith Kumar Yandrapu
 * Features:
 * - Ingests Local (.csv, .xlsx, .xls) and Google Sheets (public URL)
 * - Intelligent column detection for Email, Company, and Recruiter Name
 * - Groups contacts company-wise
 * - Exact approved HR cold email template with Abhijith's credentials
 * - Automatic attachment of assets/AbhijithKumar_Resume.pdf
 * - Direct auto-send via Gmail App Password (Nodemailer)
 * - Safe daily dispatching (25-35 emails/day) with human-like jitter delays
 * - Persistent campaign state in data/campaign_manifest.json
 * - Discord Webhook notifications for automated daily reports
 * - Single-email command support for Discord in-channel @email
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import * as xlsx from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const MANIFEST_PATH = path.join(DATA_DIR, 'campaign_manifest.json');
const BASE_RESUME_PATH = path.join(ROOT_DIR, 'assets', 'AbhijithKumar_Resume.pdf');

// Load environment variables from .env
function loadEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const idx = trimmed.indexOf('=');
      if (idx !== -1) {
        const key = trimmed.slice(0, idx).trim();
        const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    }
  }
}
loadEnv();

const CANDIDATE = {
  name: 'Abhijith Kumar Yandrapu',
  college: 'IIIT Ranchi',
  degree: 'B.Tech student in Computer Science',
  phone: '+91 9182424170',
  email: 'abhiyandrapu1106@gmail.com',
  linkedin: 'https://linkedin.com/in/abhijith-kumar-yandrapu-079899339/',
  github: 'https://github.com/AbhijithKumar-07',
};

// -------------------------------------------------------------
// Template Generation
// -------------------------------------------------------------
export function generateEmailSubject(company) {
  return `Application for Software Development Engineer (SDE) Opportunities at ${company}`;
}

export function generateEmailBody(name, company) {
  const greetingName = name && name.trim() ? name.trim() : 'Hiring Team';
  return `Hi ${greetingName},

I am Abhijith Kumar Yandrapu, a final-year B.Tech student in Computer Science at IIIT Ranchi, interested in SDE (Intern/FTE) opportunities at ${company}.

I have hands-on experience in full-stack development, building real-time collaborative applications, and developing scalable backend systems.

A quick snapshot of my profile:
Experience: Full Stack Developer Intern at Orion Eduverse and Software Development Intern at Hawk Aerospace.
Problem Solving: Codeforces (Max Rating: 1495), CodeChef 3-Star (1749), and LeetCode Knight (1961).
Tech Stack: C++, Java, Python, JavaScript, TypeScript, React.js, React Native, Next.js, Node.js, Express.js, MongoDB, Socket.io, and Docker.

I would appreciate it if you could consider my profile for suitable SDE opportunities at ${company}. I have attached my resume for your reference.

Thank you for your time and consideration.

Best regards,
Abhijith Kumar Yandrapu
+91 9182424170
abhiyandrapu1106@gmail.com
LinkedIn: https://linkedin.com/in/abhijith-kumar-yandrapu-079899339/
GitHub: https://github.com/AbhijithKumar-07`;
}

// -------------------------------------------------------------
// Helper: Extract company from email domain
// -------------------------------------------------------------
export function inferCompanyFromDomain(email) {
  if (!email || !email.includes('@')) return 'Company';
  const domain = email.split('@')[1].toLowerCase();
  const base = domain.split('.')[0];
  const commonWeb = ['gmail', 'yahoo', 'outlook', 'hotmail', 'proton', 'icloud'];
  if (commonWeb.includes(base)) return 'Company';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

// Helper: Extract name from email handle
export function inferNameFromEmail(email) {
  if (!email || !email.includes('@')) return 'Hiring Team';
  const handle = email.split('@')[0].toLowerCase();
  const generic = ['hr', 'recruiting', 'recruitment', 'talent', 'careers', 'jobs', 'info', 'contact', 'admin', 'team'];
  if (generic.includes(handle) || generic.some(g => handle.startsWith(g))) {
    return 'Hiring Team';
  }
  // Try to split on dot, underscore, or numbers
  const cleaned = handle.split(/[._\d]/)[0];
  if (cleaned.length >= 2) {
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  }
  return 'Hiring Team';
}

// -------------------------------------------------------------
// Sheet & CSV Parsing
// -------------------------------------------------------------
export async function fetchGoogleSheetCsv(url) {
  // Convert standard Google Sheet URL to direct CSV export
  // e.g. https://docs.google.com/spreadsheets/d/ID/edit?gid=0#gid=0 -> https://docs.google.com/spreadsheets/d/ID/export?format=csv&gid=0
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!match) throw new Error('Invalid Google Sheets URL.');
  const sheetId = match[1];

  let gid = '0';
  const gidMatch = url.match(/gid=([0-9]+)/);
  if (gidMatch) gid = gidMatch[1];

  const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
  const res = await fetch(exportUrl);
  if (!res.ok) {
    throw new Error(`Failed to download Google Sheet (${res.status} ${res.statusText}). Make sure the sheet link is set to "Anyone with the link can view".`);
  }
  return await res.text();
}

export function parseRowsFromCsvString(csvString) {
  const workbook = xlsx.read(csvString, { type: 'string' });
  const sheetName = workbook.SheetNames[0];
  return xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
}

export function parseRowsFromFile(filePath) {
  const workbook = xlsx.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  return xlsx.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: '' });
}

export function detectColumnsAndSanitize(rawRows) {
  if (!rawRows || rawRows.length === 0) return [];

  const headers = Object.keys(rawRows[0]);
  const emailRegex = /email|e-mail|mail|email_id|contact_email/i;
  const companyRegex = /company|organization|firm|employer|org/i;
  const nameRegex = /name|recruiter|hr_name|contact_name|first_name|full_name|hr/i;

  let emailKey = headers.find(h => emailRegex.test(h));
  let companyKey = headers.find(h => companyRegex.test(h));
  let nameKey = headers.find(h => nameRegex.test(h) && !emailRegex.test(h));

  // If email key not identified by header name, probe values in rows
  if (!emailKey) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const h of headers) {
      const matchCount = rawRows.slice(0, 10).filter(r => emailPattern.test(String(r[h]).trim())).length;
      if (matchCount >= 2) {
        emailKey = h;
        break;
      }
    }
  }

  if (!emailKey) {
    throw new Error(`Could not find an email column in the spreadsheet. Available headers: ${headers.join(', ')}`);
  }

  const validEmailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const sanitized = [];
  const seenEmails = new Set();

  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    const rawEmail = String(row[emailKey] || '').trim().toLowerCase();

    // Skip empty or invalid email rows
    if (!rawEmail || !validEmailRegex.test(rawEmail)) continue;

    // Deduplicate
    if (seenEmails.has(rawEmail)) continue;
    seenEmails.add(rawEmail);

    let company = companyKey ? String(row[companyKey] || '').trim() : '';
    company = company.replace(/^[\s*_\-—#]+|[\s*_\-—#]+$/g, '').trim();
    if (!company || company.length < 2) {
      company = inferCompanyFromDomain(rawEmail);
    } else {
      // Normalize casing if all lowercase or all uppercase
      if (company === company.toLowerCase() || (company === company.toUpperCase() && company.length > 3)) {
        company = company.charAt(0).toUpperCase() + company.slice(1).toLowerCase();
      }
    }

    let name = nameKey ? String(row[nameKey] || '').trim() : '';
    if (!name) name = inferNameFromEmail(rawEmail);

    sanitized.push({
      id: sanitized.length + 1,
      originalRow: i + 2, // 1-indexed Excel row
      email: rawEmail,
      company: company,
      name: name,
      status: 'pending', // 'pending' | 'sent' | 'failed'
      sentAt: null,
      error: null,
    });
  }

  // Sort and group by company name
  sanitized.sort((a, b) => a.company.localeCompare(b.company));
  sanitized.forEach((item, index) => {
    item.id = index + 1;
  });

  return sanitized;
}

// -------------------------------------------------------------
// Campaign State Persistence
// -------------------------------------------------------------
export function loadManifest() {
  if (fs.existsSync(MANIFEST_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    } catch {
      return null;
    }
  }
  return null;
}

export function saveManifest(manifest) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
}

// -------------------------------------------------------------
// Gmail Mailer via Nodemailer
// -------------------------------------------------------------
export function createTransporter() {
  const user = process.env.GMAIL_USER || 'abhiyandrapu1106@gmail.com';
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!pass) {
    throw new Error('GMAIL_APP_PASSWORD is not set in .env. Please configure your Gmail 16-character App Password.');
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: user,
      pass: pass,
    },
  });
}

export async function sendColdEmail({ to, name, company, transporter, dryRun = false }) {
  const subject = generateEmailSubject(company);
  const body = generateEmailBody(name, company);

  if (dryRun) {
    return { success: true, dryRun: true, messageId: 'dry-run-id' };
  }

  if (!fs.existsSync(BASE_RESUME_PATH)) {
    throw new Error(`Base resume not found at ${BASE_RESUME_PATH}. Please make sure assets/AbhijithKumar_Resume.pdf exists.`);
  }

  const mailOptions = {
    from: `"Abhijith Kumar Yandrapu" <${process.env.GMAIL_USER || 'abhiyandrapu1106@gmail.com'}>`,
    to: to,
    subject: subject,
    text: body,
    attachments: [
      {
        filename: 'AbhijithKumar_Resume.pdf',
        path: BASE_RESUME_PATH,
        contentType: 'application/pdf',
      },
    ],
  };

  const info = await transporter.sendMail(mailOptions);
  return { success: true, messageId: info.messageId };
}

// Helper: Post summary to Discord Webhook if configured
export async function notifyDiscord(content) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: content }),
    });
  } catch (err) {
    console.warn(`[Discord Webhook Warning] Could not send alert: ${err.message}`);
  }
}

// Helper: Jitter delay
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// -------------------------------------------------------------
// Batch Dispatch Runner
// -------------------------------------------------------------
export async function runBatch({ limit = 30, dryRun = false }) {
  const manifest = loadManifest();
  if (!manifest) {
    console.error('❌ No active campaign found. Initialize one first with: node scripts/cold-email-batch.mjs --init <file_or_url>');
    process.exit(1);
  }

  const pendingLeads = manifest.leads.filter(l => l.status === 'pending');
  if (pendingLeads.length === 0) {
    console.log('🎉 Campaign Complete! All leads in this spreadsheet have been emailed.');
    await notifyDiscord(`🎉 **Campaign Complete!** All ${manifest.leads.length} leads in campaign "${manifest.campaignId}" have been successfully contacted.`);
    return;
  }

  const batch = pendingLeads.slice(0, limit);
  console.log(`\n======================================================`);
  console.log(`🚀 Starting Cold Email Batch (${batch.length} leads) | DryRun: ${dryRun}`);
  console.log(`   Total Leads: ${manifest.leads.length} | Sent so far: ${manifest.leads.filter(l => l.status === 'sent').length} | Remaining: ${pendingLeads.length}`);
  console.log(`======================================================\n`);

  let transporter = null;
  if (!dryRun) {
    transporter = createTransporter();
  }

  let sentCount = 0;
  let failCount = 0;

  for (let i = 0; i < batch.length; i++) {
    const lead = batch[i];
    const progress = `[${i + 1}/${batch.length}]`;
    console.log(`${progress} Sending to ${lead.name} (${lead.email}) at ${lead.company}...`);

    try {
      const result = await sendColdEmail({
        to: lead.email,
        name: lead.name,
        company: lead.company,
        transporter: transporter,
        dryRun: dryRun,
      });

      lead.status = 'sent';
      lead.sentAt = new Date().toISOString();
      lead.error = null;
      sentCount++;
      console.log(`   ✅ Sent successfully!`);

      // Persist state after EVERY send so interruptions never cause duplicate emails
      manifest.lastRunAt = new Date().toISOString();
      saveManifest(manifest);

      // Jitter delay between emails (35 to 60s) to look human (skip if dry run or last email)
      if (!dryRun && i < batch.length - 1) {
        const delaySec = Math.floor(Math.random() * (55 - 35 + 1)) + 35;
        console.log(`   ⏳ Pacing delay: waiting ${delaySec}s before next email...`);
        await sleep(delaySec * 1000);
      }
    } catch (err) {
      lead.status = 'failed';
      lead.error = err.message;
      failCount++;
      console.error(`   ❌ Failed: ${err.message}`);
      saveManifest(manifest);
    }
  }

  const remaining = manifest.leads.filter(l => l.status === 'pending').length;
  const summaryMsg = `📬 **Daily Outreach Report**\n- **Sent Today:** ${sentCount}/${batch.length}\n- **Failed Today:** ${failCount}\n- **Total Completed:** ${manifest.leads.filter(l => l.status === 'sent').length}/${manifest.leads.length}\n- **Remaining Pending:** ${remaining} leads\n${remaining > 0 ? '⏰ Next batch scheduled for tomorrow.' : '🎉 Campaign is 100% complete!'}`;

  console.log(`\n======================================================`);
  console.log(`📊 Batch Summary:`);
  console.log(`   Sent: ${sentCount} | Failed: ${failCount} | Remaining in queue: ${remaining}`);
  console.log(`======================================================\n`);

  await notifyDiscord(summaryMsg);
}

// -------------------------------------------------------------
// CLI Handler
// -------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Job Hunter Batch Cold Email Specialist
Usage:
  node scripts/cold-email-batch.mjs --init <file_path_or_google_sheet_url> [--limit <N>]
  node scripts/cold-email-batch.mjs --send [--limit <N>] [--dry-run]
  node scripts/cold-email-batch.mjs --run-daily
  node scripts/cold-email-batch.mjs --status
  node scripts/cold-email-batch.mjs --single <email> [--company <Name>] [--name <Name>] [--dry-run]
    `);
    process.exit(0);
  }

  // STATUS
  if (args.includes('--status')) {
    const manifest = loadManifest();
    if (!manifest) {
      console.log('No active campaign found.');
      return;
    }
    const sent = manifest.leads.filter(l => l.status === 'sent').length;
    const pending = manifest.leads.filter(l => l.status === 'pending').length;
    const failed = manifest.leads.filter(l => l.status === 'failed').length;
    console.log(`\nCampaign: ${manifest.campaignId}`);
    console.log(`Source: ${manifest.source}`);
    console.log(`Created: ${manifest.createdAt}`);
    console.log(`Total Leads: ${manifest.leads.length}`);
    console.log(`Status: Sent: ${sent} | Pending: ${pending} | Failed: ${failed}`);
    return;
  }

  // SINGLE EMAIL (used by @email to: hr@company.com)
  if (args.includes('--single')) {
    const emailIdx = args.indexOf('--single') + 1;
    const targetEmail = args[emailIdx];
    if (!targetEmail) {
      console.error('Error: Please provide an email address after --single');
      process.exit(1);
    }

    let company = '';
    const compIdx = args.indexOf('--company');
    if (compIdx !== -1) company = args[compIdx + 1];
    if (!company) company = inferCompanyFromDomain(targetEmail);

    let name = '';
    const nameIdx = args.indexOf('--name');
    if (nameIdx !== -1) name = args[nameIdx + 1];
    if (!name) name = inferNameFromEmail(targetEmail);

    const dryRun = args.includes('--dry-run');
    console.log(`\nSending Single Cold Email to: ${name} (${targetEmail}) at ${company}`);
    console.log(`Subject: ${generateEmailSubject(company)}`);
    console.log(`Attachment: AbhijithKumar_Resume.pdf\n`);

    const transporter = dryRun ? null : createTransporter();
    const res = await sendColdEmail({
      to: targetEmail,
      name: name,
      company: company,
      transporter: transporter,
      dryRun: dryRun,
    });

    if (res.success) {
      console.log('✅ Single email sent successfully!');
    }
    return;
  }

  // INIT CAMPAIGN
  if (args.includes('--init')) {
    const srcIdx = args.indexOf('--init') + 1;
    const source = args[srcIdx];
    if (!source) {
      console.error('Error: Please provide a file path (.csv, .xlsx) or Google Sheets URL after --init');
      process.exit(1);
    }

    let rawRows = [];
    if (source.startsWith('http://') || source.startsWith('https://')) {
      console.log(`🌐 Downloading Google Sheet from ${source}...`);
      const csvStr = await fetchGoogleSheetCsv(source);
      rawRows = parseRowsFromCsvString(csvStr);
    } else {
      const fullPath = path.resolve(source);
      if (!fs.existsSync(fullPath)) {
        console.error(`Error: File not found at ${fullPath}`);
        process.exit(1);
      }
      console.log(`📂 Reading local file ${fullPath}...`);
      rawRows = parseRowsFromFile(fullPath);
    }

    const sanitizedLeads = detectColumnsAndSanitize(rawRows);
    if (sanitizedLeads.length === 0) {
      console.error('❌ No valid email leads found in the source document.');
      process.exit(1);
    }

    // Company breakdown
    const companyCounts = {};
    sanitizedLeads.forEach(l => {
      companyCounts[l.company] = (companyCounts[l.company] || 0) + 1;
    });

    const manifest = {
      campaignId: `campaign-${new Date().toISOString().slice(0, 10)}`,
      source: source,
      createdAt: new Date().toISOString(),
      lastRunAt: null,
      totalLeads: sanitizedLeads.length,
      dailyLimit: 30,
      companiesCount: Object.keys(companyCounts).length,
      leads: sanitizedLeads,
    };

    saveManifest(manifest);

    console.log(`\n✅ Campaign initialized successfully!`);
    console.log(`- Total Valid Leads: ${sanitizedLeads.length}`);
    console.log(`- Unique Companies: ${Object.keys(companyCounts).length}`);
    console.log(`- Saved Manifest: data/campaign_manifest.json`);
    console.log(`\nCompany sample:`);
    Object.entries(companyCounts).slice(0, 8).forEach(([comp, count]) => {
      console.log(`  • ${comp}: ${count} leads`);
    });
    console.log(`\nTo send today's batch: node scripts/cold-email-batch.mjs --send`);
    console.log(`To auto-schedule daily morning runs: node scripts/schedule-cold-email.mjs register --time 10:00\n`);
    return;
  }

  // SEND OR RUN-DAILY
  if (args.includes('--send') || args.includes('--run-daily')) {
    let limit = 30;
    const limIdx = args.indexOf('--limit');
    if (limIdx !== -1 && args[limIdx + 1]) {
      limit = parseInt(args[limIdx + 1], 10) || 30;
    }
    const dryRun = args.includes('--dry-run');
    await runBatch({ limit, dryRun });
    return;
  }
}

main().catch(err => {
  console.error(`Fatal Error: ${err.message}`);
  process.exit(1);
});
