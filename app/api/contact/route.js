// Contact form endpoint. Replaces the old WordPress (Elementor) form handler.
// Sends each lead by email through Resend (https://resend.com).
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY  required to send email
//   CONTACT_TO      where leads go (default: kobi@sahar-p.co.il)
//   CONTACT_FROM    sender (default: Resend's test sender, which can only send to
//                   the email address of the Resend account itself; after verifying
//                   sahar-p.co.il in Resend, set e.g. "אתר סהר פרסום <site@sahar-p.co.il>")
//
// If email can't be sent, the visitor is asked to call, and the lead is also written to the
// Vercel runtime log (kept for a short time only).

export const dynamic = 'force-dynamic';

const MAX_FIELDS = 12;
const MAX_LEN = 2000;
const hits = new Map(); // simple per-instance rate limit

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function clean(s, n = MAX_LEN) {
  return String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, n);
}

function limited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > 5;
}

export async function POST(request) {
  let data;
  try {
    data = await request.json();
  } catch {
    return json({ error: 'בקשה לא תקינה' }, 400);
  }

  // Honeypot: bots fill the hidden field. Pretend success.
  if (data && clean(data.hp)) return json({ ok: true });

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return json({ error: 'נשלחו יותר מדי פניות. נסו שוב בעוד כמה דקות או התקשרו: 077-5439142' }, 429);

  const fields = Array.isArray(data?.fields) ? data.fields.slice(0, MAX_FIELDS) : [];
  const rows = fields
    .map((f) => ({ label: clean(f?.label, 80) || 'שדה', type: clean(f?.type, 20), value: clean(f?.value) }))
    .filter((f) => f.value);

  const name = rows.find((r) => /שם|name/i.test(r.label))?.value || '';
  const phone = rows.find((r) => r.type === 'tel' || /טלפון|נייד|phone/i.test(r.label))?.value || '';
  const email = rows.find((r) => r.type === 'email' || /מייל|email/i.test(r.label))?.value || '';

  if (!name) return json({ error: 'נא למלא שם' }, 400);
  if (!phone && !email) return json({ error: 'נא למלא טלפון או אימייל כדי שנוכל לחזור אליך' }, 400);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'כתובת האימייל לא תקינה' }, 400);
  if (phone && !/^[0-9+()#*\-.\s]{7,20}$/.test(phone)) return json({ error: 'מספר הטלפון לא תקין' }, 400);

  const page = clean(data?.page, 300);
  const title = clean(data?.title, 200);
  const when = new Date().toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem' });

  const subject = `פנייה חדשה מהאתר: ${name}`;
  const text = [
    `פנייה חדשה מאתר sahar-p.co.il (${when})`,
    '',
    ...rows.map((r) => `${r.label}: ${r.value}`),
    '',
    `עמוד: ${title} https://www.sahar-p.co.il${page}`,
  ].join('\n');
  const html =
    `<div dir="rtl" style="font-family:Arial,sans-serif;font-size:16px">` +
    `<h2 style="margin:0 0 12px">פנייה חדשה מהאתר</h2>` +
    `<table cellpadding="6" style="border-collapse:collapse">` +
    rows.map((r) => `<tr><th align="right" style="border-bottom:1px solid #ddd">${esc(r.label)}</th><td style="border-bottom:1px solid #ddd">${esc(r.value)}</td></tr>`).join('') +
    `</table><p style="color:#555">עמוד: ${esc(title)}<br>https://www.sahar-p.co.il${esc(page)}<br>${esc(when)}</p></div>`;

  const key = process.env.RESEND_API_KEY;
  const to = (process.env.CONTACT_TO || 'kobi@sahar-p.co.il').split(',').map((s) => s.trim()).filter(Boolean);
  const from = process.env.CONTACT_FROM || 'אתר סהר פרסום <onboarding@resend.dev>';

  if (key) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from, to, subject, text, html, ...(email ? { reply_to: email } : {}) }),
      });
      if (r.ok) return json({ ok: true });
      console.error('[contact] resend failed', r.status, await r.text().catch(() => ''));
    } catch (err) {
      console.error('[contact] resend error', err);
    }
  } else {
    console.error('[contact] RESEND_API_KEY is not set; lead kept in log only');
  }

  // Fallback: keep the lead in the runtime log, and ask the visitor to call.
  console.log('[contact] LEAD', JSON.stringify({ when, page, rows }));
  return json({ error: 'לא הצלחנו לשלוח את הטופס כרגע. אפשר להתקשר אלינו: 077-5439142' }, 502);
}

export function GET() {
  return json({ error: 'Method not allowed' }, 405);
}
