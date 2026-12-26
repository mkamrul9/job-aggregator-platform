// frontend-admin/src/app/shared/text.pipes.ts
import { Pipe, PipeTransform } from '@angular/core';
import { formatDate } from '@angular/common';

const LABELS: Record<string, string> = {
  HEALTHY: 'Working',
  DEGRADED: 'Having trouble',
  PUBLIC_API: 'Allowed',
  PENDING: 'Waiting for approval',
  PROHIBITED: 'Not allowed',
  DISABLED: 'Off',
  SCHEDULED: 'Automatic',
  MANUAL: 'Started by staff',
  BURST: 'Sample',
  SUCCESS: 'Done',
  FAILURE: 'Failed',
  ACTIVE: 'Live',
  QUARANTINED: 'Needs attention',
  DISCARDED: 'Removed',
  RECEIVED: 'New',
  EXPIRED_LISTING: 'Job has closed',
  INCORRECT_DATA: 'Wrong details',
  SPAM: 'Spam or scam',
  READ_ONLY: 'View only',
  OPERATOR: 'Operator',
  JOB_EXPIRE: 'Job marked as expired',
  JOB_FLAG: 'Job flagged',
  JOB_UNFLAG: 'Flag removed',
  JOB_HIDE: 'Job hidden',
  JOB_RESTORE: 'Job shown again',
  CRAWL_RUN_TRIGGERED: 'Collection started',
  SUPPORT_REPORT_TRIAGED: 'User report updated',
  CATALOG_RECONCILED: 'Search checked',
  INDEX_REBUILD: 'Search rebuilt',
  DEAD_LETTER_REPLAYED: 'Rejected job retried',
  DEAD_LETTER_DISCARDED: 'Rejected job removed',
};

/** Turns a stored code such as IN_REVIEW into words such as "In review". */
export function toLabel(code: string | null | undefined): string {
  if (!code) return '';
  if (LABELS[code]) return LABELS[code];
  const words = code.replace(/[_-]+/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

@Pipe({ name: 'label', standalone: true })
export class LabelPipe implements PipeTransform {
  transform(code: string | null | undefined): string {
    return toLabel(code);
  }
}

/** Formats a server timestamp; leaves text that is already readable ("3 mins ago") alone. */
@Pipe({ name: 'when', standalone: true })
export class WhenPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '';
    if (!/^\d{4}-\d{2}-\d{2}T/.test(value) || Number.isNaN(Date.parse(value))) return value;
    return formatDate(new Date(value), 'd MMM y, h:mm a', 'en-US');
  }
}
