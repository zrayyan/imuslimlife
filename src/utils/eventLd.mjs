/**
 * The fields Google asks every Event to carry (Search Console, 2026-12-08: organizer, performer,
 * offers, image). Our events are free observances published by iMuslim Life, so the organizer and
 * performer are the site's Organization, the offer is free, and the image is the site logo.
 * Spread it into every Event node: `{ '@type': 'Event', ...eventExtras(url), ... }`.
 */
const SITE = 'https://imuslimlife.com';
const ORG = { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'iMuslim Life', url: `${SITE}/` };

export function eventExtras(url, validFrom) {
  return {
    image: [`${SITE}/logo512.png`],
    organizer: ORG,
    performer: ORG,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD', availability: 'https://schema.org/InStock', url, ...(validFrom ? { validFrom } : {}) },
  };
}
