import { JobDetail } from './mock-data';

export function formatSalary(salary?: JobDetail['salary']): string {
  if (!salary) return 'Salary not listed';
  const currencySymbol = ({ BDT: '৳', USD: '$', EUR: '€', GBP: '£' } as Record<string, string>)[salary.currency] ?? `${salary.currency} `;
  const period = salary.period === 'MONTHLY' ? '/mo' : '/yr';

  if (salary.min && salary.max) {
    return `${currencySymbol}${salary.min.toLocaleString()} – ${currencySymbol}${salary.max.toLocaleString()}${period}`;
  } else if (salary.min) {
    return `From ${currencySymbol}${salary.min.toLocaleString()}${period}`;
  } else if (salary.max) {
    return `Up to ${currencySymbol}${salary.max.toLocaleString()}${period}`;
  }
  return 'Competitive';
}

export function formatTimeAgo(dateString: string): string {
  const published = new Date(dateString);
  if (Number.isNaN(published.getTime())) return 'Date unknown';
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - published.getTime()) / (1000 * 60 * 60 * 24));
  
  if (diffDays <= 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`;
  return 'Over a year ago';
}

/** Turns FULL_TIME into "Full time". */
export function readable(value: string): string {
  const text = value.replace(/_/g, ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
