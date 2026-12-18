// Акція «4 онлайн майстер-класи на вибір» — 1 399 грн.
// Кнопка на /mk-na-vybir звертається сюди; у відповідь — підписані поля форми оплати WayForPay.
// Які саме чотири записи — покупець називає менеджеру після оплати.
import { hmacMd5Hex } from "./wfp.js";

const MERCHANT = "radlinsky_com_ua";
const DOMAIN = "radlinsky.com.ua";
const SITE = "https://radlinsky.com.ua";
const AMOUNT = 1399;
const END = Date.parse("2026-12-31T21:59:59Z");   // 31.12 включно за Києвом
const PRODUCT = "4 записи майстер-класів на вибір";

export function order(secret, now = Date.now()) {
  const orderDate = Math.floor(now / 1000);
  const rnd = Math.random().toString(36).slice(2, 7);
  const orderReference = `MK4-${orderDate}${rnd}`;
  const sign = [MERCHANT, DOMAIN, orderReference, orderDate, AMOUNT, "UAH", PRODUCT, 1, AMOUNT].join(";");
  return {
    action: "https://secure.wayforpay.com/pay",
    fields: {
      merchantAccount: MERCHANT, merchantAuthType: "SimpleSignature", merchantDomainName: DOMAIN,
      merchantSignature: hmacMd5Hex(secret, sign),
      orderReference, orderDate: String(orderDate), amount: String(AMOUNT), currency: "UAH",
      "productName[]": PRODUCT, "productPrice[]": String(AMOUNT), "productCount[]": "1",
      returnUrl: `${SITE}/thank-you?p=mk4&v=${AMOUNT}`, serviceUrl: `${SITE}/api/wfp`, language: "UA",
    },
  };
}

const json = (o, status = 200) => Response.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function onRequestPost({ request, env }) {
  if (!env.WFP_SECRET_KEY) return json({ error: "not configured" }, 503);
  if (Date.now() > END) return json({ error: "ended" }, 410);
  return json(order(env.WFP_SECRET_KEY));
}

export async function onRequestGet({ env }) {
  return json({ ok: true, service: "mk4 order", configured: !!env.WFP_SECRET_KEY, open: Date.now() <= END });
}
