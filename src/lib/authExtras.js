import { useEffect, useState } from 'react';
import { supabase, SUPABASE_PUBLIC } from './supabase.js';

// ============================================================
// Sign-in helpers beyond email and password (owner, 2026-12-20: "email pe verify link nhi a rha or phone number se
// bhi verify ho ... google se login bhi nhi ho rha").
//  * which sign-in methods the project has actually switched on (Google, phone), read from Supabase's public
//    auth settings, so the page never shows a button that ends on an error;
//  * sending the confirmation email again;
//  * phone number sign-in with a one-time code by SMS.
// ============================================================
let settingsPromise = null;
export function fetchAuthSettings() {
  if (!settingsPromise) {
    settingsPromise = (SUPABASE_PUBLIC.url
      ? fetch(`${SUPABASE_PUBLIC.url}/auth/v1/settings`, { headers: { apikey: SUPABASE_PUBLIC.key } }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      : Promise.resolve(null));
  }
  return settingsPromise;
}

/** { ready, google, phone } — true only when the project has that method switched on. */
export function useAuthMethods() {
  const [m, setM] = useState({ ready: false, google: false, phone: false });
  useEffect(() => {
    let on = true;
    fetchAuthSettings().then((s) => { if (on) setM({ ready: true, google: Boolean(s?.external?.google), phone: Boolean(s?.external?.phone) }); });
    return () => { on = false; };
  }, []);
  return m;
}

/** Send the sign-up confirmation email again. */
export async function resendConfirmation(email) {
  const emailRedirectTo = typeof window !== 'undefined' ? `${window.location.origin}/account` : undefined;
  const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo } });
  return { error };
}

/** An Indian mobile number in E.164 (+91XXXXXXXXXX), or null. Accepts 10 digits, 0-prefixed, or +91. */
export function normaliseIndianMobile(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  const ten = d.length === 10 ? d : d.length === 11 && d.startsWith('0') ? d.slice(1) : d.length === 12 && d.startsWith('91') ? d.slice(2) : null;
  return ten && /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : null;
}

/** Text a one-time code to this number (signs up a new number, signs in a known one). */
export async function sendPhoneCode(phone, fullName) {
  const { error } = await supabase.auth.signInWithOtp({ phone, options: fullName ? { data: { full_name: fullName } } : undefined });
  return { error };
}

/** Check the code. On success the session starts and the account page opens. */
export async function verifyPhoneCode(phone, token) {
  const { data, error } = await supabase.auth.verifyOtp({ phone, token: String(token).trim(), type: 'sms' });
  return { error, session: data?.session ?? null };
}
