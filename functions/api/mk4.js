// Акція «4 онлайн майстер-класи на вибір» — 1 399 грн.
// Сторінка /mk-na-vybir шле сюди чотири обрані номери; у відповідь — підписані поля форми
// оплати WayForPay. Обране записане в назві товару та в номері замовлення,
// тож менеджер бачить його в сповіщенні WayForPay і в кабінеті мерчанта.
import { hmacMd5Hex } from "./wfp.js";

const MERCHANT = "radlinsky_com_ua";
const DOMAIN = "radlinsky.com.ua";
const SITE = "https://radlinsky.com.ua";
const AMOUNT = 1399;
const NEED = 4;
const END = Date.parse("2026-12-31T21:59:59Z");   // 31.12 включно за Києвом
export const MK = [
  "Пономаренко: Спеціальні ефекти",
  "Пономаренко: Лінія посмішки",
  "Синицина: Бічні зуби",
  "Радлінський: Коронка переднього зуба на корені",
  "Радлінський: Верхній перший моляр на корені",
  "Радлінський: Верхні передні зуби",
  "Радлінський: Нижні передні зуби",
];

export function pick(ids) {
  if (!Array.isArray(ids)) return null;
  const u = [...new Set(ids.map(Number))].filter(n => Number.isInteger(n) && n >= 1 && n <= MK.length).sort((a, b) => a - b);
  return u.length === NEED && ids.length === NEED ? u : null;
}

export function order(ids, secret, now = Date.now()) {
  const orderDate = Math.floor(now / 1000);
  const rnd = Math.random().toString(36).slice(2, 7);
  const orderReference = `MK4-${ids.join("")}-${orderDate}${rnd}`;
  const productName = "4 майстер-класи на вибір: " + ids.map(n => `№${n} ${MK[n - 1]}`).join("; ");
  const sign = [MERCHANT, DOMAIN, orderReference, orderDate, AMOUNT, "UAH", productName, 1, AMOUNT].join(";");
  return {
    action: "https://secure.wayforpay.com/pay",
    fields: {
      merchantAccount: MERCHANT, merchantAuthType: "SimpleSignature", merchantDomainName: DOMAIN,
      merchantSignature: hmacMd5Hex(secret, sign),
      orderReference, orderDate: String(orderDate), amount: String(AMOUNT), currency: "UAH",
      "productName[]": productName, "productPrice[]": String(AMOUNT), "productCount[]": "1",
      returnUrl: `${SITE}/thank-you?p=mk4&v=${AMOUNT}`, serviceUrl: `${SITE}/api/wfp`, language: "UA",
    },
  };
}

const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function onRequestPost({ request, env }) {
  if (!env.WFP_SECRET_KEY) return json({ error: "not configured" }, 503);
  if (Date.now() > END) return json({ error: "ended" }, 410);
  let body = null;
  try { body = await request.json(); } catch (_) {}
  const ids = pick(body && body.ids);
  if (!ids) return json({ error: "choose 4" }, 400);
  return json(order(ids, env.WFP_SECRET_KEY));
}

export async function onRequestGet({ env }) {
  return json({ ok: true, service: "mk4 order", configured: !!env.WFP_SECRET_KEY, open: Date.now() <= END });
}
