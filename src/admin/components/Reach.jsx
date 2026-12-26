/** A customer's mobile number with one-tap Call and WhatsApp (owner, 2026-12-26: "phone number ... admin mein show hoga hume"). */
export const ten = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; };
export default function Reach({ phone }) {
  const n = ten(phone);
  if (!n) return <span style={{ color: '#9A6700' }}>No number yet</span>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px 10px', alignItems: 'center' }}>
      <b style={{ whiteSpace: 'nowrap' }}>{n.slice(0, 5)} {n.slice(5)}</b>
      <a href={`tel:+91${n}`}>Call</a>
      <a href={`https://wa.me/91${n}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
    </span>
  );
}
