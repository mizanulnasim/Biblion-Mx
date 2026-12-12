// Scheduled work. Apps Script calls jobHourly() every hour (a time-driven
// trigger the deployer adds once). Each job decides for itself whether its
// period has come, and remembers the last period it ran in a Script
// Property, so running it twice in an hour does nothing twice.

import { isInitialized, openDb } from '../store/db.js';
import { getProp, setProp, withLock } from '../platform.js';
import { alertOwners } from './notify.js';
import { bumpArea } from './areas.js';
import { useCustomRoles } from '../../shared/schema/permissions.js';
import { autoRequisitions } from '../modules/requisitions.js';
import { makeTasks, recheckTasks, remindTasks } from '../modules/tasks.js';
import { syncSalaries } from '../modules/payroll.js';
import { dailyEmail } from '../modules/daily-email.js';
import { emailNotifications, remindWaiting } from '../modules/notifications.js';
import { remindRecurring } from '../modules/recurring.js';
import { nightlyCheck } from '../modules/checks.js';
import { webLookups } from '../modules/web-lookup.js';
import { cafeForecast } from '../modules/cafe-forecast.js';
import { starsJob } from '../modules/stars.js';
import { sendPromotions } from '../modules/promotions.js';
import { setAsideOld } from '../modules/intake.js';
import { clearStaged } from '../modules/attach.js';
import { readFilesText, remindExpiring } from '../modules/library.js';
import { remindRenewals } from '../modules/papers.js';
import { papersByMail } from '../modules/mail-intake.js';
import { remindChoices } from '../modules/rota.js';
import { expireHolds } from '../modules/registrations.js';
import { sendOutbox } from './mail.js';
import { backupJob, storageJob } from '../modules/backup.js';
import { archiveAudit } from '../modules/audit.js';
import { yearArchiveJob } from '../modules/year-archive.js';
import { weeklyDigest } from '../modules/weekly-digest.js';
import { cleanupJob } from '../modules/cleanup.js';

// Emails that couldn't go at once (kernel/mail.js). One given up for good
// is told to the shareholders, once.
function outboxJob(db) {
  const { sent, failed } = sendOutbox(db);
  for (const m of failed) alertOwners(db, { key: `mail:${m.id}`, id: 'ntf.mail_failed', params: { to: m.to, error: m.last_error } });
  return sent + failed.length;
}

const JOBS = [
  { id: 'event_holds', area: 'core', run: expireHolds },
  // First of the emails: what waited goes before this hour's new ones.
  { id: 'mail_outbox', area: 'core', run: outboxJob },
  { id: 'req_auto', area: 'books', run: autoRequisitions },
  { id: 'web_lookup', area: 'books', run: webLookups },
  { id: 'uploads_tidy', area: 'intake', run: setAsideOld },
  // Papers picked in a form that was never saved.
  { id: 'staged_files', area: 'intake', run: clearStaged },
  { id: 'papers_mail', area: 'intake', run: papersByMail },
  { id: 'files_text', area: 'intake', run: readFilesText },
  { id: 'files_expiry', area: 'core', run: remindExpiring },
  // Before the tasks' own reminders, so a new one is told of the same hour.
  { id: 'papers_renewal', area: 'hr', run: remindRenewals },
  { id: 'cafe_forecast', area: 'cafe', run: cafeForecast },
  { id: 'stars', area: 'hr', run: starsJob },
  { id: 'tasks', area: 'hr', run: makeTasks },
  { id: 'shift_choices', area: 'hr', run: remindChoices },
  { id: 'tasks_recheck', area: 'hr', run: recheckTasks },
  { id: 'tasks_remind', area: 'core', run: remindTasks },
  { id: 'salaries', area: 'hr', run: syncSalaries },
  { id: 'daily_email', area: 'core', run: dailyEmail },
  { id: 'weekly_digest', area: 'core', run: weeklyDigest },
  { id: 'remind_waiting', area: 'core', run: remindWaiting },
  { id: 'recurring', area: 'core', run: remindRecurring },
  { id: 'nightly_check', area: 'core', run: nightlyCheck },
  { id: 'notify_email', area: 'core', run: emailNotifications },
  { id: 'backup', area: 'core', run: backupJob },
  { id: 'storage', area: 'core', run: storageJob },
  { id: 'audit_archive', area: 'core', run: archiveAudit },
  { id: 'year_archive', area: 'core', run: yearArchiveJob },
  // After the night's backup: nothing is cleared that it doesn't hold.
  { id: 'cleanup', area: 'core', run: cleanupJob },
  // Last: the shop's own emails come first within the daily limit.
  { id: 'promotions', area: 'core', run: sendPromotions },
];

// Apps Script stops a run at six minutes: no job starts after this long,
// and the next hour's run takes up where this one stopped.
const BUDGET_MS = 4.5 * 60000;
const NEXT_JOB = 'JOBS_NEXT';

// Each job holds the lock only for itself, so a person's save waits for
// one job at most, not the whole run; a job that can't get the lock is
// left for the next hour (each remembers its own period).
export function runJobs() {
  if (!isInitialized()) return {};
  const started = Date.now();
  const results = {};
  const open = (id) => {
    const db = openDb(new Date(), { cache: true });
    useCustomRoles(db.all('Roles'));
    db.setActor({ id: 'SYSTEM', display_name: 'Biblion' });
    db.setContext({ action: `job.${id}`, op_id: '' });
    return db;
  };
  const first = Math.max(0, JOBS.findIndex((j) => j.id === getProp(NEXT_JOB)));
  const order = [...JOBS.slice(first), ...JOBS.slice(0, first)];
  let stoppedAt = '';
  for (const job of order) {
    if (Date.now() - started > BUDGET_MS) {
      stoppedAt = job.id;
      break;
    }
    const ran = withLock(() => {
      // A job that fails changes nothing, and shareholders are alerted once
      // a day; the other jobs still run.
      try {
        const db = open(job.id);
        results[job.id] = job.run(db);
        db.flush();
        if (results[job.id]) bumpArea(job.area);
      } catch (err) {
        const db = open('alert');
        alertOwners(db, { key: `job:${job.id}:${db.nowIso.slice(0, 10)}`, id: 'ntf.job_failed', params: { job: job.id, error: String(err && err.message || err).slice(0, 200) } });
        db.flush();
        results[job.id] = 'failed';
      }
    });
    if (!ran) results[job.id] = 'busy';
  }
  if (stoppedAt || getProp(NEXT_JOB)) setProp(NEXT_JOB, stoppedAt);
  return results;
}
