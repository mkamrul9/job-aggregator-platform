'use strict';

const { evaluateJobMatch } = require('./matcher');
const { digestWindow } = require('./digest-window');

const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Matches a batch of job.ingested.v1 events against every active alert, reading the store once and
 * writing it once. Emails go out later, when each alert's window closes.
 */
async function processJobBatch(events, { store, now = new Date(), onEvaluated = () => {} }) {
  const fresh = events.filter((e) => e?.event_id && e.payload && !store.hasEventReceipt(e.event_id));
  if (fresh.length === 0) return { jobs: 0, matches: 0 };

  const subscriptions = store
    .listSubscriptions({ activeOnly: true })
    .filter((s) => !store.isSuppressed(s.email, s.id))
    .map((s) => ({ ...s, window: digestWindow(s.frequency, now) }));

  const digestEntries = [];
  for (const { payload } of fresh) {
    // New to us is not always new: adding a source brings in listings that are months old
    if (now - new Date(payload.published_at) > MAX_AGE_MS) continue;
    const job = {
      id: payload.job_id,
      title: payload.title,
      company: payload.company,
      location: payload.location,
      remote_eligibility: payload.remote_eligibility,
      salary: payload.salary,
      skills: payload.skills,
      status: payload.status,
      url: payload.canonical_url,
      source: payload.source,
    };
    for (const subscription of subscriptions) {
      if (evaluateJobMatch(job, subscription).matches) {
        digestEntries.push({ subscription, job, ...subscription.window });
      }
    }
    // Matching is pure CPU work: let health checks and unsubscribe requests through
    await new Promise(setImmediate);
  }
  onEvaluated(subscriptions.length * fresh.length);
  store.applyMatchBatch({ eventIds: fresh.map((e) => e.event_id), digestEntries });
  return { jobs: fresh.length, matches: digestEntries.length };
}

module.exports = { processJobBatch };
