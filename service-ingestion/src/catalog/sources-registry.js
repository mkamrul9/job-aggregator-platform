// service-ingestion/src/catalog/sources-registry.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Authoritative Canonical Launch Sources
 * Sourced directly from Go collector specifications and legal permission reviews.
 */
const publicFeed = (id, name, host, baseUrl, permissionRef, extra = {}) => ({
  id,
  name,
  version: '1.0.0',
  owner: 'Seekers Ingestion Team',
  approvedHosts: [host],
  permissionRef,
  reviewDate: '2026-12-25',
  fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
  attribution: `Source: ${name} (${host})`,
  rateLimitRps: 1.0,
  dailyLimit: 200,
  timeoutSeconds: 60,
  status: 'HEALTHY',
  enabled: true,
  type: 'json_api',
  baseUrl,
  jobsCollected: 0,
  lastRunAt: null,
  lastSuccessAt: null,
  ...extra
});

const CANONICAL_SOURCES = [
  {
    id: 'greenhouse-feed',
    name: 'Greenhouse Public ATS Feed',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['boards-api.greenhouse.io', 'boards.greenhouse.io'],
    permissionRef: 'Public career board API documented at developers.greenhouse.io; terms reviewed 2026-10-27',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Source: Greenhouse public API via hiring company board',
    rateLimitRps: 2.0,
    dailyLimit: 5000,
    timeoutSeconds: 15,
    status: 'HEALTHY',
    enabled: true,
    type: 'json_api',
    baseUrl: 'https://boards-api.greenhouse.io/v1/boards',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  {
    id: 'lever-feed',
    name: 'Lever Public Careers API',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['api.lever.co', 'jobs.lever.co'],
    permissionRef: 'Public postings API documented at hire.lever.co/developer/postings-api; terms reviewed 2026-10-27',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Source: Lever public postings API',
    rateLimitRps: 2.0,
    dailyLimit: 5000,
    timeoutSeconds: 15,
    status: 'HEALTHY',
    enabled: true,
    type: 'json_api',
    baseUrl: 'https://api.lever.co/v0/postings',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  publicFeed('ashby-feed', 'Ashby Public Job Postings API', 'api.ashbyhq.com', 'https://api.ashbyhq.com/posting-api/job-board',
    'Public job posting API documented at developers.ashbyhq.com', { rateLimitRps: 2.0, dailyLimit: 5000 }),
  publicFeed('himalayas', 'Himalayas', 'himalayas.app', 'https://himalayas.app/jobs/api',
    'Public jobs API at himalayas.app/api; link back to listing'),
  publicFeed('remoteok', 'Remote OK', 'remoteok.com', 'https://remoteok.com/api',
    'API terms in feed: follow link back and mention Remote OK as source'),
  publicFeed('arbeitnow', 'Arbeitnow', 'arbeitnow.com', 'https://www.arbeitnow.com/api/job-board-api',
    'Free public job board API at arbeitnow.com/api; link back to listing'),
  publicFeed('jobicy', 'Jobicy', 'jobicy.com', 'https://jobicy.com/api/v2/remote-jobs?count=100',
    'API notice in feed: credit Jobicy and send applicants to the original URL'),
  publicFeed('remotive', 'Remotive', 'remotive.com', 'https://remotive.com/api/remote-jobs',
    'API terms in feed: link back, mention Remotive, at most 4 fetches a day, never gate listings behind sign-up'),
  {
    id: 'bdjobs-tech',
    name: 'BDJobs Tech Category Feed',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['jobs.bdjobs.com', 'bdjobs.com'],
    permissionRef: 'Syndication licensing pending formal publisher agreement',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Source: BDJobs public listings',
    rateLimitRps: 1.0,
    dailyLimit: 1000,
    timeoutSeconds: 15,
    status: 'DISABLED',
    enabled: false,
    disabledReason: 'Live collection disabled: unverified custom API schema; requires dedicated connector implementation and approved syndication agreement',
    type: 'feed',
    baseUrl: 'https://jobs.bdjobs.com/jobsearch.asp',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  {
    id: 'chaldal-careers',
    name: 'Chaldal Engineering Careers',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['chaldal.com', 'careers.chaldal.com'],
    permissionRef: 'Employer direct careers API pending API schema specification',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Source: Chaldal Careers',
    rateLimitRps: 1.0,
    dailyLimit: 500,
    timeoutSeconds: 15,
    status: 'DISABLED',
    enabled: false,
    disabledReason: 'Live collection disabled: employer endpoint is not an ATS feed; requires verified connector',
    type: 'json_api',
    baseUrl: 'https://careers.chaldal.com/api/jobs',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  {
    id: 'pathao-careers',
    name: 'Pathao Tech Careers',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['pathao.com', 'careers.pathao.com'],
    permissionRef: 'Employer direct careers feed pending endpoint confirmation',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Source: Pathao Careers',
    rateLimitRps: 1.0,
    dailyLimit: 500,
    timeoutSeconds: 15,
    status: 'DISABLED',
    enabled: false,
    disabledReason: 'Live collection disabled: employer endpoint is not an ATS feed; requires verified connector',
    type: 'json_api',
    baseUrl: 'https://pathao.com/careers/jobs',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  {
    id: 'linkedin-bd',
    name: 'LinkedIn Bangladesh',
    version: '1.0.0',
    owner: 'Seekers Ingestion Team',
    approvedHosts: ['www.linkedin.com', 'linkedin.com'],
    permissionRef: 'User Agreement Section 8.2 prohibits automated access without express permission',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url'],
    attribution: 'Source: LinkedIn',
    rateLimitRps: 0,
    dailyLimit: 0,
    timeoutSeconds: 15,
    status: 'DISABLED',
    enabled: false,
    disabledReason: 'Live collection disabled: automated scraping requires formal LinkedIn Talent Hub / partner agreement',
    type: 'html',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  },
  {
    id: 'fixture-local',
    name: 'Deterministic Local Test Fixture',
    version: '1.0.0',
    owner: 'Seekers Engineering',
    approvedHosts: ['localhost', '127.0.0.1'],
    permissionRef: 'Local mock fixture data for offline integration testing; no external network traffic',
    reviewDate: '2026-10-27',
    fieldsCoverage: ['title', 'company', 'location', 'description', 'url', 'source_job_id'],
    attribution: 'Synthetic test fixture',
    rateLimitRps: 100.0,
    dailyLimit: 100000,
    timeoutSeconds: 5,
    status: 'HEALTHY',
    enabled: true,
    type: 'fixture',
    jobsCollected: 0,
    lastRunAt: null,
    lastSuccessAt: null
  }
];

/**
 * Returns registered sources, augmented by persistent state in MongoDB
 * and durable checkpoints from the Go collector state directory if available.
 */
async function getRegisteredSources(sourcesCollection = null, stateDir = null) {
  const result = [];
  const stateBase = stateDir || process.env.STATE_DIR || './data/state';

  for (const src of CANONICAL_SOURCES) {
    let current = { ...src };

    // Check MongoDB persistence if available
    if (sourcesCollection) {
      try {
        const stored = await sourcesCollection.findOne({ id: src.id });
        if (stored) {
          current = { ...current, ...stored };
        }
      } catch (err) {
        console.warn(`Error reading stored source state for ${src.id}:`, err.message);
      }
    }

    // Check durable checkpoint file from Go scraper if available on disk
    try {
      const cpPath = path.join(stateBase, `${src.id}.checkpoint.json`);
      if (fs.existsSync(cpPath)) {
        const raw = fs.readFileSync(cpPath, 'utf8');
        const cp = JSON.parse(raw);
        if (cp.last_run_at) current.lastRunAt = cp.last_run_at;
        if (cp.last_success_at) current.lastSuccessAt = cp.last_success_at;
        if (cp.jobs_collected) current.jobsCollected = cp.jobs_collected;
        if (cp.last_error) current.lastError = cp.last_error;
      }
    } catch {}

    result.push(current);
  }

  return result;
}

/**
 * Updates source state (PAUSE / RESUME)
 */
async function updateSourceStatus(id, newStatus, { sourcesCollection = null, stateDir = null } = {}) {
  const canonical = CANONICAL_SOURCES.find(s => s.id === id);
  if (!canonical) {
    throw new Error(`Source '${id}' is not registered`);
  }

  if (canonical.status === 'DISABLED' && canonical.disabledReason?.includes('formal')) {
    throw new Error(`Cannot modify policy-disabled source '${id}': ${canonical.disabledReason}`);
  }

  const updatedFields = {
    id,
    status: newStatus,
    enabled: newStatus === 'HEALTHY',
    updated_at: new Date()
  };

  if (sourcesCollection) {
    await sourcesCollection.updateOne(
      { id },
      { $set: updatedFields },
      { upsert: true }
    );
  }

  // Durably write status to Go scheduler checkpoint so crawler respects pause/resume
  const stateBase = stateDir || process.env.STATE_DIR || './data/state';
  try {
    if (!fs.existsSync(stateBase)) {
      fs.mkdirSync(stateBase, { recursive: true });
    }
    const cpPath = path.join(stateBase, `${id}.checkpoint.json`);
    let cp = { source_id: id, status: newStatus === 'PAUSED' ? 'PAUSED' : 'IDLE', fence_token: 0 };
    if (fs.existsSync(cpPath)) {
      try {
        cp = JSON.parse(fs.readFileSync(cpPath, 'utf8'));
      } catch {}
    }
    cp.status = newStatus === 'PAUSED' ? 'PAUSED' : (cp.status === 'PAUSED' ? 'IDLE' : cp.status);
    cp.last_run_at = cp.last_run_at || new Date().toISOString();
    fs.writeFileSync(cpPath, JSON.stringify(cp, null, 2), 'utf8');
  } catch (err) {
    console.warn(`Could not sync scheduler checkpoint for ${id}:`, err.message);
  }

  return { ...canonical, ...updatedFields };
}

module.exports = {
  CANONICAL_SOURCES,
  getRegisteredSources,
  updateSourceStatus
};

