// service-ingestion/src/catalog/expiry.js
'use strict';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Company boards list every open role, so a role missing for three days is closed. Aggregator
// feeds only show their newest listings, so absence means little until much later.
const FULL_LISTING_SOURCES = ['greenhouse-feed', 'lever-feed', 'ashby-feed'];
const FULL_LISTING_MAX_UNSEEN_MS = 3 * DAY;
const PARTIAL_LISTING_MAX_UNSEEN_MS = 21 * DAY;

/**
 * Closes listings whose deadline has passed or that their source no longer shows.
 * A source that has not been collected in the last day is skipped, so an outage on our side
 * never empties the catalog.
 */
async function expireListings(jobsCollection, now = new Date()) {
  const expire = async (filter, reason) => {
    const res = await jobsCollection.updateMany(
      { status: 'ACTIVE', ...filter },
      { $set: { status: 'EXPIRED', expired_reason: reason, projection_status: 'PENDING' }, $inc: { revision: 1 } }
    );
    return res.modifiedCount || 0;
  };

  const result = { deadline: await expire({ expires_at: { $type: 'date', $lte: now } }, 'DEADLINE'), notSeen: 0 };

  for (const source of await jobsCollection.distinct('source', { status: 'ACTIVE' })) {
    const recent = await jobsCollection.findOne({
      source,
      status: 'ACTIVE',
      last_seen_at: { $gte: new Date(now.getTime() - DAY) },
    });
    if (!recent) continue;
    const maxUnseen = FULL_LISTING_SOURCES.includes(source) ? FULL_LISTING_MAX_UNSEEN_MS : PARTIAL_LISTING_MAX_UNSEEN_MS;
    result.notSeen += await expire({ source, last_seen_at: { $lt: new Date(now.getTime() - maxUnseen) } }, 'NOT_SEEN');
  }
  return result;
}

function startExpiryWorker(jobsCollection, { intervalMs = HOUR } = {}) {
  const tick = () =>
    expireListings(jobsCollection)
      .then((r) => {
        if (r.deadline || r.notSeen) console.log(`Expired listings: ${r.deadline} past deadline, ${r.notSeen} no longer listed`);
      })
      .catch((err) => console.warn('Expiry sweep failed:', err.message));
  tick();
  const timer = setInterval(tick, intervalMs);
  return { stop: () => clearInterval(timer) };
}

module.exports = { expireListings, startExpiryWorker };
