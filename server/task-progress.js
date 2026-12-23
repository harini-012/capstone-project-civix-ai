import {normalizePriority, priorities} from '../shared/priority.js';

const inactivityMs = 48 * 60 * 60 * 1000;

export function taskActivity(item, task, now = Date.now()) {
  const assigned = task.assignedAt ?? item.timeline?.findLast(entry =>
    ['Task assigned to ', 'Review request accepted; follow-up assigned to ']
      .some(prefix => entry.label === prefix + task.department))?.at ?? item.createdAt;
  const changed = task.lastReassignment?.at;
  const latest = (task.departmentUpdates ?? []).findLast(update => update.department === task.department)?.at;
  const legacyReturn = task.status === 'Returned' ? item.timeline?.findLast(
    entry => entry.label === task.title + ' — Returned'
  )?.at : null;
  const lastActivity = Math.max(...[assigned, changed, latest, task.returnedAt ?? legacyReturn]
    .filter(Boolean).map(value => new Date(value).getTime()).filter(Number.isFinite));
  const since = Number.isFinite(lastActivity) ? new Date(lastActivity).toISOString() : null;
  const status = task.status === 'Awaiting verification' && task.evidence?.demo === true
    ? 'Assigned' : task.status;
  const active = item.status === 'In Progress' && ['Assigned', 'In Progress', 'Returned'].includes(status);
  return {since, inactive: active && since !== null && now - lastActivity >= inactivityMs};
}

export function taskPriority(item) {
  return normalizePriority(item.priority);
}

export function taskOrder(a, b) {
  return priorities.indexOf(normalizePriority(a.priority)) - priorities.indexOf(normalizePriority(b.priority))
    || (a.since ?? '').localeCompare(b.since ?? '')
    || a.caseReference.localeCompare(b.caseReference) || a.id.localeCompare(b.id);
}