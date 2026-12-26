// A friend opened a member's card link (0087). Called from /api/creator/track (the plan's functions are all in use). The device and the
// network are turned into keyed hashes here, so the database can tell two people apart and never knows who they are. The database
// decides whether the visit counts; the answer gives nothing away.
import { createHmac } from 'node:crypto';
import { callRpc, getUserIdFromToken } from './supabaseAdmin.js';
import { getClientIp } from './rateLimit.js';

const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp\/|telegram|headless|curl|wget|python|okhttp|axios|node-fetch|lighthouse|slurp|monitor/i;
/** One home or phone on IPv6 is a /64, whatever address it uses today. */
export function network(ip) {
  const v = String(ip || '').toLowerCase().replace(/^::ffff:(?=\d+\.)/, ''); if (!v.includes(':')) return v;
  const [a, b = ''] = v.split('::'); const l = a ? a.split(':') : []; const r = b ? b.split(':') : []; const all = v.includes('::') ? [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill('0'), ...r] : l;
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}
export const isBot = (ua) => !ua || String(ua).length < 20 || BOT.test(ua);

export async function cardOpen(req, res, body, sb) {
  const code = String(body.card || '').toLowerCase(); const visitor = String(body.visitorId || ''); const ip = getClientIp(req);
  if (!/^[a-z2-9]{8}$/.test(code) || !/^[a-f0-9-]{36}$/.test(visitor)) return res.status(400).json({ ok: false });
  if (!sb.configured || !sb.serviceKey || ip === 'unknown' || isBot(req.headers?.['user-agent'])) return res.status(200).json({ ok: true });
  try {
    const mark = (v) => createHmac('sha256', sb.serviceKey).update(`sora-card-open:${v}`).digest('hex').slice(0, 40);
    const viewer = await getUserIdFromToken(req.headers?.authorization, sb);
    await callRpc('card_share_open', { p_code: code, p_visitor: mark(`d:${visitor}`), p_net: mark(`n:${network(ip)}`), p_viewer: viewer || null }, sb);
  } catch (e) { console.error('[card-open] failed:', e?.message); }
  return res.status(200).json({ ok: true });
}
