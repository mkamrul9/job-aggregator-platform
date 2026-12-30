/** The address people use, without a slash at the end. Search engines and link previews need it. */
export const SITE_URL = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/+$/, '');

/** Who runs this site and how to reach them. Shown on the privacy and terms pages. */
export const OPERATOR_NAME = process.env.OPERATOR_NAME || '';
export const CONTACT_EMAIL = process.env.CONTACT_EMAIL || '';
