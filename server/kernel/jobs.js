// Scheduled work. Apps Script calls jobHourly() every hour (a time-driven
// trigger the deployer adds once). Each job decides for itself whether its
// period has come, and remembers the last period it ran in a Script
// Property, so running it twice in an hour does nothing twice.

import { isInitialized, openDb } from '../store/db.js';
import { withLock } from '../platform.js';
import { bumpArea } from './areas.js';
import { useCustomRoles } from '../../shared/schema/permissions.js';
import { autoRequisitions } from '../modules/requisitions.js';
import { makeTasks, recheckTasks } from '../modules/tasks.js';
import { syncSalaries } from '../modules/payroll.js';
import { dailyEmail } from '../modules/daily-email.js';
import { emailNotifications, remindWaiting } from '../modules/notifications.js';

const JOBS = [
  { id: 'req_auto', area: 'books', run: autoRequisitions },
  { id: 'tasks', area: 'hr', run: makeTasks },
  { id: 'tasks_recheck', area: 'hr', run: recheckTasks },
  { id: 'salaries', area: 'hr', run: syncSalaries },
  { id: 'daily_email', area: 'core', run: dailyEmail },
  { id: 'remind_waiting', area: 'core', run: remindWaiting },
  { id: 'notify_email', area: 'core', run: emailNotifications },
];

export function runJobs() {
  if (!isInitialized()) return {};
  const done = withLock(() => {
    const results = {};
    for (const job of JOBS) {
      const db = openDb(new Date());
      useCustomRoles(db.all('Roles'));
      db.setActor({ id: 'SYSTEM', display_name: 'Biblion' });
      db.setContext({ action: `job.${job.id}`, op_id: '' });
      results[job.id] = job.run(db);
      db.flush();
      if (results[job.id]) bumpArea(job.area);
    }
    return results;
  });
  return done ? done.value : {};
}
