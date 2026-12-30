/** Choices for the "date posted" filter, in days. */
export const POSTED_OPTIONS = [
  { days: 1, label: 'Last 24 hours' },
  { days: 3, label: 'Last 3 days' },
  { days: 7, label: 'Last 7 days' },
  { days: 30, label: 'Last 30 days' },
];

/** Choices for the "pay" filter, in US dollars a year. */
export const PAY_OPTIONS = [50_000, 75_000, 100_000, 125_000, 150_000, 200_000].map((amount) => ({
  amount,
  label: `$${amount / 1000}k+ a year`,
}));
