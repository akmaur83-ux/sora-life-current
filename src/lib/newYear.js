// ============================================================
// The seasonal band at the top of the homepage, by date (India time), 2026-12-27.
// Owner: "christmas theme hta ke ab new year theme bnao". Christmas is over, so:
//
//   1 Nov – 25 Dec   the winter band, dressed for Christmas (WinterDeals.jsx)
//   NEW_YEAR window  the New Year band, midnight and champagne gold (NewYearDeals.jsx)
//   after it         no seasonal band, so Christmas never comes back in January
//
// To switch the New Year band off early, set NEW_YEAR.on to false. To move its dates,
// change from / to (inclusive, YYYY-MM-DD in India time). Nothing else needs touching:
// SeasonSwitch.jsx and Header.jsx both ask seasonBand().
// ============================================================
import { isWinterSeason } from './winterDeals.js';

export const NEW_YEAR = Object.freeze({ on: true, from: '2026-12-26', to: '2027-01-07', year: 2027 });

/** YYYY-MM-DD for a moment, in India time. */
export const istDay = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

/** Whether the New Year band is showing on this date. */
export function isNewYearSeason(now = Date.now(), cfg = NEW_YEAR) {
  if (!cfg.on) return false;
  const d = istDay(now);
  return d >= cfg.from && d <= cfg.to;
}

/** The moment the new year starts in India: midnight IST, 1 January. */
export const newYearAt = (year = NEW_YEAR.year) => Date.parse(`${year}-01-01T00:00:00+05:30`);

/** 'christmas' | 'newyear' | null — which band the homepage shows today. */
export function seasonBand(now = Date.now(), cfg = NEW_YEAR) {
  if (isNewYearSeason(now, cfg)) return 'newyear';
  if (!isWinterSeason(now)) return null;
  const d = istDay(now);
  const md = d.slice(5);
  // Christmas runs from November up to and including 25 December; past that, January and
  // February included, the winter band (Santa, trees, sleighs) stays away.
  if (md >= '11-01' && md <= '12-25') return 'christmas';
  return null;
}

/**
 * The line under the heading. Before midnight on 31 December it counts down; on the day
 * it welcomes the year; after that a quiet line. Pure, so it can be tested.
 */
export function newYearLine(now = Date.now(), year = NEW_YEAR.year) {
  const at = newYearAt(year);
  const left = at - now;
  if (left > 0) {
    const days = Math.ceil(left / 86400000);
    if (days <= 1) {
      const hours = Math.max(1, Math.ceil(left / 3600000));
      return { kind: 'count', text: hours === 1 ? 'Under an hour to go' : `${hours} hours to go` };
    }
    return { kind: 'count', text: `${days} days to go` };
  }
  if (istDay(now) === `${year}-01-01`) return { kind: 'day', text: 'Welcome to a beautiful new year' };
  return { kind: 'after', text: 'New year, new rituals' };
}

/** Days, hours and minutes left to midnight IST on 1 January, or null once the year has begun. Pure. */
export function newYearCountdown(now = Date.now(), year = NEW_YEAR.year) {
  const left = newYearAt(year) - now;
  if (left <= 0) return null;
  const mins = Math.ceil(left / 60000);
  return { d: Math.floor(mins / 1440), h: Math.floor((mins % 1440) / 60), m: mins % 60 };
}
