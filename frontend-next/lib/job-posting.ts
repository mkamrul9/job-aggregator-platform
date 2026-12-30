import type { JobDetailResponse } from './job-detail-helper';

// Without Georgia, which is also a country
const US_STATE_NAMES = (
  'Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,' +
  'Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,' +
  'New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,' +
  'South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming'
).split(',');

/** Country names and codes that locations are written with. */
const COUNTRIES: Map<string, string> = (() => {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const map = new Map<string, string>();
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  // Not countries, or (Georgia) more often a US state
  const skip = new Set(['EU', 'EZ', 'UN', 'XA', 'XB', 'QO', 'ZZ', 'GE']);
  for (const a of letters) {
    for (const b of letters) {
      const code = a + b;
      const name = names.of(code);
      const current = Intl.getCanonicalLocales(`und-${code}`)[0] === `und-${code}`; // leaves out retired codes
      if (name && name !== code && current && !skip.has(code)) map.set(name.toLowerCase(), code);
    }
  }
  const others: Record<string, string> = {
    us: 'US', usa: 'US', 'u.s.': 'US', 'united states of america': 'US', 'd.c.': 'US', dc: 'US',
    uk: 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'northern ireland': 'GB', uae: 'AE', ksa: 'SA', korea: 'KR',
    'czech republic': 'CZ', turkey: 'TR', 'hong kong': 'HK', 'the netherlands': 'NL',
  };
  for (const [name, code] of Object.entries(others)) map.set(name, code);
  for (const state of US_STATE_NAMES) map.set(state.toLowerCase(), 'US');
  for (const province of ['ontario', 'quebec', 'québec', 'british columbia', 'alberta']) map.set(province, 'CA');
  return map;
})();

/** Cities that job boards often write without a country. */
const CITIES: Record<string, string> = {
  'san francisco': 'US', 'new york': 'US', 'new york city': 'US', nyc: 'US', seattle: 'US', austin: 'US', boston: 'US',
  london: 'GB', dublin: 'IE', berlin: 'DE', munich: 'DE', paris: 'FR', amsterdam: 'NL', stockholm: 'SE', 'tel aviv': 'IL',
  toronto: 'CA', vancouver: 'CA', montreal: 'CA', ottawa: 'CA', calgary: 'CA', bangalore: 'IN', bengaluru: 'IN',
  tokyo: 'JP', sydney: 'AU', melbourne: 'AU', 'são paulo': 'BR', 'sao paulo': 'BR', bogota: 'CO', 'bogotá': 'CO', dhaka: 'BD',
};

// Without AR, DE, ID and IN, which are as often Argentina, Germany, Indonesia and India
const US_STATES = new Set(
  ('AL AK AZ CA CO CT FL GA HI IL IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD ' +
    'TN TX UT VT VA WA WV WI WY').split(' '),
);

/** The country of one place such as "Palo Alto, CA", "Remote Ireland" or "London, UK". Undefined when unsure. */
export function countryOf(place: string): string | undefined {
  const parts = place
    .replace(/\bremote\b/gi, ',')
    .split(/[,()–—]|\s-\s/)
    .map((p) => p.replace(/^[\s-]+|[\s-]+$/g, ''))
    .filter(Boolean);
  if (parts.length === 0) return undefined;

  const last = parts[parts.length - 1];
  const city = CITIES[parts[0].toLowerCase()];
  if (city && (parts.length === 1 || last === city)) return city; // "Toronto, CA" is Canada
  if (parts.length > 1 && US_STATES.has(last)) return 'US'; // "Vancouver, WA" and "Lebanon, NH" are not
  for (const part of [...parts].reverse()) {
    const code = COUNTRIES.get(part.toLowerCase());
    if (code) return code;
  }
  return undefined;
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function toHtml(text: string): string {
  return text.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
}

const EMPLOYMENT_TYPES: Partial<Record<JobDetailResponse['job_type'], string>> = {
  FULL_TIME: 'FULL_TIME',
  PART_TIME: 'PART_TIME',
  CONTRACT: 'CONTRACTOR',
  INTERNSHIP: 'INTERN',
};

/**
 * Google's description of a job (developers.google.com/search/docs/appearance/structured-data/job-posting).
 * Google refuses jobs without a country, so this returns null when the location does not name one.
 */
export function buildJobPosting(job: JobDetailResponse): Record<string, unknown> | null {
  const places = job.location.split(/[;|/]|\bor\b/).map((p) => p.trim()).filter(Boolean);
  const known = places.map((place) => ({ place, country: countryOf(place) })).filter((p) => p.country);
  if (known.length === 0) return null;

  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const where =
    job.remote_eligibility === 'FULLY_REMOTE'
      ? {
          jobLocationType: 'TELECOMMUTE',
          applicantLocationRequirements: [...new Set(known.map((p) => p.country as string))].map((code) => ({
            '@type': 'Country',
            name: names.of(code),
          })),
        }
      : {
          jobLocation: known.map(({ place, country }) => ({
            '@type': 'Place',
            address: { '@type': 'PostalAddress', addressLocality: place.split(',')[0].trim(), addressCountry: country },
          })),
        };

  const { salary } = job;
  const employmentType = EMPLOYMENT_TYPES[job.job_type];
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: toHtml(job.description),
    datePosted: job.published_at,
    ...(job.expires_at ? { validThrough: job.expires_at } : {}),
    hiringOrganization: { '@type': 'Organization', name: job.company },
    ...where,
    ...(employmentType ? { employmentType } : {}),
    ...(salary && (salary.min || salary.max)
      ? {
          baseSalary: {
            '@type': 'MonetaryAmount',
            currency: salary.currency,
            value: {
              '@type': 'QuantitativeValue',
              ...(salary.min ? { minValue: salary.min } : {}),
              ...(salary.max ? { maxValue: salary.max } : {}),
              unitText: salary.period === 'MONTHLY' ? 'MONTH' : 'YEAR',
            },
          },
        }
      : {}),
    directApply: false,
  };
}
