// ============================================================
// Every email SORA LIFESTYLE sends, as { subject, html, text }. Site copy is English; only the funny
// lines (Chirpy's bubble) are Hinglish, as the owner asked for the whole site.
// No fake urgency, no invented discounts, no health claims — the same rules as the storefront.
// ============================================================
import { SITE, layout, button, chirpySays, para, small, heading, esc, textVersion } from './emailTheme.js';
import { CHIRPY_LINES } from '../../src/lib/funQuotes.js';

const rupees = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const firstName = (name) => {
  const f = String(name || '').trim().split(/\s+/)[0] || '';
  return f.length > 30 ? '' : f;
};

// ------------------------------------------------------------------
// 1. Supabase Auth templates (pasted into Authentication → Emails).
//    {{ .ConfirmationURL }} etc. are Supabase's own Go-template fields.
// ------------------------------------------------------------------
const TRANSACTIONAL_NOTE = 'You got this email because someone used this address on soralifestyle.in. Not you? Just ignore it — nothing happens.';

export function authTemplates() {
  const url = '{{ .ConfirmationURL }}';
  const make = ({ subject, preheader, pose, line, title, lines, cta, after }) => ({
    subject,
    html: layout({
      preheader,
      body: chirpySays(line, pose) + heading(title) + lines.map((l) => para(l)).join('') + button(url, cta)
        + small(`Button not working? Copy this link into your browser:<br><a href="${url}" style="color:#1E3A2F;word-break:break-all">${url}</a>`)
        + (after ? small(after) : ''),
      footerNote: TRANSACTIONAL_NOTE,
    }),
  });
  return {
    confirmation: make({
      subject: 'Confirm your email — welcome to SORA LIFESTYLE',
      preheader: 'One tap and your account is ready.',
      pose: 'dance', line: 'Bas ek click, aur aap family ka hissa! Chirpy already dance kar raha hai. 💃',
      title: 'Confirm your email',
      lines: ['Thanks for joining SORA LIFESTYLE. Tap the button below to confirm this is your email address, and your account is ready to use.'],
      cta: 'Confirm my email',
      after: 'This link works once and expires after a while. If it has expired, just sign up or log in again and we will send a fresh one.',
    }),
    recovery: make({
      subject: 'Reset your SORA LIFESTYLE password',
      preheader: 'A fresh password is one tap away.',
      pose: 'wink', line: 'Password bhool gaye? Koi baat nahi, Chirpy bhi apna naam bhool jaata hai. 😅',
      title: 'Reset your password',
      lines: ['We got a request to reset the password for your SORA LIFESTYLE account. Tap below to choose a new one.'],
      cta: 'Choose a new password',
      after: 'Did not ask for this? You can safely ignore this email — your password stays the same.',
    }),
    magic_link: make({
      subject: 'Your SORA LIFESTYLE sign-in link',
      preheader: 'Tap to sign in — no password needed.',
      pose: 'wave', line: 'Password ki zaroorat nahi, bas yeh button dabao. Magic! ✨',
      title: 'Sign in to SORA LIFESTYLE',
      lines: ['Here is your one-time sign-in link. It works once and expires soon.'],
      cta: 'Sign me in',
    }),
    email_change: make({
      subject: 'Confirm your new email address',
      preheader: 'Confirm the change to your SORA LIFESTYLE account.',
      pose: 'happy', line: 'Naya email, naya swag. Bas confirm kar do! 😎',
      title: 'Confirm your new email',
      lines: ['You asked to change the email on your SORA LIFESTYLE account to this address. Tap below to confirm.'],
      cta: 'Confirm new email',
      after: 'Did not ask for this? Ignore this email and your account keeps its current address.',
    }),
    invite: make({
      subject: 'You are invited to SORA LIFESTYLE',
      preheader: 'Accept your invitation and set up your account.',
      pose: 'love', line: 'Aapko special invite mila hai! Chirpy ne khud card likha. 💌',
      title: 'You are invited',
      lines: ['You have been invited to create an account on SORA LIFESTYLE. Tap below to accept and set your password.'],
      cta: 'Accept invitation',
    }),
    reauthentication: {
      subject: 'Your SORA LIFESTYLE confirmation code',
      html: layout({
        preheader: 'Your one-time code is inside.',
        body: chirpySays('Security check! Chirpy guard duty pe hai. 🛡️', 'wink') + heading('Your confirmation code')
          + para('Enter this code to confirm it is you:')
          + `<p style="margin:18px 0;text-align:center;font-family:Georgia,serif;font-size:34px;letter-spacing:8px;color:#14281F"><strong>{{ .Token }}</strong></p>`
          + small('Did not ask for this? Ignore this email.'),
        footerNote: TRANSACTIONAL_NOTE,
      }),
    },
  };
}

// ------------------------------------------------------------------
// 2. Welcome mail — once per account, after the email is confirmed (or on Google sign-up).
// ------------------------------------------------------------------
export function welcomeEmail({ name } = {}) {
  const hi = firstName(name);
  const subject = hi ? `Welcome to SORA LIFESTYLE, ${hi}!` : 'Welcome to SORA LIFESTYLE!';
  const tiles = [
    ['Wellness', '/shop', 'Everyday care, honestly picked'],
    ['Fashion', '/fashion', 'Ethnic and easy wear'],
    ['Home & Living', '/homeliving', 'Cosy, crafted, home-proud'],
  ];
  const tileHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 6px"><tr>${tiles.map(([t, href, d]) => `<td width="33%" valign="top" style="padding:4px">
<a href="${SITE}${href}" target="_blank" style="display:block;text-decoration:none;background:#F4EFE4;border:1px solid #E7DFCF;border-radius:14px;padding:14px 10px;text-align:center">
<span style="display:block;font-family:Georgia,serif;font-size:15px;color:#14281F">${t}</span>
<span style="display:block;margin-top:4px;font-family:Arial,sans-serif;font-size:11.5px;line-height:1.4;color:#6B746F">${d}</span></a></td>`).join('')}</tr></table>`;
  const body = chirpySays('Swagat hai! Main Chirpy hoon — SORA ka sabse chhota employee aur aapka shopping buddy. 🐦', 'dance')
    + heading(hi ? `Welcome aboard, ${esc(hi)}!` : 'Welcome aboard!')
    + para('Your SORA LIFESTYLE account is ready. Here is what you can do with it:')
    + `<ul style="margin:0 0 6px;padding-left:20px;font-family:Arial,sans-serif;font-size:14.5px;line-height:1.75;color:#22302A">
<li>Track every order from your account page.</li>
<li>Save favourites to your wishlist for later.</li>
<li>Collect SORA Points in your wallet as you shop.</li>
</ul>`
    + tileHtml
    + button(SITE, 'Start exploring');
  return {
    subject,
    html: layout({ preheader: 'Your account is ready — here is a quick tour.', body, footerNote: 'You got this one-time email because you created an account on soralifestyle.in.' }),
    text: textVersion([subject, 'Your SORA LIFESTYLE account is ready. Track orders, save a wishlist and collect SORA Points.', `Start exploring: ${SITE}`]),
  };
}

// ------------------------------------------------------------------
// 3. Weekly funny mail — only to people whose latest choice is "yes" (marketing_consents / newsletter).
//    Every one carries a one-tap stop link. No prices or offers are invented here.
// ------------------------------------------------------------------
const WEEKLY = [
  { theme: 'Self-care weekend', pose: 'love', path: '/shop', intro: 'A little reminder from us: looking after yourself is not a luxury, it is maintenance. Browse this week’s wellness picks and treat yourself kindly.' },
  { theme: 'Outfit check', pose: 'wink', path: '/fashion', intro: 'Some new styles are waiting in Fashion. Easy kurtas, festive sets and pieces that work for the office and for dinner after.' },
  { theme: 'Home glow-up', pose: 'happy', path: '/homeliving', intro: 'Your home deserves a small upgrade too. Fresh bedding, decor and kitchen pieces are in Home & Living.' },
  { theme: 'Gift ideas', pose: 'shop', path: '/gifts', intro: 'Someone’s birthday coming up? Our gift-friendly picks across wellness, fashion and home make choosing easy.' },
  { theme: 'Points reminder', pose: 'dance', path: '/wallet', intro: 'Did you know your SORA Points live in your wallet? Peek at your balance and see how points work on your next order.' },
];

/** Monday-based ISO week number, used to rotate the theme and line so the same week gives the same mail. */
export function isoWeek(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { year: d.getUTCFullYear(), week: Math.ceil(((d - yearStart) / 86400000 + 1) / 7) };
}

export function weeklyEmail({ name, unsubscribeUrl, date = new Date() } = {}) {
  const { year, week } = isoWeek(date);
  const issue = WEEKLY[(year * 53 + week) % WEEKLY.length];
  const line = CHIRPY_LINES[(year * 53 + week) % CHIRPY_LINES.length];
  const hi = firstName(name);
  const subject = `${issue.theme} — this week at SORA LIFESTYLE`;
  const body = chirpySays(line, issue.pose)
    + heading(issue.theme)
    + para(`${hi ? `Hi ${esc(hi)}! ` : ''}${esc(issue.intro)}`)
    + button(`${SITE}${issue.path}`, 'Take a look')
    + small('Thanks for letting us into your inbox. One email a week, no spam — promise from Chirpy.');
  const footerNote = `You get this weekly email because you said yes to updates from SORA LIFESTYLE. <a href="${esc(unsubscribeUrl)}" style="color:#6B746F;text-decoration:underline">Stop these emails</a>`;
  return {
    subject,
    html: layout({ preheader: line, body, footerNote }),
    text: textVersion([subject, line, issue.intro, `${SITE}${issue.path}`, `Stop these emails: ${unsubscribeUrl}`]),
    issue: `${year}-W${String(week).padStart(2, '0')}`,
  };
}

// ------------------------------------------------------------------
// 4. Order mails — confirmed, shipped, delivered.
// ------------------------------------------------------------------
function itemsTable(items = []) {
  const rows = (Array.isArray(items) ? items : []).slice(0, 12).map((it) => `<tr>
<td style="padding:8px 0;border-bottom:1px solid #E7DFCF;font-family:Arial,sans-serif;font-size:14px;color:#22302A">${esc(it.name || 'Item')}${it.variant ? `<br><span style="font-size:12px;color:#6B746F">${esc(typeof it.variant === 'string' ? it.variant : Object.values(it.variant || {}).join(' · '))}</span>` : ''}</td>
<td align="center" style="padding:8px 6px;border-bottom:1px solid #E7DFCF;font-family:Arial,sans-serif;font-size:13px;color:#6B746F;white-space:nowrap">× ${Number(it.qty) || 1}</td>
<td align="right" style="padding:8px 0;border-bottom:1px solid #E7DFCF;font-family:Arial,sans-serif;font-size:14px;color:#22302A;white-space:nowrap">${rupees(it.line_total ?? (Number(it.unit_price) || 0) * (Number(it.qty) || 1))}</td>
</tr>`).join('');
  return rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:10px 0 4px">${rows}</table>` : '';
}

const ORDER_COPY = {
  confirmed: {
    pose: 'dance',
    line: 'Order mil gaya! Chirpy ne khushi mein teen chakkar laga liye. 🎉',
    title: 'Thank you — your order is confirmed',
    intro: (o) => o.payment_method === 'cod'
      ? 'We have received your order. You will pay in cash when it is delivered. We will email you again when it ships.'
      : 'We have received your order and your payment. We will email you again when it ships.',
    subject: (o) => `Order confirmed — ${o.order_number}`,
    preheader: 'We have your order. Here is a summary.',
  },
  shipped: {
    pose: 'shop',
    line: 'Aapka parcel nikal pada! Raste mein hai, Chirpy wave kar raha hai. 🚚',
    title: 'Your order is on its way',
    intro: () => 'Good news — your order has been handed to our delivery partner.',
    subject: (o) => `Shipped — ${o.order_number} is on its way`,
    preheader: 'Your parcel has left us.',
  },
  delivered: {
    pose: 'love',
    line: 'Parcel pahunch gaya! Unboxing ka maza lo. 📦💚',
    title: 'Delivered!',
    intro: () => 'Your order has been delivered. We hope you love it. If anything is not right, our Help page is the quickest way to reach us.',
    subject: (o) => `Delivered — ${o.order_number}`,
    preheader: 'Your SORA LIFESTYLE order has arrived.',
  },
};

export const ORDER_KINDS = Object.keys(ORDER_COPY);

export function orderEmail(kind, order) {
  const copy = ORDER_COPY[kind];
  if (!copy || !order) return null;
  const c = order.customer || {};
  const hi = firstName(c.firstName || c.name);
  const total = Number(order.amount_paise) > 0 ? Number(order.amount_paise) / 100 : null;
  const track = kind === 'shipped' && /^https:\/\//.test(order.tracking_url || '')
    ? button(order.tracking_url, 'Track my parcel')
    : button(`${SITE}/account`, kind === 'delivered' ? 'View my order' : 'See order status');
  const trackNo = kind === 'shipped' && order.tracking_number ? para(`Tracking number: <strong>${esc(order.tracking_number)}</strong>`) : '';
  const address = kind === 'confirmed' && (c.address || c.city)
    ? small(`Delivering to: ${esc([c.firstName, c.lastName].filter(Boolean).join(' '))}, ${esc([c.address, c.apartment, c.city, c.state, c.pin].filter(Boolean).join(', '))}`)
    : '';
  const body = chirpySays(copy.line, copy.pose)
    + heading(copy.title)
    + para(`${hi ? `Hi ${esc(hi)}! ` : ''}${esc(copy.intro(order))}`)
    + para(`Order number: <strong>${esc(order.order_number)}</strong>`, 'margin-bottom:4px')
    + trackNo
    + (kind === 'confirmed' ? itemsTable(order.items) : '')
    + (kind === 'confirmed' && total != null ? para(`<strong>Total: ${rupees(total)}</strong>`, 'text-align:right;margin-top:8px') : '')
    + address
    + track;
  return {
    subject: copy.subject(order),
    html: layout({ preheader: copy.preheader, body, footerNote: 'You got this email about an order placed on soralifestyle.in.' }),
    text: textVersion([copy.subject(order), copy.intro(order), `Order number: ${order.order_number}`, `${SITE}/account`]),
  };
}

// ------------------------------------------------------------------
// 5. To a SORA store's owner: a real order came in (0082). The buyer is named only if they agreed to share their details.
// ------------------------------------------------------------------
export function storeSaleEmail({ owner, store, orderNumber, items = [], earn = 0, buyer = '', first = false } = {}) {
  const hi = firstName(owner);
  const amount = `₹${(Number(earn) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const subject = first ? `Your first order! You earn about ${amount}` : `New order in ${store}: you earn about ${amount}`;
  const body = chirpySays(first ? 'Pehla order! Chirpy naach raha hai, aap bhi naach lo. 💃' : 'Ek aur order! Dukaan chal padi hai, shutter mat girana. 🛍️', 'dance')
    + heading(first ? 'Your first order is in' : 'You have a new order')
    + para(`${hi ? `Hi ${esc(hi)}! ` : ''}${buyer ? `${esc(buyer)} just bought` : 'Someone just bought'} from your store, ${esc(store)}.`)
    + itemsTable(items)
    + para(`<strong>You earn about ${amount}</strong>`, 'text-align:right;margin-top:8px')
    + small('It is confirmed once the return window closes. If the order is cancelled or returned, the earning goes with it.')
    + para('Nothing for you to do: SORA packs, ships and handles returns.')
    + button(`${SITE}/stores/my/orders`, 'See the order');
  return {
    subject,
    html: layout({ preheader: `Order ${orderNumber}`, body, footerNote: 'You got this email because you own a store on soralifestyle.in.' }),
    text: textVersion([subject, `Order number: ${orderNumber}`, 'It is confirmed once the return window closes.', `${SITE}/stores/my/orders`]),
  };
}
