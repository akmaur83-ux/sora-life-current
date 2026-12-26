// The name and mobile number of an account (owner, 2026-12-26: the profile page). A name saved in Account > Profile is kept under its
// own key as well, because signing in with Google writes Google's name over `full_name` every time.
const str = (v) => String(v || '').trim();
/** The name to use for this person: their own choice, then the one they joined with. '' when there is none. Pure. */
export const accountName = (user) => { const m = user?.user_metadata || {}; return str(m.sora_name) || str(m.full_name) || str(m.name); };
/** Ten digits to reach them on: the profile's number, then the number they log in with. '' when there is none. Pure. */
export const accountPhone = (user) => { const d = (str(user?.user_metadata?.contact_phone) || str(user?.phone)).replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
/** What Account > Profile saves. Pure. */
export const profileData = (name, phone10) => { const n = str(name).replace(/\s+/g, ' ').slice(0, 80); return { full_name: n, sora_name: n, contact_phone: phone10 }; };
