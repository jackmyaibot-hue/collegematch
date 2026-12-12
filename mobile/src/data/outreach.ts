import { addDays, isIsoDate, isoToday } from './format';
import { OUTREACH_STATUSES, type OutreachStatus, type SavedProgram } from './types';

/** Emailed, and still waiting, after this many days. */
export const FOLLOW_UP_DAYS = 10;

const STATUS_SET = new Set<string>(OUTREACH_STATUSES);

/** Stored status. The retired "follow-up due" value is read as Emailed. */
export function effectiveStatus(saved: { status?: string | null }): OutreachStatus {
  if (saved.status === 'follow_up_due') return 'emailed';
  if (saved.status && STATUS_SET.has(saved.status)) return saved.status as OutreachStatus;
  return 'not_contacted';
}

export function daysBetween(from: string, to: string): number | null {
  if (!isIsoDate(from) || !isIsoDate(to)) return null;
  const [year, month, day] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  return Math.round((Date.UTC(toYear, toMonth - 1, toDay) - Date.UTC(year, month - 1, day)) / 86_400_000);
}

/**
 * True when the school is still Emailed and the contact date is at least
 * 10 days ago. Later statuses are not nudged.
 */
export function needsFollowUp(saved: SavedProgram, today = isoToday()): boolean {
  if (effectiveStatus(saved) !== 'emailed') return false;
  if (!saved.contactedOn) return false;
  const days = daysBetween(saved.contactedOn, today);
  return days != null && days >= FOLLOW_UP_DAYS;
}

export function daysSinceContact(saved: SavedProgram, today = isoToday()): number | null {
  if (!saved.contactedOn) return null;
  return daysBetween(saved.contactedOn, today);
}

/**
 * Fill new fields and map the old follow-up status onto Emailed.
 * A legacy reminder was set 7 days after the email, so the contact date
 * is that reminder minus 7 days when the phone never stored one.
 */
export function normalizeSaved(raw: Partial<SavedProgram> | null | undefined, id: string): SavedProgram {
  const row = raw ?? {};
  const rawStatus = (row as { status?: unknown }).status;
  const legacy = typeof rawStatus === 'string' ? rawStatus : '';
  const status = effectiveStatus({ status: legacy });
  let contactedOn = typeof row.contactedOn === 'string' && isIsoDate(row.contactedOn) ? row.contactedOn : null;
  if (
    !contactedOn &&
    (legacy === 'emailed' || legacy === 'follow_up_due') &&
    row.followUpDate &&
    isIsoDate(row.followUpDate)
  ) {
    contactedOn = addDays(row.followUpDate, -7);
  }
  const note = typeof row.note === 'string' ? row.note.trim().slice(0, 400) : '';
  return {
    programId: typeof row.programId === 'string' && row.programId ? row.programId : id,
    savedAt: typeof row.savedAt === 'string' && row.savedAt ? row.savedAt : new Date().toISOString(),
    status,
    followUpDate: row.followUpDate && isIsoDate(row.followUpDate) ? row.followUpDate : null,
    contactedOn,
    note,
    coachId: typeof row.coachId === 'string' ? row.coachId : null,
    subject: typeof row.subject === 'string' ? row.subject : null,
    body: typeof row.body === 'string' ? row.body : null,
  };
}
