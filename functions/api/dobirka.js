// Безкоштовна добірка «Реставрація за розрахунком»: форма на /dentart-dobirka.
//
// POST            — надсилає лист із кнопкою «Завантажити PDF». У базу розсилки адреса ще не потрапляє.
// GET ?k=<ключ>   — людина відкрила добірку зі своєї скриньки: адреса додається до книги «ДентАрт — добірка»
//                   у SendPulse, і відкривається PDF. Так у базі не буде чужих і вигаданих адрес.
//
// Ключ у посиланні — зашифровані ім'я й адреса, відкритим текстом їх там немає.
// Секрети (Cloudflare): SENDPULSE_API_KEY або SENDPULSE_ID, SENDER_EMAIL, SENDER_NAME, SELFTEST_KEY.

const API = "https://api.sendpulse.com";
const SITE = "https://radlinsky.com.ua";
const PAGE = "/dentart-dobirka";
const PDF = "/files/dentart-dobirka-restavratsiia-za-rozrakhunkom.pdf";
const BOOK_ID = 89683130; // книга «ДентАрт — добірка»
const FROM_NAME = "Навчальний центр «Аполлонія»";
const LINK_DAYS = 30;     // пізніше посилання лише відкриває PDF і нікого не додає
const MAIL_PAUSE = 600;   // на ту саму адресу не частіше, ніж раз на 10 хвилин
const IP_WINDOW = 3600, IP_LIMIT = 8;

const enc = new TextEncoder(), dec = new TextDecoder();

function b64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const b64url = (bytes) => b64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- перевірка полів ---------- */

export function cleanEmail(v) {
  const s = String(v == null ? "" : v).trim().toLowerCase();
  return s.length <= 120 && /^[^\s@<>()\[\]\\,;:"]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(s) && !s.includes("..") ? s : "";
}

// Ім'я йде в лист, тому лише літери, пробіл, дефіс і апостроф. Усе інше (посилання, цифри) — лист без імені.
export function cleanName(v) {
  const s = String(v == null ? "" : v).replace(/\s+/g, " ").trim();
  return s.length >= 2 && s.length <= 40 && /^[\p{L}\p{M}][\p{L}\p{M}'’ʼ\- ]*$/u.test(s) ? s : "";
}

/* ---------- ключ у посиланні ---------- */

async function aesKey(env) {
  const h = await crypto.subtle.digest("SHA-256", enc.encode("dobirka|" + env.SELFTEST_KEY));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(data, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), enc.encode(JSON.stringify(data))));
  const all = new Uint8Array(iv.length + ct.length);
  all.set(iv); all.set(ct, iv.length);
  return b64url(all);
}

export async function unseal(token, env) {
  try {
    const all = unb64url(String(token));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, await aesKey(env), all.slice(12));
    return JSON.parse(dec.decode(pt));
  } catch (_) { return null; }
}

/* ---------- лист ---------- */

export function letter(name, link) {
  const hello = name ? `Доброго дня, ${name}!` : "Доброго дня!";
  const subject = "Ваша добірка «Реставрація за розрахунком»";
  const L1 = "Ось ваша добірка — сім клінічних протоколів Сергія Радлінського з архіву журналу «ДентАрт».";
  const L2 = "Усередині: просторові орієнтири в системній реставрації, реставрація за розрахунком, золотий коефіцієнт для нижніх різців, контактні поверхні верхніх і нижніх передніх зубів, відновлення зуба з поздовжнім розколом.";
  const L3 = "Кожен розділ — резюме статті та ключові фото. Повний текст із усіма ілюстраціями відкритий на сайті, посилання є в кінці кожного розділу.";
  const L4 = "Час від часу надсилатимемо матеріали журналу й анонси курсів. У кожному такому листі буде посилання, щоб відписатися.";
  const L5 = "Маєте питання? Просто дайте відповідь на цей лист.";
  const F = "Ви отримали цей лист, бо цю адресу вказали на сторінці добірки статей «ДентАрт» на radlinsky.com.ua. Якщо це були не ви, не відкривайте добірку, і більше листів не буде.";
  const text = [hello, "", L1, "", "Завантажити PDF: " + link, "", L2, "", L3, "", L4, "", L5, "", "З повагою,", "Навчальний центр «Аполлонія» С. Радлінського", "", F].join("\n");
  const A = "font-family:Arial,Helvetica,sans-serif;";
  const p = (s, size = 14, color = "#4a4a46", mb = 18) => `<p style="margin:0 0 ${mb}px;${A}font-size:${size}px;line-height:1.6;color:${color}">${s}</p>`;
  const html = `<!doctype html><html lang="uk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f6f2ea">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Сім клінічних протоколів Сергія Радлінського — за посиланням усередині</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f6f2ea"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #e6dfd0">
<tr><td style="background:#143b36;padding:22px 36px"><img src="${SITE}/images/logo-full.png" alt="Навчальний центр «Аполлонія»" width="168" style="display:block;width:168px;height:auto;border:0"></td></tr>
<tr><td style="padding:34px 36px 26px">
<p style="margin:0 0 12px;${A}font-size:11px;letter-spacing:2px;text-transform:uppercase;font-weight:bold;color:#b08a4a">Безкоштовна добірка</p>
<h1 style="margin:0 0 24px;font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:29px;line-height:1.25;color:#141413">Реставрація за розрахунком</h1>
${p(esc(hello), 16, "#141413")}
${p(L1, 16, "#141413", 22)}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px"><tr><td style="background:#b08a4a;border-radius:3px"><a href="${esc(link)}" style="display:inline-block;padding:15px 32px;${A}font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">Завантажити PDF</a></td></tr></table>
${p(L2)}
${p(L3)}
<div style="border-top:1px solid #e3ddd0;height:1px;line-height:1px;font-size:1px;margin:6px 0 20px">&nbsp;</div>
${p(L4)}
${p(L5)}
${p("З повагою,<br><span style=\"color:#141413\">Навчальний центр «Аполлонія» С. Радлінського</span>", 14, "#4a4a46", 0)}
</td></tr>
<tr><td style="background:#0f2b28;padding:22px 36px">
<p style="margin:0 0 8px;${A}font-size:12px;line-height:1.6;color:#b9c4c1">${F}</p>
<p style="margin:0;${A}font-size:12px;line-height:1.6"><a href="${SITE}" style="color:#d9b06a;text-decoration:none">radlinsky.com.ua</a></p>
</td></tr></table>
</td></tr></table>
</body></html>`;
  return { subject, text, html };
}

/* ---------- SendPulse ---------- */

const spKey = (env) => env.SENDPULSE_API_KEY || env.SENDPULSE_ID;

async function sp(env, path, method, body) {
  const r = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + spKey(env) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, json };
}

function sendLetter(email, name, link, env) {
  const m = letter(name, link);
  return sp(env, "/smtp/emails", "POST", { email: {
    subject: m.subject, html: b64(enc.encode(m.html)), text: m.text,
    from: { name: env.SENDER_NAME || FROM_NAME, email: String(env.SENDER_EMAIL).trim().toLowerCase() },
    to: [{ email, ...(name ? { name } : {}) }],
  } });
}

// Додає адресу до книги. Якщо вона там уже є (навіть відписана), нічого не змінює.
export async function addToBook(email, name, env) {
  const was = await sp(env, `/addressbooks/${BOOK_ID}/emails/${encodeURIComponent(email)}`, "GET");
  if (was.ok && was.json && String(was.json.email || "").toLowerCase() === email) return { added: false, already: true };
  const r = await sp(env, `/addressbooks/${BOOK_ID}/emails`, "POST", { emails: [{ email, variables: name ? { name } : {} }] });
  return { added: r.ok && !!(r.json && r.json.result), status: r.status };
}

/* ---------- обмеження частоти ---------- */
// Пам'ятаємо лише відбиток адреси чи IP у кеші Cloudflare, без самих адрес.

async function mark(kind, value) {
  const h = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(kind + "|" + value)))).slice(0, 32);
  return new Request(`${SITE}/__dobirka/${kind}/${h}`);
}
async function seen(kind, value) {
  const hit = await caches.default.match(await mark(kind, value));
  return hit ? Number(await hit.text()) || 0 : 0;
}
async function remember(kind, value, n, ttl) {
  await caches.default.put(await mark(kind, value), new Response(String(n), { headers: { "Cache-Control": "max-age=" + ttl } }));
}

/* ---------- запити ---------- */

export async function onRequestPost({ request, env }) {
  const isJson = (request.headers.get("Content-Type") || "").includes("application/json");
  const reply = (ok, status, error) => isJson
    ? Response.json(ok ? { ok: true } : { ok: false, error }, { status, headers: { "Cache-Control": "no-store" } })
    : new Response(null, { status: 303, headers: { Location: `${PAGE}#${ok ? "lm-ok" : error === "email" ? "lm-bad-email" : "lm-bad-send"}`, "Cache-Control": "no-store" } });

  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return reply(false, 403, "origin");

  let f = {};
  try { f = isJson ? await request.json() : Object.fromEntries(await request.formData()); } catch (_) {}
  if (!f || typeof f !== "object") f = {};
  if (String(f.website || "").trim()) return reply(true, 200); // приховане поле заповнюють лише роботи

  const email = cleanEmail(f.email), name = cleanName(f.name);
  if (!email) return reply(false, 400, "email");
  if (!spKey(env) || !env.SENDER_EMAIL || !env.SELFTEST_KEY) return reply(false, 503, "send");

  const ip = request.headers.get("CF-Connecting-IP") || "";
  const [already, tries] = await Promise.all([seen("mail", email), ip ? seen("ip", ip) : 0]);
  if (already) return reply(true, 200);                        // лист щойно пішов, другий не потрібен
  if (tries >= IP_LIMIT) return reply(false, 429, "send");

  const link = `${new URL(request.url).origin}/api/dobirka?k=${await seal({ e: email, n: name, t: Date.now() }, env)}`;
  const r = await sendLetter(email, name, link, env);
  console.log("dobirka: лист", r.status, r.ok ? "" : JSON.stringify(r.json || {}).slice(0, 200));
  if (!r.ok) return reply(false, 502, "send");
  await Promise.all([remember("mail", email, 1, MAIL_PAUSE), ip ? remember("ip", ip, tries + 1, IP_WINDOW) : null]);
  return reply(true, 200);
}

export async function onRequestGet({ request, env, waitUntil }) {
  const k = new URL(request.url).searchParams.get("k");
  if (!k) return Response.redirect(new URL(PAGE, request.url).href, 302);
  if (env.SELFTEST_KEY && spKey(env)) {
    const d = await unseal(k, env);
    if (d && d.e && Date.now() - Number(d.t) < LINK_DAYS * 864e5) {
      waitUntil(addToBook(d.e, d.n || "", env)
        .then(x => console.log("dobirka: книга", x.already ? "вже є" : x.added ? "додано" : "не додано " + x.status))
        .catch(e => console.log("dobirka: книга, збій", String(e && e.message).slice(0, 120))));
    }
  }
  return new Response(null, { status: 302, headers: { Location: PDF, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
