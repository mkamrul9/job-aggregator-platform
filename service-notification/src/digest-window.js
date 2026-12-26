'use strict';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const IMMEDIATE_WINDOW = 15 * MINUTE;

/**
 * The email a match belongs to. Collection brings in jobs by the thousand, so even "immediate"
 * alerts are grouped into 15 minutes rather than sent one email per job. Days and weeks end at
 * midnight UTC (6:00 in Dhaka).
 */
function digestWindow(frequency, now = new Date()) {
  const t = now.getTime();
  if (frequency === 'IMMEDIATE') {
    const end = (Math.floor(t / IMMEDIATE_WINDOW) + 1) * IMMEDIATE_WINDOW;
    return { windowKey: `now-${new Date(end).toISOString()}`, dueAt: new Date(end).toISOString() };
  }
  const startOfDay = Math.floor(t / DAY) * DAY;
  if (frequency === 'WEEKLY') {
    const daysToMonday = (8 - new Date(startOfDay).getUTCDay()) % 7 || 7;
    const end = new Date(startOfDay + daysToMonday * DAY).toISOString();
    return { windowKey: `week-${end.slice(0, 10)}`, dueAt: end };
  }
  return { windowKey: new Date(startOfDay).toISOString().slice(0, 10), dueAt: new Date(startOfDay + DAY).toISOString() };
}

module.exports = { digestWindow };
