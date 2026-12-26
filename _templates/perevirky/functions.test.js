// Перевірка функцій сайту без мережі й без справжніх ключів.
// Запуск із кореня сайту:  bun test ./_templates/perevirky/functions.test.js
import { test, expect, beforeEach, afterEach } from "bun:test";
import { existsSync } from "fs";
import * as wfp from "../../functions/api/wfp.js";
import * as thanks from "../../functions/thank-you.js";
import * as kab from "../../functions/kurs/kabinet/_middleware.js";

const SITE = "https://example.test";
const realFetch = globalThis.fetch, realLog = console.log;
let sent, metaReply;
beforeEach(() => {
  sent = []; metaReply = { status: 200, body: '{"events_received":1}' }; console.log = () => {};
  globalThis.fetch = async (url, init) => {
    const kind = String(url).includes("facebook") ? "meta" : String(url).includes("sendpulse") ? "mail" : "?";
    sent.push({ kind, body: JSON.parse(init.body) });
    return kind === "meta" ? new Response(metaReply.body, { status: metaReply.status }) : new Response('{"result":true}');
  };
});
afterEach(() => { globalThis.fetch = realFetch; console.log = realLog; });

/* ---------- оплата ---------- */
const env = { WFP_SECRET_KEY: "k", META_CAPI_TOKEN: "t", BUYER_EMAIL_ON: "1", SENDPULSE_ID: "s", SENDER_EMAIL: "from@example.test", KABINET_PASS: "p" };
const COURSE = "Онлайн майстер-курс Сергія Радлінського";                       // назва товару в посиланні з 1.01.2027
const BUNDLE = "Знижка 60% Комплект із семи онлайн майстер-класів «Аполлонії» 2026 року";
async function pay(name, amount, extra = {}) {
  const d = { merchantAccount: "m", orderReference: "T-1", amount, currency: "UAH", authCode: "1", cardPan: "4***1", transactionStatus: "Approved", reasonCode: 1100,
    email: "buyer@example.test", products: [{ name }], ...extra };
  d.merchantSignature ??= wfp.hmacMd5Hex("k", [d.merchantAccount, d.orderReference, d.amount, d.currency, d.authCode, d.cardPan, d.transactionStatus, d.reasonCode].join(";"));
  const r = await wfp.onRequestPost({ request: new Request(SITE + "/api/wfp", { method: "POST", body: JSON.stringify(d) }), env, waitUntil() {} });
  return { status: r.status, mails: sent.filter(x => x.kind === "mail"), metas: sent.filter(x => x.kind === "meta") };
}
const subject = m => m.body.email.subject;

test("курс за 3 890 і за 5 999: лист із кабінетом", async () => {
  for (const a of [3890, 5999]) { sent = []; const r = await pay(COURSE, a); expect(r.status).toBe(200); expect(r.mails.length).toBe(1); expect(subject(r.mails[0])).toContain("онлайн-курсу"); }
});
test("комплект: лист із записами, а не з кабінетом курсу", async () => {
  const r = await pay(BUNDLE, 2999); expect(r.status).toBe(200); expect(r.mails.length).toBe(1); expect(subject(r.mails[0])).toContain("комплекту");
});
test("4 вебінари: автолиста немає, доступ дає менеджер", async () => {
  const r = await pay("4 вебінари за 1 399 грн", 1399); expect(r.status).toBe(200); expect(r.mails.length).toBe(0);
});
test("Meta відмовила остаточно: покупець однаково отримує лист", async () => {
  metaReply = { status: 400, body: '{"error":{"code":190,"is_transient":false}}' };
  const r = await pay(COURSE, 5999); expect(r.status).toBe(200); expect(r.mails.length).toBe(1);
});
test("тимчасовий збій Meta: просимо WayForPay повторити, листа ще немає", async () => {
  for (const m of [{ status: 500, body: "" }, { status: 429, body: "" }, { status: 400, body: '{"error":{"code":2,"is_transient":true}}' }]) {
    sent = []; metaReply = m; const r = await pay(COURSE, 5999); expect(r.status).toBe(502); expect(r.mails.length).toBe(0);
  }
});
test("чужий підпис: нічого не надсилаємо", async () => {
  const r = await pay(COURSE, 5999, { merchantSignature: "0".repeat(32) }); expect(r.status).toBe(403); expect(sent.length).toBe(0);
});
test("відхилена оплата: ні події, ні листа", async () => {
  const r = await pay(COURSE, 5999, { transactionStatus: "Declined" }); expect(r.status).toBe(200); expect(sent.length).toBe(0);
});

/* ---------- повернення з WayForPay ---------- */
const back = async (p, form) => (await thanks.onRequest({ request: new Request(SITE + "/thank-you?p=" + p, { method: "POST", body: new URLSearchParams(form) }), next() {} })).headers.get("Location").replace(SITE, "");
test("успішна оплата веде на подяку з номером замовлення", async () => {
  expect(await back("kurs-online", { transactionStatus: "Approved", orderReference: "T-1" })).toBe("/thank-you?p=kurs-online&o=T-1");
});
test("неуспішна оплата веде на сторінку товару з поясненням", async () => {
  for (const [p, to] of [["kurs-online", "/kurs-online"], ["vebinary-2026", "/vebinary-2026"], ["mk4", "/mk-na-vybir"]])
    expect(await back(p, { transactionStatus: "Declined" })).toBe(to + "?pay=failed");
  expect(await back("shchos", { transactionStatus: "Declined" })).toBe("/");
});

/* ---------- кабінет курсу ---------- */
const open = (path, init = {}) => kab.onRequest({ request: new Request(SITE + path, { redirect: "manual", ...init }), env, next: async () => new Response("файл сайту", { status: 404 }) });
const login = pass => open("/kurs/kabinet/login", { method: "POST", body: new URLSearchParams({ pass }) });
test("без пароля кабінет закритий, з паролем відкритий", async () => {
  expect((await open("/kurs/kabinet/")).status).toBe(401);
  expect((await login("ні")).status).toBe(401);
  const ok = await login("p"); expect(ok.status).toBe(303);
  const Cookie = ok.headers.get("Set-Cookie").split(";")[0];
  const page = await open("/kurs/kabinet/", { headers: { Cookie } });
  expect(page.status).toBe(200); expect(await page.text()).toContain("Вийти з кабінету"); expect(page.headers.get("Cache-Control")).toContain("no-store");
  expect((await open("/kurs/kabinet/login", { headers: { Cookie } })).status).toBe(303);
  expect((await open("/kurs/kabinet")).headers.get("Location")).toBe(SITE + "/kurs/kabinet/");
});
test("сторінки кабінету немає серед файлів сайту: інакше її видно без пароля за адресою з подвійною рискою", () => {
  expect(existsSync(new URL("../../kurs/kabinet/index.html", import.meta.url))).toBe(false);
});
