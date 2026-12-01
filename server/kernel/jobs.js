// Scheduled work. Apps Script calls jobHourly() every hour (a time-driven
// trigger the deployer adds once). Each job decides for itself whether its
// period has come, and remembers the last period it ran in a Script
// Property, so running it twice in an hour does nothing twice.

import { isInitialized, openDb } from '../store/db.js';
import { withLock } from '../platform.js';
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
import { readFilesText, remindExpiring } from '../modules/library.js';
import { remindChoices } from '../modules/rota.js';
import { expireHolds } from '../modules/shop-events.js';
import { backupJob, storageJob } from '../modules/backup.js';
import { archiveAudit } from '../modules/audit.js';
import { yearArchiveJob } from '../modules/year-archive.js';
import { weeklyDigest } from '../modules/weekly-digest.js';

const JOBS = [
  { id: 'event_holds', area: 'core', run: expireHolds },
  { id: 'req_auto', area: 'books', run: autoRequisitions },
  { id: 'web_lookup', area: 'books', run: webLookups },
  { id: 'uploads_tidy', area: 'intake', run: setAsideOld },
  { id: 'files_text', area: 'intake', run: readFilesText },
  { id: 'files_expiry', area: 'core', run: remindExpiring },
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
  // Last: the shop's own emails come first within the daily limit.
  { id: 'promotions', area: 'core', run: sendPromotions },
];

export function runJobs() {
  if (!isInitialized()) return {};
  const done = withLock(() => {
    const results = {};
    const open = (id) => {
      const db = openDb(new Date());
      useCustomRoles(db.all('Roles'));
      db.setActor({ id: 'SYSTEM', display_name: 'Biblion' });
      db.setContext({ action: `job.${id}`, op_id: '' });
      return db;
    };
    for (const job of JOBS) {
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
    }
    return results;
  });
  return done ? done.value : {};
}
