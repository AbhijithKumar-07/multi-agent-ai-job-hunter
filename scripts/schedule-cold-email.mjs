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
  console.log(`\n⏰ Registering Windows Dual-Trigger Catch-Up Task: "${TASK_NAME}" at ${time}...`);
  const nodeExe = process.execPath;

  // Use native PowerShell with Dual Triggers:
  // 1. Daily at scheduled time (e.g. 10:00 AM)
  // 2. At LogOn (Fires immediately whenever you open/turn on laptop, even if 10 AM was missed!)
  // Guaranteed WorkingDirectory and battery/network resilience
  const psScript = `
    $action = New-ScheduledTaskAction -Execute '${nodeExe}' -Argument '"${BATCH_SCRIPT}" --run-daily' -WorkingDirectory '${ROOT_DIR}'
    $triggerDaily = New-ScheduledTaskTrigger -Daily -At '${time}'
    $triggerLogon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive
    Register-ScheduledTask -TaskName '${TASK_NAME}' -Action $action -Trigger @($triggerDaily, $triggerLogon) -Settings $settings -Principal $principal -Force
  `;

  try {
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    execSync(`powershell -NoProfile -EncodedCommand ${encoded}`, { encoding: 'utf8' });
    console.log(`✅ Success: Registered "${TASK_NAME}" with Dual-Trigger Catch-Up:`);
    console.log(`   1. Daily Trigger: Runs at ${time} every morning`);
    console.log(`   2. Logon Catch-Up Trigger: Fires automatically whenever you wake/turn on your laptop!`);
    console.log(`   3. Working Directory: ${ROOT_DIR}`);
    console.log(`   4. Battery Support: Runs on battery or plugged in`);
    console.log(`   5. Daily Quota Gate: Will never send twice on the same day.`);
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
