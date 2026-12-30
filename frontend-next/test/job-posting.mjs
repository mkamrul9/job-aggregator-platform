import assert from 'node:assert';
import { buildJobPosting, countryOf } from '../lib/job-posting.ts';
import { creditUrl, sourceInfo } from '../lib/sources.ts';

// Locations as the job boards write them
const PLACES = {
  'Remote, United States': 'US',
  'Remote Ireland': 'IE',
  'Remote - US': 'US',
  'US-Remote': 'US',
  'Remote (UK)': 'GB',
  'Palo Alto, CA': 'US',
  'Toronto, CA': 'CA',
  'Washington, D.C.': 'US',
  'Atlanta, Georgia': undefined, // the state, not the country
  'New Jersey': 'US',
  'Austin, Texas': 'US',
  'Paris, Texas': 'US',
  'Vancouver, WA': 'US',
  'Lebanon, NH': 'US',
  'Tel Aviv, IL': 'IL',
  'Vancouver, British Columbia': 'CA',
  'Atlantis, Ocean': undefined,
  'London, United Kingdom': 'GB',
  'Singapore, Singapore': 'SG',
  'Berlin, DE': 'DE',
  'San Francisco': 'US',
  'Dhaka, Bangladesh': 'BD',
  Remote: undefined,
  'Remote, North America': undefined,
};
for (const [place, country] of Object.entries(PLACES)) {
  assert.strictEqual(countryOf(place), country, place);
}

const job = {
  id: '1', title: 'Engineer', company: 'Acme', location: 'Remote, Canada; Remote, United States', remote_eligibility: 'FULLY_REMOTE',
  job_type: 'CONTRACT', seniority: 'MID', skills: [], source: 'greenhouse-feed', status: 'ACTIVE', canonical_url: 'https://example.com/1',
  description: 'Build <things> & more.\nSecond line.\n\nNew paragraph.', published_at: '2026-12-01T00:00:00Z', ingested_at: '2026-12-01T00:00:00Z',
  salary: { currency: 'USD', period: 'YEARLY', min: 100000, max: null },
};

const remote = buildJobPosting(job);
assert.strictEqual(remote.jobLocationType, 'TELECOMMUTE');
assert.deepStrictEqual(remote.applicantLocationRequirements.map((c) => c.name), ['Canada', 'United States']);
assert.strictEqual('jobLocation' in remote, false, 'a remote job has no workplace');
assert.strictEqual(remote.description, '<p>Build &lt;things&gt; &amp; more.<br>Second line.</p><p>New paragraph.</p>');
assert.deepStrictEqual(remote.baseSalary.value, { '@type': 'QuantitativeValue', minValue: 100000, unitText: 'YEAR' });

const office = buildJobPosting({ ...job, remote_eligibility: 'ON_SITE', location: 'New York, NY; London, United Kingdom', salary: null });
assert.deepStrictEqual(office.jobLocation.map((l) => l.address.addressCountry), ['US', 'GB']);
assert.strictEqual('baseSalary' in office, false);
assert.strictEqual(buildJobPosting({ ...job, location: 'Remote' }), null, 'no country, so nothing for Google');

// The API terms of Himalayas and Remotive forbid passing listings on to Google Jobs
for (const id of ['himalayas', 'remotive', 'remoteok', 'jobicy', 'arbeitnow', 'something-new']) {
  assert.ok(!sourceInfo(id).googleJobs, `${id} must stay out of Google Jobs`);
}
for (const id of ['greenhouse-feed', 'ashby-feed', 'lever-feed']) assert.ok(sourceInfo(id).googleJobs, id);

// Remote OK and Remotive ask for a link to the listing itself
assert.strictEqual(creditUrl({ source: 'remoteok', canonical_url: 'https://remoteok.com/remote-jobs/1' }), 'https://remoteok.com/remote-jobs/1');
assert.strictEqual(creditUrl({ source: 'remotive' }), 'https://remotive.com');
assert.strictEqual(creditUrl(job), undefined);

console.log('✔ Google job markup and source credits passed');
