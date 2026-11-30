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
const SILENT_VBS = path.join(ROOT_DIR, 'scripts', 'run-daily-silent.vbs');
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
  console.log(`\n⏰ Registering Indestructible Multi-Trigger Silent Task: "${TASK_NAME}" at ${time}...`);

  // Bulletproof Task Scheduler setup with 4 triggers:
  // 1. Daily morning schedule (e.g. 10:00 AM) with WakeToRun
  // 2. Casual Lid Opening / Low Power State Return (Power-Troubleshooter Event ID 1)
  // 3. Workstation Unlock / Lid Opening (ConsoleUnlock Session State)
  // 4. User Logon & Missed-Run Catch-Up (StartWhenAvailable)
  // Runs 100% silently in background via wscript (zero CMD/terminal popups)
  const psScript = `
    $action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument '"${SILENT_VBS}"' -WorkingDirectory '${ROOT_DIR}'
    
    $triggerDaily = New-ScheduledTaskTrigger -Daily -At '${time}'
    $triggerLogon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME

    # Trigger on Casual Lid Opening / Resume from Sleep (Event ID 1)
    $CimEventTrigger = Get-CimClass -ClassName MSFT_TaskEventTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
    $triggerWake = New-CimInstance -CimClass $CimEventTrigger -ClientOnly
    $triggerWake.Subscription = '<QueryList><Query Id="0" Path="System"><Select Path="System">*[System[Provider[@Name=''Microsoft-Windows-Power-Troubleshooter''] and (EventID=1)]]</Select></Query></QueryList>'
    $triggerWake.Enabled = $true

    # Trigger on Screen / Workstation Unlock (StateChange 8 = ConsoleUnlock)
    $CimSessionTrigger = Get-CimClass -ClassName MSFT_TaskSessionStateChangeTrigger -Namespace Root/Microsoft/Windows/TaskScheduler
    $triggerUnlock = New-CimInstance -CimClass $CimSessionTrigger -ClientOnly
    $triggerUnlock.StateChange = 8
    $triggerUnlock.UserId = $env:USERNAME
    $triggerUnlock.Enabled = $true

    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -WakeToRun -ExecutionTimeLimit (New-TimeSpan -Hours 2) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 5)
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive

    Register-ScheduledTask -TaskName '${TASK_NAME}' -Action $action -Trigger @($triggerDaily, $triggerLogon, $triggerWake, $triggerUnlock) -Settings $settings -Principal $principal -Force
  `;

  try {
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    execSync(`powershell -NoProfile -EncodedCommand ${encoded}`, { encoding: 'utf8' });
    console.log(`✅ Success: Registered "${TASK_NAME}" with 4-Layer Guaranteed Triggers:`);
    console.log(`   1. Daily Trigger: Runs at ${time} every morning (WakeToRun enabled)`);
    console.log(`   2. Casual Lid Opening Trigger: Fires when resuming from sleep (Power-Troubleshooter Event 1)`);
    console.log(`   3. Workstation Unlock Trigger: Fires when opening laptop / unlocking console`);
    console.log(`   4. Logon & Missed-Run Catch-Up: Catches up automatically if laptop was powered off`);
    console.log(`   5. Zero Popups: Runs 100% silently in background via native wscript`);
    console.log(`   6. Mid-Batch Resume: If lid is closed mid-batch, opening again finishes remaining emails`);
    console.log(`   7. Battery & Wi-Fi Safe: Runs on battery or plugged in; Node waits for Wi-Fi reconnection`);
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
