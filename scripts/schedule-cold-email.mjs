#!/usr/bin/env node

/**
 * schedule-cold-email.mjs
 * 
 * Manages Windows Task Scheduler for the Job Hunter Cold Email automation.
 * Runs in the background every morning automatically without needing Discord or terminal open.
 */

import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BATCH_SCRIPT = path.join(ROOT_DIR, 'scripts', 'cold-email-batch.mjs');
const TASK_NAME = 'JobHunterColdEmail';

function getArgs() {
  const args = process.argv.slice(2);
  const action = args[0] || 'status';
  let time = '10:00';
  const timeIdx = args.indexOf('--time');
  if (timeIdx !== -1 && args[timeIdx + 1]) {
    time = args[timeIdx + 1];
  }
  return { action, time };
}

function registerTask(time) {
  console.log(`\n⏰ Registering Windows Daily Task: "${TASK_NAME}" at ${time}...`);
  // Node executable path
  const nodeExe = process.execPath;
  const taskRunCommand = `\\"${nodeExe}\\" \\"${BATCH_SCRIPT}\\" --run-daily`;

  try {
    const cmd = `schtasks /Create /SC DAILY /TN "${TASK_NAME}" /TR "${taskRunCommand}" /ST ${time} /F`;
    const output = execSync(cmd, { encoding: 'utf8' });
    console.log(`✅ Success:\n${output}`);

    // Enhance task with resilient laptop settings:
    // - StartWhenAvailable: if laptop was sleeping or closed at 10 AM, run immediately upon wake/power-on
    // - AllowStartIfOnBatteries & DontStopIfGoingOnBatteries: runs on battery power
    // - RunOnlyIfNetworkAvailable: waits for active internet/Wi-Fi connection
    try {
      const psCmd = `powershell -NoProfile -Command "$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable; Set-ScheduledTask -TaskName \\"${TASK_NAME}\\" -Settings $s"`;
      execSync(psCmd, { stdio: 'ignore' });
      console.log(`🔋 Resilient Laptop Settings Applied:`);
      console.log(`   • Missed-schedule catchup: YES (runs automatically if laptop was closed at ${time})`);
      console.log(`   • Battery power support: YES`);
      console.log(`   • Requires active Wi-Fi: YES`);
    } catch {
      // Fallback silent if PowerShell restriction exists
    }

    console.log(`\nThe daily cold email batch will now automatically run every morning at ${time}.`);
    console.log(`It will read data/campaign_manifest.json, send the next batch of leads, update state, and notify you.`);
  } catch (err) {
    console.error(`❌ Failed to register task: ${err.message}`);
  }
}

function unregisterTask() {
  console.log(`\n🗑️ Unregistering Windows Task: "${TASK_NAME}"...`);
  try {
    const cmd = `schtasks /Delete /TN "${TASK_NAME}" /F`;
    const output = execSync(cmd, { encoding: 'utf8' });
    console.log(`✅ Success: ${output}`);
  } catch (err) {
    if (err.message.includes('The system cannot find the file specified')) {
      console.log(`Task "${TASK_NAME}" is not currently registered.`);
    } else {
      console.error(`❌ Failed to unregister task: ${err.message}`);
    }
  }
}

function queryTask() {
  console.log(`\n🔍 Checking status of Windows Task: "${TASK_NAME}"...`);
  try {
    const cmd = `schtasks /Query /TN "${TASK_NAME}" /FO LIST`;
    const output = execSync(cmd, { encoding: 'utf8' });
    console.log(output);
  } catch (err) {
    if (err.message.includes('The system cannot find the file specified')) {
      console.log(`⚠️ Task "${TASK_NAME}" is currently NOT registered.`);
      console.log(`To register, run: node scripts/schedule-cold-email.mjs register --time 10:00`);
    } else {
      console.error(`Error querying task: ${err.message}`);
    }
  }
}

const { action, time } = getArgs();

switch (action.toLowerCase()) {
  case 'register':
  case 'add':
  case 'create':
    registerTask(time);
    break;
  case 'unregister':
  case 'delete':
  case 'remove':
    unregisterTask();
    break;
  case 'status':
  case 'query':
  default:
    queryTask();
    break;
}
