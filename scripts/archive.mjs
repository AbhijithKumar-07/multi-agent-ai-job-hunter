import { readdirSync, statSync, renameSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

const JOBS_DIR = 'jobs';
const ARCHIVE_DIR = 'jobs_archive';

const { values: args } = parseArgs({
  options: {
    list: { type: 'boolean' },
    archive: { type: 'string' },
    olderThanDays: { type: 'string' },
    clean: { type: 'boolean' },
  },
});

if (!existsSync(JOBS_DIR)) {
  console.log('No jobs/ directory found.');
  process.exit(0);
}

const entries = readdirSync(JOBS_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => {
    const fullPath = join(JOBS_DIR, d.name);
    const stat = statSync(fullPath);
    return { name: d.name, path: fullPath, mtime: stat.mtime };
  });

if (args.list || (!args.archive && !args.clean && !args.olderThanDays)) {
  console.log(`\nActive Jobs (${entries.length} folders in jobs/):`);
  entries.forEach((e, idx) => {
    console.log(`  ${idx + 1}. ${e.name} (${e.mtime.toISOString().split('T')[0]})`);
  });
  console.log('\nUsage:');
  console.log('  node scripts/archive.mjs --archive <folder-name>   # Moves folder to jobs_archive/');
  console.log('  node scripts/archive.mjs --olderThanDays 30       # Archives folders older than 30 days');
  console.log('  node scripts/archive.mjs --clean                  # Removes archived jobs\n');
  process.exit(0);
}

if (!existsSync(ARCHIVE_DIR)) {
  mkdirSync(ARCHIVE_DIR, { recursive: true });
}

if (args.archive) {
  const target = join(JOBS_DIR, args.archive);
  if (!existsSync(target)) {
    console.error(`Error: ${target} not found.`);
    process.exit(1);
  }
  const dest = join(ARCHIVE_DIR, args.archive);
  renameSync(target, dest);
  console.log(`Archived ${args.archive} -> ${dest}`);
}

if (args.olderThanDays) {
  const days = parseInt(args.olderThanDays, 10);
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  let count = 0;
  for (const e of entries) {
    if (e.mtime.getTime() < cutoff) {
      renameSync(e.path, join(ARCHIVE_DIR, e.name));
      console.log(`Archived ${e.name} (older than ${days} days)`);
      count++;
    }
  }
  console.log(`Total archived: ${count}`);
}
