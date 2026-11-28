import { readFileSync, existsSync, copyFileSync } from 'node:fs';
import { resolve, join, dirname, basename, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { inflateSync } from 'node:zlib';

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/make-pdf.mjs jobs/SLUG/resume.tex');
  process.exit(1);
}

const filePath = resolve(input);
if (!existsSync(filePath)) {
  console.error(`make-pdf error: file not found: ${input}`);
  process.exit(1);
}

const dir = dirname(filePath);
const ext = extname(filePath).toLowerCase();
const pdfPath = join(dir, basename(filePath, ext) + '.pdf');

function countPdfPages(path) {
  try {
    const data = readFileSync(path);
    const str = data.toString('latin1');
    const directMatches = (str.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
    if (directMatches > 0) return directMatches;

    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match, count = 0;
    while ((match = streamRegex.exec(str)) !== null) {
      try {
        const decomp = inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
        count += (decomp.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
      } catch {}
    }
    return count || 1;
  } catch {
    return 1;
  }
}

if (ext === '.tex') {
  // Validate that all 6 required sections exist and no unwanted sections are added
  const texContent = readFileSync(filePath, 'utf8');
  const REQUIRED_SECTIONS = [
    'Education',
    'Work Experience',
    'Projects',
    'Skills',
    'Achievements \\& Coding Profile',
    'Position of Responsibility'
  ];
  for (const s of REQUIRED_SECTIONS) {
    if (!texContent.includes(`\\section{${s}}`)) {
      console.error(`make-pdf validation error: Missing mandatory section: \\section{${s}}`);
      console.error('All 6 base sections must be preserved in every tailored resume.');
      process.exit(1);
    }
  }
  if (/\\section\{(Summary|Objective|Profile|Certifications|Overview)\}/i.test(texContent)) {
    console.error('make-pdf validation error: Prohibited extra section added (Summary/Objective/Profile).');
    console.error('Do not add extra sections as they cause 2-page overflow.');
    process.exit(1);
  }

  // Compile using standalone Tectonic LaTeX engine
  const tectonicPath = resolve('scripts/bin/tectonic.exe');
  if (!existsSync(tectonicPath)) {
    console.error(`make-pdf error: tectonic compiler not found at ${tectonicPath}`);
    process.exit(1);
  }

  try {
    execFileSync(tectonicPath, [filePath, '--outdir', dir], { stdio: 'pipe' });
  } catch (err) {
    console.error(`LaTeX compilation error: ${err.message}`);
    if (err.stderr) console.error(err.stderr.toString());
    process.exit(1);
  }
} else if (ext === '.html') {
  // Fallback to Puppeteer for HTML
  const puppeteer = (await import('puppeteer')).default;
  const browser = await puppeteer.launch();
  try {
    const page = await browser.newPage();
    const htmlContent = readFileSync(filePath, 'utf8');
    await page.setContent(htmlContent, { waitUntil: 'load' });
    await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
} else {
  console.error(`make-pdf error: unsupported file extension: ${ext}`);
  process.exit(1);
}

const pages = countPdfPages(pdfPath);

// Copy to user's Downloads folder for convenient opening
try {
  const homeDir = process.env.USERPROFILE || process.env.HOME;
  if (homeDir) {
    const downloadsPdf = join(homeDir, 'Downloads', 'resume.pdf');
    copyFileSync(pdfPath, downloadsPdf);
  }
} catch {}

console.log(JSON.stringify({ pdf: pdfPath, pages }));
