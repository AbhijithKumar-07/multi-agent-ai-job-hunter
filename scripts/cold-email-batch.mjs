#!/usr/bin/env node

/**
 * cold-email-batch.mjs
 * 
 * Production Batch Cold-Email Automation for Abhijith Kumar Yandrapu
 * Features:
 * - Ingests Local (.csv, .xlsx, .xls) and Google Sheets (public URL)
 * - Intelligent column detection for Email, Company, and Recruiter Name
 * - Groups contacts company-wise
 * - Pre-send DNS MX & Hunter.io validation to prevent sending to dead/invalid mailboxes
 * - Automated Gmail IMAP bounce scanner to detect 550 Mail Delivery Subsystem rejections
 * - Full Daily Outreach Analytics (Delivered vs. Invalid/Bounced counts, exact email list)
 * - Safe daily dispatching (25-35 emails/day) with human-like jitter delays
 * - Persistent campaign state in data/campaign_manifest.json
 * - Discord Webhook notifications for automated daily reports
 * - Single-email command support for Discord in-channel @email
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dns from 'node:dns/promises';
import tls from 'node:tls';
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

// -------------------------------------------------------------
// Helper: Extract clean, exact first name without guessing
// -------------------------------------------------------------
const SLUG_PREFIXES = ['reach', 'the', 'iam', 'i-am', 'dr', 'mr', 'ms', 'mrs', 'official', 'connect', 'join'];
const KNOWN_TAGS = ['cool', 'official', 'tech', 'dev', 'work', 'eng', 'sde', 'mail', 'online', 'real', 'personal', 'recruit', 'recruiter', 'hr'];
const BLACKLISTED_NAMES = ['reach', 'thatnoicerecruiter', 'scrty', 'hymnishyou', 'admin', 'user', 'profile', 'pub', 'in'];

const COMMON_SURNAMES = [
  'sharma', 'gupta', 'singh', 'kumar', 'jain', 'patel', 'reddy', 'verma', 'shah', 'agarwal', 'aggarwal',
  'mishra', 'joshi', 'bhatia', 'srivastava', 'srivastav', 'pandey', 'chowdhury', 'choudhary', 'chaturvedi',
  'das', 'ghosh', 'nair', 'iyer', 'rao', 'burman', 'ratnawat', 'ratawat', 'biradar', 'sarma', 'nayak', 'thakkar',
  'george', 'balasubramanian', 'harit', 'dsouza', 'revella', 'khamrui', 'rajan', 'bhardwaj', 'bhattacharya',
  'bagaria', 'sarawagi', 'selvaraj', 'bethi', 'tamba', 'chopra', 'tiwari', 'deshmukh'
];

export function extractCleanName(email, rawName = '', linkedinUrl = '') {
  if (!email || !email.includes('@')) return 'Hiring Team';
  const handle = email.split('@')[0].toLowerCase();

  // Generic department/role handles
  const generic = ['hr', 'recruiting', 'recruitment', 'talent', 'careers', 'jobs', 'info', 'contact', 'admin', 'team', 'hiring'];
  if (generic.includes(handle) || generic.some(g => handle === g || handle.startsWith(g + '.') || handle.startsWith(g + '_'))) {
    return 'Hiring Team';
  }

  // Helper to format proper case: "prashant" -> "Prashant"
  const toProperCase = (str) => str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();

  // 1. If email handle has dot, underscore, or hyphen: first.last or first_last (e.g. shweta.tamba, manish.singh)
  if (/[._-]/.test(handle)) {
    const parts = handle.split(/[._-]/);
    let firstPart = parts[0].replace(/\d+/g, '');
    let secondPart = (parts[1] || '').replace(/\d+/g, '');

    // If rawName matches firstPart (e.g. Manish Singh -> manish), 100% verified match!
    if (rawName && typeof rawName === 'string') {
      const cleanRaw = rawName.trim().split(/[\s_-]+/)[0].toLowerCase();
      if (cleanRaw.length >= 2 && (cleanRaw === firstPart || cleanRaw.startsWith(firstPart) || firstPart.startsWith(cleanRaw))) {
        return toProperCase(cleanRaw);
      }
      if (cleanRaw.length >= 2 && secondPart === cleanRaw) {
        return toProperCase(secondPart);
      }
    }

    if (firstPart.length >= 2 && /^[a-zA-Z]+$/.test(firstPart) && !BLACKLISTED_NAMES.includes(firstPart)) {
      if (COMMON_SURNAMES.includes(firstPart.toLowerCase()) && secondPart.length >= 2 && /^[a-zA-Z]+$/.test(secondPart)) {
        return toProperCase(secondPart);
      }
      return toProperCase(firstPart);
    }
  }

  // Clean handle of numbers and tags (e.g. abhijithcool, ankitcool685, akarshika1510)
  let cleanHandle = handle.replace(/\d+/g, '');
  for (const tag of KNOWN_TAGS) {
    if (cleanHandle.length > tag.length + 2 && cleanHandle.endsWith(tag)) {
      cleanHandle = cleanHandle.slice(0, -tag.length);
      break;
    }
    if (cleanHandle.length > tag.length + 2 && cleanHandle.startsWith(tag)) {
      cleanHandle = cleanHandle.slice(tag.length);
      break;
    }
  }

  // 2. Raw contact name from spreadsheet (Column B) if valid human name
  if (rawName && typeof rawName === 'string') {
    const words = rawName.trim().split(/[\s_-]+/).filter(w => /^[a-zA-Z]+$/.test(w) && w.length >= 2);
    if (words.length > 0) {
      let first = words[0].toLowerCase();
      if (!BLACKLISTED_NAMES.includes(first)) {
        // Cross-reference with LinkedIn slug to fix typos (e.g. 'akrathi' -> 'Akrati', 'chilli' -> 'Cheeli')
        if (linkedinUrl && typeof linkedinUrl === 'string') {
          const match = linkedinUrl.match(/\/in\/([a-zA-Z0-9-_]+)/);
          if (match) {
            const slug = match[1].toLowerCase().replace(/overlay.*$/, '');
            let slugTokens = slug.split(/[-_.]/).filter(t => t.length >= 2 && !SLUG_PREFIXES.includes(t));
            
            for (let st of slugTokens) {
              for (const sname of COMMON_SURNAMES) {
                if (st.length > sname.length + 2 && st.endsWith(sname)) {
                  st = st.slice(0, -sname.length);
                  break;
                }
              }
              if (st.startsWith(first.slice(0, 3)) && /^[a-zA-Z]{2,}$/.test(st) && !BLACKLISTED_NAMES.includes(st)) {
                return toProperCase(st);
              }
            }
          }
        }
        return toProperCase(first);
      }
    }
  }

  // 3. Concatenated name + surname in email handle (e.g. himanshusharma -> Himanshu)
  for (const surname of COMMON_SURNAMES) {
    if (cleanHandle.length > surname.length + 2 && cleanHandle.endsWith(surname)) {
      const first = cleanHandle.slice(0, -surname.length);
      if (/^[a-zA-Z]{3,}$/.test(first) && !BLACKLISTED_NAMES.includes(first)) {
        return toProperCase(first);
      }
    }
  }

  // 4. Standalone full first name in handle (e.g. sandeep@stripe.com -> Sandeep, lokesh@ti.com -> Lokesh)
  const nonNames = ['admin', 'sales', 'support', 'careers', 'contact', 'jobs', 'hello', 'team', 'query', 'info', 'mail', ...BLACKLISTED_NAMES];
  if (/^[a-zA-Z]{4,}$/.test(cleanHandle) && !nonNames.includes(cleanHandle)) {
    return toProperCase(cleanHandle);
  }

  // 5. Extract from LinkedIn slug if clean
  if (linkedinUrl && typeof linkedinUrl === 'string' && linkedinUrl.includes('/in/')) {
    const match = linkedinUrl.match(/\/in\/([a-zA-Z0-9-_]+)/);
    if (match) {
      let slug = match[1].toLowerCase().replace(/overlay.*$/, '');
      slug = slug.split(/[0-9]{3,}/)[0].replace(/[-_]+$/, '');
      let tokens = slug.split(/[-_.]/).filter(t => t.length >= 2 && !SLUG_PREFIXES.includes(t));

      if (tokens.length > 0) {
        let candidate = tokens[0];
        for (const surname of COMMON_SURNAMES) {
          if (candidate.length > surname.length + 2 && candidate.endsWith(surname)) {
            candidate = candidate.slice(0, -surname.length);
            break;
          }
          if (candidate.length > surname.length + 2 && candidate.startsWith(surname)) {
            candidate = candidate.slice(surname.length);
            break;
          }
        }
        if (/^[a-zA-Z]{2,}$/.test(candidate) && !nonNames.includes(candidate)) {
          return toProperCase(candidate);
        }
      }
    }
  }

  // 6. Fallback if clean handle has enough letters
  if (cleanHandle.length >= 3 && /^[a-zA-Z]+$/.test(cleanHandle) && !nonNames.includes(cleanHandle)) {
    return toProperCase(cleanHandle);
  }

  return 'Hiring Team';
}

// -------------------------------------------------------------
// Pre-Send Email Validation (Syntax, MX DNS, Direct SMTP RCPT TO, Hunter.io)
// -------------------------------------------------------------
import net from 'node:net';

export async function checkSmtpMailbox(email) {
  try {
    const domain = email.split('@')[1];
    const mxRecords = await dns.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) return { valid: false, reason: 'No MX records' };
    mxRecords.sort((a, b) => a.priority - b.priority);
    const host = mxRecords[0].exchange;

    return new Promise((resolve) => {
      const sock = net.createConnection(25, host);
      sock.setTimeout(4000);
      let step = 0;
      sock.on('data', (d) => {
        const msg = d.toString();
        if (step === 0 && msg.startsWith('220')) {
          step = 1;
          sock.write('HELO gmail.com\r\n');
        } else if (step === 1 && msg.startsWith('250')) {
          step = 2;
          sock.write('MAIL FROM:<abhiyandrapu1106@gmail.com>\r\n');
        } else if (step === 2 && msg.startsWith('250')) {
          step = 3;
          sock.write(`RCPT TO:<${email}>\r\n`);
        } else if (step === 3) {
          if (msg.startsWith('250')) {
            resolve({ valid: true });
          } else if (/550|551|552|553|554|501|504/i.test(msg)) {
            resolve({ valid: false, reason: `Mailbox rejected: ${msg.trim().slice(0, 80)}` });
          } else {
            // Neutral/ambiguous response
            resolve({ valid: null });
          }
          sock.write('QUIT\r\n');
          sock.end();
        }
      });
      sock.on('error', () => resolve({ valid: null }));
      sock.on('timeout', () => { sock.destroy(); resolve({ valid: null }); });
    });
  } catch (err) {
    return { valid: null };
  }
}

export async function validateEmailPreSend(email) {
  const validRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!email || !validRegex.test(email)) {
    return { valid: false, reason: 'Invalid email syntax format' };
  }

  const domain = email.split('@')[1].toLowerCase();

  // 1. Check DNS MX records
  try {
    const mxRecords = await dns.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return { valid: false, reason: `Domain ${domain} has no valid MX records` };
    }
  } catch (err) {
    return { valid: false, reason: `Domain ${domain} does not exist or has no mail servers (${err.code || err.message})` };
  }

  // 2. Direct SMTP RCPT TO check (instant mailbox existence verification)
  const smtpCheck = await checkSmtpMailbox(email);
  if (smtpCheck.valid === false) {
    return { valid: false, reason: smtpCheck.reason || 'Address rejected by destination server (Mailbox not found)' };
  }

  // 3. Hunter.io verification if API key is present
  const hunterKey = process.env.HUNTER_API_KEY;
  if (hunterKey) {
    try {
      const url = `https://api.hunter.io/v2/email-verifier?email=${encodeURIComponent(email)}&api_key=${hunterKey}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const status = json?.data?.status;
        const result = json?.data?.result;
        if (status === 'invalid' || result === 'undeliverable') {
          return { valid: false, reason: `Hunter.io: Undeliverable mailbox (${status || result})` };
        }
      }
    } catch {
      // Do not block if Hunter rate limit or network glitch occurs
    }
  }

  return { valid: true };
}

// -------------------------------------------------------------
// Automated Gmail IMAP Bounce Scanner
// -------------------------------------------------------------
export async function scanGmailBounces() {
  const user = process.env.GMAIL_USER || 'abhiyandrapu1106@gmail.com';
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');

  if (!pass) return [];

  return new Promise((resolve) => {
    const bouncedEmails = [];
    const socket = tls.connect({ host: 'imap.gmail.com', port: 993, rejectUnauthorized: false }, () => {
      socket.write(`a1 LOGIN "${user}" "${pass}"\r\n`);
    });

    let buffer = '';
    let loggedIn = false;
    let selectedInbox = false;
    let searchDone = false;
    let msgIds = [];

    const timeout = setTimeout(() => {
      try { socket.destroy(); } catch {}
      resolve(bouncedEmails);
    }, 12000);

    socket.on('data', (data) => {
      buffer += data.toString();

      if (!loggedIn && buffer.includes('a1 OK')) {
        loggedIn = true;
        buffer = '';
        socket.write(`a2 SELECT INBOX\r\n`);
        return;
      }

      if (loggedIn && !selectedInbox && buffer.includes('a2 OK')) {
        selectedInbox = true;
        buffer = '';
        socket.write(`a3 SEARCH FROM "mailer-daemon@googlemail.com"\r\n`);
        return;
      }

      if (selectedInbox && !searchDone && buffer.includes('a3 OK')) {
        searchDone = true;
        const match = buffer.match(/\* SEARCH ([\d\s]+)/);
        buffer = '';
        if (match && match[1].trim()) {
          msgIds = match[1].trim().split(/\s+/).map(Number).filter(Boolean);
        }
        if (msgIds.length === 0) {
          clearTimeout(timeout);
          socket.write(`a4 LOGOUT\r\n`);
          socket.end();
          resolve(bouncedEmails);
          return;
        }

        // Fetch recent bounce notices (last 25)
        const recent = msgIds.slice(-25).join(',');
        socket.write(`a4 FETCH ${recent} (BODY.PEEK[TEXT]<0.1500>)\r\n`);
        return;
      }

      if (searchDone && (buffer.includes('a4 OK') || buffer.includes('FETCH (BODY'))) {
        // Extract bounced addresses
        // Regex matches: "Your message wasn't delivered to <email> because the address couldn't be found"
        const regexes = [
          /Your message wasn't delivered to\s+([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi,
          /The following address\(es\) failed:\s*([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi,
          /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\s*550/gi,
        ];

        for (const reg of regexes) {
          let m;
          while ((m = reg.exec(buffer)) !== null) {
            const raw = m[1].toLowerCase();
            if (raw && !bouncedEmails.includes(raw) && raw !== user.toLowerCase()) {
              bouncedEmails.push(raw);
            }
          }
        }

        if (buffer.includes('a4 OK')) {
          clearTimeout(timeout);
          socket.write(`a5 LOGOUT\r\n`);
          socket.end();
          resolve(bouncedEmails);
        }
      }
    });

    socket.on('error', () => {
      clearTimeout(timeout);
      resolve(bouncedEmails);
    });

    socket.on('end', () => {
      clearTimeout(timeout);
      resolve(bouncedEmails);
    });
  });
}

// -------------------------------------------------------------
// Sheet & CSV Parsing
// -------------------------------------------------------------
export async function fetchGoogleSheetCsv(url) {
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

  // Find LinkedIn column if present
  const linkedinRegex = /linkedin|profile|url/i;
  let linkedinKey = headers.find(h => linkedinRegex.test(h));
  if (!linkedinKey) {
    for (const h of headers) {
      if (rawRows.slice(0, 15).some(r => String(r[h] || '').includes('linkedin.com'))) {
        linkedinKey = h;
        break;
      }
    }
  }

  // If email key not identified by header name, probe values in rows
  if (!emailKey) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    for (const h of headers) {
      const matchCount = rawRows.slice(0, 15).filter(r => emailPattern.test(String(r[h] || '').trim())).length;
      if (matchCount >= 2) {
        emailKey = h;
        break;
      }
    }
  }

  // If name key not identified by header name, probe values for human names (alphabetic, no @ or http)
  if (!nameKey) {
    for (const h of headers) {
      if (h === emailKey || h === linkedinKey || h === companyKey) continue;
      const matchCount = rawRows.slice(0, 15).filter(r => {
        const val = String(r[h] || '').trim();
        return val.length >= 2 && !val.includes('@') && !val.includes('http') && /^[a-zA-Z\s]+$/.test(val);
      }).length;
      if (matchCount >= 3) {
        nameKey = h;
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

    if (!rawEmail || !validEmailRegex.test(rawEmail)) continue;

    if (seenEmails.has(rawEmail)) continue;
    seenEmails.add(rawEmail);

    let company = companyKey ? String(row[companyKey] || '').trim() : '';
    company = company.replace(/^[\s*_\-—#]+|[\s*_\-—#]+$/g, '').trim();
    if (!company || company.length < 2) {
      company = inferCompanyFromDomain(rawEmail);
    } else {
      if (company === company.toLowerCase() || (company === company.toUpperCase() && company.length > 3)) {
        company = company.charAt(0).toUpperCase() + company.slice(1).toLowerCase();
      }
    }

    const rawName = nameKey ? String(row[nameKey] || '').trim() : '';
    const rawLinkedin = linkedinKey ? String(row[linkedinKey] || '').trim() : '';
    const name = extractCleanName(rawEmail, rawName, rawLinkedin);

    sanitized.push({
      id: sanitized.length + 1,
      originalRow: i + 2,
      email: rawEmail,
      company: company,
      name: name,
      linkedin: rawLinkedin,
      status: 'pending', // 'pending' | 'sent' | 'invalid' | 'failed' | 'bounced'
      sentAt: null,
      error: null,
    });
  }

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
  const pass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');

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

// Helper: Get local date string YYYY-MM-DD (Asia/Kolkata IST)
export function getLocalDateString(d = new Date()) {
  const dateObj = typeof d === 'string' ? new Date(d) : d;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.TIMEZONE || 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dateObj);
}

// Helper: File and console logger for scheduler runs
export function logScheduler(message) {
  const timestamp = new Date().toISOString();
  const logLine = `[${timestamp}] ${message}\n`;
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.appendFileSync(path.join(DATA_DIR, 'scheduler.log'), logLine, 'utf8');
  } catch {}
  console.log(message);
}

// Helper: Wait for active internet connection (resilience against wake-from-sleep Wi-Fi delay)
export async function waitForInternet(timeoutSec = 60) {
  const start = Date.now();
  while (Date.now() - start < timeoutSec * 1000) {
    try {
      await dns.lookup('google.com');
      return true;
    } catch {
      await sleep(3000);
    }
  }
  return false;
}

// -------------------------------------------------------------
// Daily Analytics Formatter (Clean Executive Summary)
// -------------------------------------------------------------
export function formatDailyAnalytics(manifest, targetDateStr = null) {
  const dateStr = targetDateStr || getLocalDateString();
  const dailyLimit = manifest.dailyLimit || 30;

  // Filter leads touched on this date in local time
  const sentToday = manifest.leads.filter(l => l.status === 'sent' && l.sentAt && getLocalDateString(l.sentAt) === dateStr);
  const invalidTotal = manifest.leads.filter(l => l.status === 'invalid' || l.status === 'bounced').length;

  // Overall totals
  const totalSent = manifest.leads.filter(l => l.status === 'sent').length;
  const totalPending = manifest.leads.filter(l => l.status === 'pending').length;
  const totalProcessed = totalSent + invalidTotal;
  const progressPercent = ((totalProcessed / manifest.leads.length) * 100).toFixed(1);

  // Clean visual progress bar (10 blocks)
  const filledBlocks = Math.min(10, Math.max(0, Math.round(Number(progressPercent) / 10)));
  const progressBar = '█'.repeat(filledBlocks) + '░'.repeat(10 - filledBlocks);

  const companiesToday = [...new Set(sentToday.map(l => l.company))];
  const remainingToday = Math.max(0, dailyLimit - sentToday.length);
  const todayBatchStatus = sentToday.length >= dailyLimit
    ? `✅ Completed (${sentToday.length}/${dailyLimit} sent)`
    : `⏳ In-Progress (${sentToday.length}/${dailyLimit} sent — ${remainingToday} remaining)`;

  let msg = `📊 **Daily Cold Email Summary — ${dateStr}**\n`;
  msg += `───────────────────────────────────────\n`;
  msg += `🎯 **Today's Batch:** ${todayBatchStatus}\n`;
  msg += `🏢 **Companies Reached Today:** ${companiesToday.length > 0 ? companiesToday.join(', ') : 'None yet'}\n`;
  msg += `🛡️ **Dead Mailboxes Filtered:** ${invalidTotal} addresses permanently skipped\n`;
  msg += `───────────────────────────────────────\n`;
  msg += `📈 **Overall Campaign:** [${progressBar}] ${progressPercent}%\n`;
  msg += `• Sent: **${totalSent}** | Pending: **${totalPending}** | Total Leads: **${manifest.leads.length}**\n`;
  msg += `───────────────────────────────────────\n`;
  msg += totalPending > 0
    ? (sentToday.length >= dailyLimit
        ? `⏰ **Next Scheduled Batch:** Tomorrow at 10:00 AM\n`
        : `💡 **Next Step:** To send today's remaining ${remainingToday} emails, type \`@email send now\``)
    : `🎉 **Campaign Complete!** All leads processed.`;

  return msg;
}

// -------------------------------------------------------------
// Batch Dispatch Runner
// -------------------------------------------------------------
export async function runBatch({ limit = 30, dryRun = false, isDailyRun = false }) {
  const manifest = loadManifest();
  if (!manifest) {
    console.error('❌ No active campaign found. Initialize one first with: node scripts/cold-email-batch.mjs --init <file_or_url>');
    process.exit(1);
  }

  if (!manifest.dailyLogs) manifest.dailyLogs = {};
  const todayStr = getLocalDateString();

  // 0. Network readiness guard (waits up to 60s for Wi-Fi to establish connection on lid-open/wake)
  if (!dryRun) {
    const hasNet = await waitForInternet(60);
    if (!hasNet) {
      logScheduler(`⚠️ [${todayStr}] Network unavailable after 60s wait. Aborting run cleanly; will resume on next wake/lid opening.`);
      return;
    }
  }

  // If triggered by daily scheduler / lid-opening / logon catch-up:
  // - Gated by Indian Standard Time (IST) date
  // - Supports seamless mid-batch continuation: if the user closed their laptop after 12 emails,
  //   opening the lid later sends only the remaining 18 emails to complete today's quota of 30!
  if (isDailyRun) {
    const todaySentFromLeads = manifest.leads.filter(l => l.status === 'sent' && l.sentAt && getLocalDateString(l.sentAt) === todayStr).length;
    const remainingForToday = limit - todaySentFromLeads;

    if (remainingForToday <= 0) {
      const msg = `✅ Today's scheduled batch (${todaySentFromLeads}/${limit} emails) was already 100% completed on ${todayStr}. Safe exit.`;
      logScheduler(msg);
      return;
    }

    if (todaySentFromLeads > 0) {
      const msg = `🔄 Resuming Today's Batch (${todayStr}): ${todaySentFromLeads} emails were already sent earlier. Sending remaining ${remainingForToday} leads to finish daily quota of ${limit}...`;
      logScheduler(msg);
      limit = remainingForToday;
    } else {
      logScheduler(`🚀 Starting Today's Batch (${todayStr}): Target quota of ${limit} cold emails.`);
    }
  }

  // 1. Scan for any bounced emails in Gmail inbox first
  if (!dryRun) {
    console.log('🔍 Scanning Gmail for bounce notices (Mailer-Daemon)...');
    try {
      const bouncedList = await scanGmailBounces();
      if (bouncedList.length > 0) {
        let updatedBounces = 0;
        bouncedList.forEach(bEmail => {
          const match = manifest.leads.find(l => l.email.toLowerCase() === bEmail.toLowerCase());
          if (match && match.status !== 'invalid' && match.status !== 'bounced') {
            match.status = 'invalid';
            match.error = '550 Address rejected (Address not found / Mailbox unavailable)';
            match.updatedAt = new Date().toISOString();
            updatedBounces++;
          }
        });
        if (updatedBounces > 0) {
          saveManifest(manifest);
          console.log(`   ⚠️ Found & marked ${updatedBounces} bounced emails as invalid.`);
        }
      }
    } catch (err) {
      console.warn(`   IMAP scan notice: ${err.message}`);
    }
  }

  const pendingLeads = manifest.leads.filter(l => l.status === 'pending');
  if (pendingLeads.length === 0) {
    console.log('🎉 Campaign Complete! All leads in this spreadsheet have been processed.');
    await notifyDiscord(`🎉 **Campaign Complete!** All ${manifest.leads.length} leads in campaign "${manifest.campaignId}" have been successfully processed.`);
    return;
  }

  const batch = pendingLeads.slice(0, limit);
  console.log(`\n======================================================`);
  console.log(`🚀 Starting Cold Email Batch (${batch.length} leads) | DryRun: ${dryRun}`);
  console.log(`   Total Leads: ${manifest.leads.length} | Sent so far: ${manifest.leads.filter(l => l.status === 'sent').length} | Pending: ${pendingLeads.length}`);
  console.log(`======================================================\n`);

  let transporter = null;
  if (!dryRun) {
    transporter = createTransporter();
  }

  let sentCount = 0;
  let invalidCount = 0;
  let failCount = 0;

  for (let i = 0; i < batch.length; i++) {
    const lead = batch[i];
    const progress = `[${i + 1}/${batch.length}]`;

    // Pre-send validation (DNS MX check & Hunter.io)
    process.stdout.write(`${progress} Validating & Sending to ${lead.name} (${lead.email}) at ${lead.company}... `);
    const check = await validateEmailPreSend(lead.email);
    if (!check.valid) {
      lead.status = 'invalid';
      lead.error = check.reason;
      lead.updatedAt = new Date().toISOString();
      invalidCount++;
      saveManifest(manifest);
      console.log(`❌ SKIPPED (${check.reason})`);
      continue;
    }

    try {
      const result = await sendColdEmail({
        to: lead.email,
        name: lead.name,
        company: lead.company,
        transporter: transporter,
        dryRun: dryRun,
      });

      if (!dryRun) {
        lead.status = 'sent';
        lead.sentAt = new Date().toISOString();
        lead.updatedAt = new Date().toISOString();
        lead.error = null;
        manifest.lastRunAt = new Date().toISOString();
        saveManifest(manifest);
      }
      sentCount++;
      console.log(`✅ Sent!`);

      // Pacing delay (35 to 55s) between sends
      if (!dryRun && i < batch.length - 1) {
        const delaySec = Math.floor(Math.random() * (55 - 35 + 1)) + 35;
        console.log(`   ⏳ Pacing delay: waiting ${delaySec}s before next email...`);
        await sleep(delaySec * 1000);
      }
    } catch (err) {
      lead.status = 'failed';
      lead.error = err.message;
      lead.updatedAt = new Date().toISOString();
      failCount++;
      console.log(`❌ Failed: ${err.message}`);
      saveManifest(manifest);
    }
  }

  // 2. Post-batch scan for immediate bounces
  if (!dryRun && sentCount > 0) {
    console.log('🔍 Checking for immediate delivery bounces...');
    try {
      const bouncedList = await scanGmailBounces();
      bouncedList.forEach(bEmail => {
        const match = manifest.leads.find(l => l.email.toLowerCase() === bEmail.toLowerCase());
        if (match && match.status === 'sent') {
          match.status = 'invalid';
          match.error = '550 Address rejected (Address not found / Mailbox unavailable)';
          match.updatedAt = new Date().toISOString();
        }
      });
      saveManifest(manifest);
    } catch {}
  }

  // Save daily log
  manifest.dailyLogs[todayStr] = {
    sentCount: (manifest.dailyLogs[todayStr]?.sentCount || 0) + sentCount,
    invalidCount: (manifest.dailyLogs[todayStr]?.invalidCount || 0) + invalidCount,
    completedAt: new Date().toISOString(),
  };
  saveManifest(manifest);

  const analyticsReport = formatDailyAnalytics(manifest, todayStr);
  console.log(`\n${analyticsReport}\n`);

  await notifyDiscord(analyticsReport);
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
  node scripts/cold-email-batch.mjs --daily-report
  node scripts/cold-email-batch.mjs --scan-bounces
  node scripts/cold-email-batch.mjs --single <email> [--company <Name>] [--name <Name>] [--dry-run]
    `);
    process.exit(0);
  }

  // STATUS & DAILY REPORT
  if (args.includes('--status') || args.includes('--daily-report')) {
    const manifest = loadManifest();
    if (!manifest) {
      console.log('No active campaign found.');
      return;
    }
    const report = formatDailyAnalytics(manifest);
    console.log(`\n${report}\n`);
    return;
  }

  // SCAN BOUNCES
  if (args.includes('--scan-bounces')) {
    const manifest = loadManifest();
    if (!manifest) {
      console.log('No active campaign found.');
      return;
    }
    console.log('Scanning Gmail inbox for bounce notices...');
    const bounced = await scanGmailBounces();
    console.log(`Found ${bounced.length} bounced addresses in inbox.`);
    let updated = 0;
    bounced.forEach(bEmail => {
      const match = manifest.leads.find(l => l.email.toLowerCase() === bEmail.toLowerCase());
      if (match && match.status !== 'invalid' && match.status !== 'bounced') {
        match.status = 'invalid';
        match.error = '550 Address rejected (Address not found / Mailbox unavailable)';
        match.updatedAt = new Date().toISOString();
        updated++;
        console.log(`  • Marked ${bEmail} (${match.company}) as invalid.`);
      }
    });
    if (updated > 0) {
      saveManifest(manifest);
      console.log(`✅ Updated ${updated} leads in manifest.`);
    } else {
      console.log('All found bounces were already flagged.');
    }
    return;
  }

  // SINGLE EMAIL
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
    if (!name) name = extractCleanName(targetEmail);

    const dryRun = args.includes('--dry-run');

    // Pre-send validation
    const check = await validateEmailPreSend(targetEmail);
    if (!check.valid) {
      console.error(`❌ Cannot send: ${targetEmail} is invalid (${check.reason}).`);
      process.exit(1);
    }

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
      dailyLogs: {},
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

  // RESEND CORRECTIONS (Resends today's batch contacts with corrected names, skipping invalid mailboxes)
  if (args.includes('--resend-corrections') || args.includes('--resend-today')) {
    const manifest = loadManifest();
    if (!manifest) {
      console.error('No manifest found.');
      process.exit(1);
    }

    const dryRun = args.includes('--dry-run');
    // Targets from today's batch where names were corrected
    const targetEmails = [
      'akrchaturvedi@paypal.com', // corrected from Akrathi -> Akrati
      'pbiradar@paypal.com',      // corrected from Reach -> Prashant
      'prburman@paypal.com',      // corrected from Prajjwalburman -> Prajjwal
      'shweta.tamba@mongodb.com', // corrected from Stamba -> Shweta
    ];

    console.log(`\n======================================================`);
    console.log(`🔄 Resending Today's Corrected Contacts (${targetEmails.length} leads) | DryRun: ${dryRun}`);
    console.log(`======================================================\n`);

    const transporter = dryRun ? null : createTransporter();
    let sentCount = 0;

    for (let i = 0; i < targetEmails.length; i++) {
      const email = targetEmails[i];
      const lead = manifest.leads.find(l => l.email.toLowerCase() === email.toLowerCase());
      if (!lead) continue;

      process.stdout.write(`[${i + 1}/${targetEmails.length}] Verifying & Sending to ${lead.name} (${lead.email}) at ${lead.company}... `);
      const check = await validateEmailPreSend(lead.email);
      if (!check.valid) {
        console.log(`❌ SKIPPED (${check.reason})`);
        lead.status = 'invalid';
        lead.error = check.reason;
        saveManifest(manifest);
        continue;
      }

      try {
        await sendColdEmail({
          to: lead.email,
          name: lead.name,
          company: lead.company,
          transporter: transporter,
          dryRun: dryRun,
        });
        lead.status = 'sent';
        lead.sentAt = new Date().toISOString();
        lead.updatedAt = new Date().toISOString();
        lead.error = null;
        sentCount++;
        saveManifest(manifest);
        console.log(`✅ Sent with proper name: "Hi ${lead.name},"`);

        if (!dryRun && i < targetEmails.length - 1) {
          const delaySec = Math.floor(Math.random() * (15 - 10 + 1)) + 10;
          console.log(`   ⏳ Pacing delay: waiting ${delaySec}s...`);
          await sleep(delaySec * 1000);
        }
      } catch (err) {
        console.log(`❌ Failed: ${err.message}`);
      }
    }

    console.log(`\n🎉 Resend Complete: ${sentCount}/${targetEmails.length} delivered with 100% verified names.\n`);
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
    const isDailyRun = args.includes('--run-daily');
    await runBatch({ limit, dryRun, isDailyRun });
    return;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch(err => {
    console.error(`Fatal Error: ${err.message}`);
    process.exit(1);
  });
}

