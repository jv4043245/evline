import {prepareMedia,linkImages,imageQuery} from "./supplier-media.js";
import {ensureHub,replyRoom,markRead} from "./supplier-hub.js";
import { integer, number, text } from "./http.js";
import { insertStatusEvent, loadOrder, nextPublicNumber, sendTelegramMessageDetailed, tableHasColumn } from "./crm.js";
import { createSupplierPaymentRequest, hydrateSupplierPayment } from "./supplier-payments.js";
import { DEFAULT_TRANSLATION_MODEL, supplierTranslationDirections, supplierTranslationLooksMissing, translateSupplierText } from "./supplier-translation.js";

export const SUPPLIER_REQUEST_STATUS_LABELS = {
  draft: "Чернетка",
  sent: "Надіслано",
  viewed: "Переглянуто",
  quoted: "Є пропозиція",
  needs_info: "Потрібно уточнення",
  no_stock: "Немає в наявності",
  accepted: "Варіант обрано",
  purchased: "Викуплено",
  china_tracking: "Доставка по Китаю",
  china_warehouse: "На складі в Китаї",
  problem: "Проблема",
  closed: "Закрито",
  canceled: "Скасовано",
};

const REQUEST_STATUSES = new Set(Object.keys(SUPPLIER_REQUEST_STATUS_LABELS));
const QUOTE_TYPES = new Set(["original", "oem", "aftermarket", "used"]);
const AVAILABILITY = new Set(["in_stock", "order_needed", "no_stock"]);
const QUOTE_STATUSES = new Set(["new", "selected", "rejected", "expired"]);
const SUPPLIER_EVENT_STATUSES = new Set([
  "needs_info",
  "no_stock",
  "purchased",
  "china_tracking",
  "china_warehouse",
  "problem",
]);
const TERMINAL_REQUEST_STATUSES = new Set(["closed", "canceled"]);
const PRE_ACCEPTANCE_STATUSES = new Set(["sent", "viewed", "quoted", "needs_info", "no_stock"]);
const MESSAGE_STATUSES = new Set(["sent", "viewed", "quoted", "accepted", "purchased", "needs_info", "no_stock", "problem", "china_tracking", "china_warehouse"]);
const NO_STOCK_SOURCE_STATUSES = new Set(["sent", "viewed", "quoted", "needs_info", "no_stock", "accepted", "purchased"]);
const DELIVERY_COST_SOURCE_STATUSES = new Set(["sent", "viewed", "quoted", "needs_info", "no_stock", "accepted", "purchased", "china_tracking", "china_warehouse", "problem"]);
const LOGISTICS_SOURCE_STATUSES = new Set(["accepted", "purchased", "china_tracking", "china_warehouse", "problem"]);
const LOGISTICS_STATUSES = new Set(["purchased", "china_tracking", "china_warehouse", "problem"]);
const PAID_LOGISTICS_STATUSES = new Set(["purchased", "china_tracking", "china_warehouse"]);
const SUPPLIER_STATUS_PROGRESS = {
  sent: 1,
  viewed: 1,
  quoted: 2,
  needs_info: 2,
  no_stock: 2,
  accepted: 3,
  purchased: 4,
  china_tracking: 5,
  china_warehouse: 6,
  closed: 7,
};
const MAX_PUBLIC_QUOTES_PER_REQUEST = 5;
const MAX_PUBLIC_EVENTS_PER_REQUEST = 30;
const MAX_SUPPLIER_IMAGE_DATA_URL = 7_000_000;
const MAX_SUPPLIER_ATTACHMENT_DATA_URL = 7_000_000;
const SUPPLIER_ATTACHMENT_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const DIRECTORY_SUPPLIERS = new Map([
  ["zeekr", { id: "supplier_zeekr", name: "Zeekr" }],
  ["byd", { id: "supplier_byd", name: "BYD" }],
  ["buble", { id: "supplier_buble", name: "Buble" }],
  ["toyota", { id: "supplier_toyota", name: "Toyota" }],
]);
const DIRECTORY_SUPPLIER_IDS = new Set(Array.from(DIRECTORY_SUPPLIERS.values()).map((supplier) => supplier.id));

function normalizeStatus(value, fallback = "") {
  const status = text(value);
  if (!status && fallback) return fallback;
  if (REQUEST_STATUSES.has(status)) return status;
  const error = new Error("Unsupported supplier status");
  error.status = 400;
  throw error;
}

function normalizeQuoteType(value) {
  const quoteType = text(value).toLowerCase();
  return QUOTE_TYPES.has(quoteType) ? quoteType : "original";
}

function normalizeAvailability(value) {
  const availability = text(value).toLowerCase();
  return AVAILABILITY.has(availability) ? availability : "in_stock";
}

function normalizeQuoteStatus(value, fallback = "new") {
  const status = text(value).toLowerCase();
  return QUOTE_STATUSES.has(status) ? status : fallback;
}

function normalizeSupplierName(value) {
  return text(value).replace(/\s+/g, " ").slice(0, 80);
}

function normalizeCarYear(value) {
  const digits = text(value).replace(/\D/g, "").slice(0, 4);
  return digits.length === 4 ? digits : "";
}

function normalizeOptionalAmount(value) {
  if (value === null || value === undefined) return null;
  const raw = text(value);
  if (!raw) return null;
  const parsed = number(raw.replace(",", "."));
  return Math.max(0, Math.round(parsed * 100) / 100);
}

function hasDeliveryCostPayload(payload = {}) {
  return Object.prototype.hasOwnProperty.call(payload, "delivery_cost_cny") && text(payload.delivery_cost_cny);
}

async function saveSupplierDeliveryCostPayload(env, supplierRequest, payload = {}, now = new Date().toISOString()) {
  if (!hasDeliveryCostPayload(payload)) return false;
  if (!DELIVERY_COST_SOURCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Delivery cost is not available for this supplier request");
    error.status = 400;
    throw error;
  }
  if (!(await tableHasColumn(env, "supplier_requests", "delivery_cost_cny"))) {
    const error = new Error("D1 migration 0015_supplier_delivery_cost.sql is required");
    error.status = 409;
    throw error;
  }

  await env.DB.prepare(
    `UPDATE supplier_requests
    SET delivery_cost_cny = ?, delivery_cost_updated_at = ?, updated_at = ?
    WHERE id = ?`
  )
    .bind(normalizeOptionalAmount(payload.delivery_cost_cny), now, now, supplierRequest.id)
    .run();
  return true;
}

function supplierDirectoryEntry(value) {
  return DIRECTORY_SUPPLIERS.get(normalizeSupplierName(value).toLowerCase()) || null;
}

async function tableExists(env, table) {
  try {
    await env.DB.prepare(`SELECT 1 FROM ${table} LIMIT 1`).first();
    return true;
  } catch (error) {
    if (/no such table/i.test(error.message || String(error))) return false;
    throw error;
  }
}

async function ensureSupplier(env, supplierName) {
  const directory = supplierDirectoryEntry(supplierName);
  const now = new Date().toISOString();
  if (!(await tableExists(env, "suppliers"))) {
    return {
      id: directory?.id || `supplier_custom_${crypto.randomUUID()}`,
      display_name: directory?.name || supplierName,
      dashboard_access_token: "",
    };
  }

  if (directory) {
    await env.DB.prepare(
      `INSERT INTO suppliers (id, display_name, dashboard_access_token, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at`
    )
      .bind(directory.id, directory.name, randomToken(), now, now)
      .run();
    return env.DB.prepare("SELECT * FROM suppliers WHERE id = ?").bind(directory.id).first();
  }

  const existing = await env.DB.prepare("SELECT * FROM suppliers WHERE display_name = ? COLLATE NOCASE LIMIT 1")
    .bind(supplierName)
    .first();
  if (existing) return existing;

  const id = `supplier_custom_${crypto.randomUUID()}`;
  const supplier = {
    id,
    display_name: supplierName,
    dashboard_access_token: randomToken(),
  };
  await env.DB.prepare(
    `INSERT INTO suppliers (id, display_name, dashboard_access_token, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)`
  )
    .bind(supplier.id, supplier.display_name, supplier.dashboard_access_token, now, now)
    .run();
  return supplier;
}

function publicSupplierDirectoryEntry(supplier, isDefault = false) {
  return {
    id: text(supplier?.id),
    display_name: normalizeSupplierName(supplier?.display_name || supplier?.name),
    is_default: Boolean(isDefault),
    created_at: text(supplier?.created_at),
    updated_at: text(supplier?.updated_at),
  };
}

export async function listSupplierDirectory(env) {
  const suppliers = new Map();
  for (const entry of DIRECTORY_SUPPLIERS.values()) {
    suppliers.set(entry.id, publicSupplierDirectoryEntry(entry, true));
  }

  if (await tableExists(env, "suppliers")) {
    const rows = await safeSelect(
      env,
      "SELECT id, display_name, created_at, updated_at FROM suppliers ORDER BY display_name COLLATE NOCASE ASC"
    );
    for (const row of rows) {
      const supplier = publicSupplierDirectoryEntry(row, DIRECTORY_SUPPLIER_IDS.has(text(row.id)));
      if (supplier.id && supplier.display_name) suppliers.set(supplier.id, supplier);
    }
  }

  return Array.from(suppliers.values()).sort((left, right) => {
    if (left.is_default !== right.is_default) return left.is_default ? -1 : 1;
    return left.display_name.localeCompare(right.display_name, "uk", { sensitivity: "base" });
  });
}

export async function registerSupplier(env, value) {
  const supplierName = normalizeSupplierName(value);
  if (!supplierName) {
    const error = new Error("supplier_name is required");
    error.status = 400;
    throw error;
  }
  const supplier = await ensureSupplier(env, supplierName);
  return publicSupplierDirectoryEntry(supplier, DIRECTORY_SUPPLIER_IDS.has(text(supplier.id)));
}

export async function deleteSupplierDirectoryEntry(env, supplierId) {
  const id = text(supplierId);
  if (!id) {
    const error = new Error("supplier_id is required");
    error.status = 400;
    throw error;
  }
  if (DIRECTORY_SUPPLIER_IDS.has(id)) {
    const error = new Error("Default suppliers cannot be deleted");
    error.status = 400;
    throw error;
  }
  if (!(await tableExists(env, "suppliers"))) {
    const error = new Error("Supplier not found");
    error.status = 404;
    throw error;
  }

  const supplier = await env.DB.prepare("SELECT id, display_name, created_at, updated_at FROM suppliers WHERE id = ?")
    .bind(id)
    .first();
  if (!supplier) {
    const error = new Error("Supplier not found");
    error.status = 404;
    throw error;
  }

  const usage = await env.DB.prepare("SELECT COUNT(*) AS count FROM supplier_requests WHERE supplier_id = ?")
    .bind(id)
    .first()
    .catch((error) => {
      if (/no such table/i.test(error.message || String(error))) return { count: 0 };
      throw error;
    });
  await ensureHub(env);
  const history=await env.DB.prepare("SELECT 1 FROM supplier_room WHERE supplier_id=? UNION ALL SELECT 1 FROM supplier_payments WHERE lower(trim(supplier_name))=lower(trim(?)) LIMIT 1").bind(id,supplier.display_name).first();
  if (history || integer(usage?.count) > 0) {
    const error = new Error("Supplier is used by existing requests");
    error.status = 409;
    throw error;
  }

  await env.DB.prepare("DELETE FROM suppliers WHERE id = ?").bind(id).run();
  return publicSupplierDirectoryEntry(supplier, false);
}

function normalizeQuantity(value, fallback = 1) {
  const parsed = integer(value);
  return parsed > 0 ? parsed : fallback;
}

function publicOrigin(requestUrl) {
  try {
    return new URL(requestUrl).origin;
  } catch {
    return "https://evline.com.ua";
  }
}

function randomToken(bytes = 32) {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => value.toString(16).padStart(2, "0")).join("");
}

function assertUrlLike(value) {
  const url = text(value);
  if (!url) return "";
  if (/^data:image\/(?:png|jpe?g|webp);base64,/i.test(url)) {
    if (url.length > MAX_SUPPLIER_IMAGE_DATA_URL) {
      const error = new Error("image_url is too large");
      error.status = 400;
      throw error;
    }
    return url;
  }
  if (!/^https:\/\//i.test(url)) {
    const error = new Error("image_url must be an HTTPS or uploaded image");
    error.status = 400;
    throw error;
  }
  return url.slice(0, 1000);
}

function safeDecodeURIComponent(value) {
  try {
    return decodeURIComponent(value || "");
  } catch {
    return value || "";
  }
}

function normalizeSupplierAttachmentName(value, mime = "") {
  const raw = text(value)
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    .replace(/[\u0000-\u001F<>:"|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (raw) return raw.slice(0, 120);
  return mime === "application/pdf" ? "document.pdf" : "attachment";
}

export function normalizeSupplierAttachment(payload = {}) {
  const url = text(payload.attachment_data_url || payload.attachment_url);
  if (!url) return null;
  if (url.length > MAX_SUPPLIER_ATTACHMENT_DATA_URL) {
    const error = new Error("Attachment is too large");
    error.status = 400;
    throw error;
  }

  const match = url.match(/^data:(image\/(?:png|jpe?g|webp)|application\/pdf);base64,/i);
  if (!match) {
    const error = new Error("Attachment must be PNG, JPG, WEBP or PDF");
    error.status = 400;
    throw error;
  }

  const mime = match[1].toLowerCase().replace("image/jpg", "image/jpeg");
  if (!SUPPLIER_ATTACHMENT_MIME.has(mime)) {
    const error = new Error("Unsupported attachment type");
    error.status = 400;
    throw error;
  }

  return {
    url,
    mime,
    name: normalizeSupplierAttachmentName(payload.attachment_name, mime),
  };
}

export function assertSupplierTextSafe(...values) {
  const content = values.map(text).filter(Boolean).join("\n");
  if (!content) return;
  const patterns = [
    /(?:^|[^\p{L}])(?:грн|гривн|марж|нацен|прибыл|внутренн[а-яё]*\s+(?:данн|цен|информац|комментар)|себестоим|номер клиента|телефон(?![а-яё])|телеграм)/iu,
    /(?:^|\s)(?:38)?0(?:[ ()-]*\d){9}(?!\d)/,
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
    /(?:^|\s)@\w{4,}/,
    /\b(?:telegram|телеграм|tg|phone|телефон|номер клиента)\b/i,
    /\+[\d\s().-]{8,}\d/,
    /\b(?:uah|грн|гривн|марж|нацен|прибыл|profit|внутренн[а-яё]*\s+(?:данн|цен|информац|комментар)|себестоим)\w*\b/i,
  ];
  const screened = content.replace(/(?:Bosch|Denso|Toyota)[: ]+0\d{9}(?=\s|$)/gi," ").replace(/(?:^|\s)0\d{4}-\d{5}(?=\s|$)/g," ").replace(/(?:артикул|oem|part number|零件号)[: ]+0\d{9}(?=\s|$)/gi,"");
  if (patterns.some((pattern) => pattern.test(screened))) {
    const error = new Error("Текст поставщику содержит контактные или внутренние данные");
    error.status = 400;
    throw error;
  }
}

async function assertSupplierTables(env) {
  try {
    await env.DB.prepare("SELECT id FROM supplier_requests LIMIT 1").first();
  } catch (error) {
    if (/no such table/i.test(error.message || String(error))) {
      const migrationError = new Error("D1 migration 0011_supplier_portal.sql is required");
      migrationError.status = 409;
      throw migrationError;
    }
    throw error;
  }
}

async function safeSelect(env, sql, ...binds) {
  try {
    const rows = await env.DB.prepare(sql).bind(...binds).all();
    return rows.results || [];
  } catch (error) {
    if (/no such table/i.test(error.message || String(error))) return [];
    throw error;
  }
}

async function safeDelete(env, sql, ...binds) {
  try {
    await env.DB.prepare(sql).bind(...binds).run();
  } catch (error) {
    if (!/no such table|no such column/i.test(error.message || String(error))) throw error;
  }
}

async function insertSupplierEvent(env, supplierRequest, payload = {}) {
  const status = normalizeStatus(payload.status, supplierRequest.status);
  const now = payload.created_at || new Date().toISOString();
  const event = {
    id: crypto.randomUUID(),
    supplier_request_id: supplierRequest.id,
    order_id: supplierRequest.order_id,
    supplier_id: supplierRequest.supplier_id,
    status,
    tracking_number: text(payload.tracking_number),
    comment_cn: text(payload.comment_cn),
    comment_translated: text(payload.comment_translated),
    created_at: now,
  };
  const statement = env.DB.prepare(
    `INSERT INTO supplier_tracking_events (
      id, supplier_request_id, order_id, supplier_id, status, tracking_number,
      comment_cn, comment_translated, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      event.id,
      event.supplier_request_id,
      event.order_id,
      event.supplier_id,
      event.status,
      event.tracking_number,
      event.comment_cn,
      event.comment_translated,
      event.created_at
    );
  const writes = [...(payload.before || []), statement];
  if(payload.attachment){
    const file=await prepareMedia(env,payload.attachment.url);
    writes.push(...file.writes, attachmentStatement(env,supplierRequest,event,{...payload.attachment,url:file.url},payload.actor));
  }
  if(writes.length===1)await statement.run();
  else await env.DB.batch(writes);
  return event;
}

function normalizeSupplierChatKey(value) {
  return text(value).toLowerCase().replace(/[^a-z0-9а-яёіїєґ]+/gi, "");
}

function parseSupplierChatMap(env) {
  const raw = text(env.TELEGRAM_SUPPLIER_CHAT_IDS);
  if (!raw) return new Map();
  const map = new Map();
  const add = (key, value) => {
    const normalizedKey = normalizeSupplierChatKey(key);
    const chatId = text(value);
    if (normalizedKey && chatId) map.set(normalizedKey, chatId);
  };

  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      Object.entries(parsed).forEach(([key, value]) => add(key, value));
      return map;
    }
  } catch {
    // Allow a compact env value like "Zeekr=-100...,BYD=-100..." for quick setup.
  }

  raw.split(/[\n,;]+/).forEach((entry) => {
    const separator = entry.includes("=") ? "=" : ":";
    const [key, ...valueParts] = entry.split(separator);
    add(key, valueParts.join(separator));
  });
  return map;
}

function supplierChatKeys(supplierRequest = {}) {
  const supplierId = text(supplierRequest.supplier_id);
  const supplierName = text(supplierRequest.supplier_name);
  return [
    supplierId,
    supplierId.replace(/^supplier[_-]/i, ""),
    supplierName,
  ].map(normalizeSupplierChatKey).filter(Boolean);
}

export function supplierSpecificChatId(env, supplierRequest = {}) {
  const map = parseSupplierChatMap(env);
  for (const key of supplierChatKeys(supplierRequest)) {
    const chatId = map.get(key);
    if (chatId) return chatId;
  }
  return "";
}

function supplierManagerChatIds(env) {
  return new Set(Array.from(parseSupplierChatMap(env).values()).filter(Boolean).map(String));
}

function supplierChatRoute(env, supplierRequest = {}) {
  const supplierChatId = supplierSpecificChatId(env, supplierRequest);
  if (supplierChatId) return { chat_id: supplierChatId, source: "supplier_chat" };
  return { chat_id: "", source: "missing" };
}

function chinaManagerChatId(env, supplierRequest = {}) {
  return supplierChatRoute(env, supplierRequest).chat_id;
}

function maskedChatId(value) {
  const chatId = text(value);
  if (!chatId) return "";
  if (chatId.length <= 6) return "***";
  return `${chatId.slice(0, 4)}...${chatId.slice(-4)}`;
}

export async function supplierTelegramSettingsStatus(env) {
  const supplierMap = parseSupplierChatMap(env);
  const directorySuppliers = await listSupplierDirectory(env);
  const supplierRows = await safeSelect(
    env,
    `SELECT supplier_id, supplier_name, COUNT(*) AS request_count, MAX(updated_at) AS last_request_at
    FROM supplier_requests
    GROUP BY supplier_id, supplier_name
    ORDER BY MAX(updated_at) DESC
    LIMIT 50`
  );
  const suppliers = new Map();
  for (const entry of directorySuppliers) {
    suppliers.set(entry.id, {
      supplier_id: entry.id,
      supplier_name: entry.display_name,
      request_count: 0,
      last_request_at: "",
    });
  }
  for (const row of supplierRows) {
    const key = text(row.supplier_id || row.supplier_name);
    if (!key) continue;
    suppliers.set(key, {
      supplier_id: row.supplier_id,
      supplier_name: row.supplier_name,
      request_count: integer(row.request_count),
      last_request_at: row.last_request_at,
    });
  }

  return {
    supplier_chat_map: {
      configured: supplierMap.size > 0,
      count: supplierMap.size,
      keys: Array.from(supplierMap.keys()).sort(),
      entries: Array.from(supplierMap.entries())
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, chatId]) => ({
          key,
          chat_id: maskedChatId(chatId),
        })),
    },
    reply_bridge: {
      configured: await tableExists(env, "supplier_telegram_messages"),
    },
    translation: {
      ai_binding: Boolean(env?.AI?.run),
      model: text(env.SUPPLIER_TRANSLATION_MODEL || env.TRANSLATION_MODEL) || DEFAULT_TRANSLATION_MODEL,
    },
    suppliers: Array.from(suppliers.values()).map((supplier) => {
      const route = supplierChatRoute(env, supplier);
      return {
        supplier_id: supplier.supplier_id,
        supplier_name: supplier.supplier_name,
        request_count: supplier.request_count,
        last_request_at: supplier.last_request_at,
        chat_configured: Boolean(route.chat_id),
        route_source: route.source,
        chat_id: maskedChatId(route.chat_id),
        match_keys: supplierChatKeys(supplier),
      };
    }),
  };
}

async function saveSupplierTelegramMessage(env, supplierRequest, telegram = {}, options = {}) {
  if (!telegram?.chat_id || !telegram?.message_id) return { saved: false };
  if (!(await tableExists(env, "supplier_telegram_messages"))) return { saved: false, skipped: "migration_required" };
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO supplier_telegram_messages (
      id, created_at, updated_at, supplier_request_id, order_id, supplier_id,
      chat_id, message_id, direction, source, text_ru, text_cn
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(chat_id, message_id) DO UPDATE SET
      updated_at = excluded.updated_at,
      supplier_request_id = excluded.supplier_request_id,
      order_id = excluded.order_id,
      supplier_id = excluded.supplier_id,
      direction = excluded.direction,
      source = excluded.source,
      text_ru = excluded.text_ru,
      text_cn = excluded.text_cn`
  )
    .bind(
      crypto.randomUUID(),
      now,
      now,
      supplierRequest.id,
      supplierRequest.order_id,
      supplierRequest.supplier_id,
      String(telegram.chat_id),
      String(telegram.message_id),
      text(options.direction),
      text(options.source),
      text(options.text_ru),
      text(options.text_cn)
    )
    .run();
  return { saved: true };
}

async function supplierTelegramMessageByReply(env, chatId, messageIds = []) {
  if (!(await tableExists(env, "supplier_telegram_messages"))) return null;
  const ids = messageIds.map(text).filter(Boolean);
  for (const messageId of ids) {
    const row = await env.DB.prepare(
      "SELECT * FROM supplier_telegram_messages WHERE chat_id = ? AND message_id = ? LIMIT 1"
    )
      .bind(String(chatId), String(messageId))
      .first();
    if (row) return row;
  }
  return null;
}

async function syncSupplierTrackingToOrder(env, supplierRequest, payload = {}) {
  const trackingNumber = text(payload.tracking_number).toUpperCase();
  if (!trackingNumber) return { updated: false };

  const order = await loadOrder(env, supplierRequest.order_id).catch(() => null);
  if (!order) return { updated: false };
  const now = new Date().toISOString();
  const remaining = await env.DB.prepare(`SELECT COUNT(*) AS n FROM supplier_requests
    WHERE order_id=? AND status NOT IN ('china_warehouse','closed','canceled','draft','no_stock')`).bind(order.id).first();
  const complete = payload.status==='china_warehouse' && remaining?.n===0;
  const nextOrderStatus = complete ? 'china_warehouse' : 'sourcing_china';
  const result = await env.DB.prepare(`UPDATE orders SET updated_at=?, status=?
    WHERE id=? AND status IN ('new','accepted','proposal_sent','awaiting_payment','paid','sourcing_china')`)
    .bind(now,nextOrderStatus,order.id).run();

  await insertStatusEvent(env, {
    order_id: supplierRequest.order_id,
    previous_status: order.status,
    status: result.meta?.changes ? nextOrderStatus : order.status,
    actor: "supplier",
    comment: `Поставщик добавил китайский трек ${trackingNumber} для ${supplierRequest.public_number || supplierRequest.id}`,
    notify_customer: false,
    notification_status: "not_queued",
  }).catch(() => null);

  return { updated: true, tracking_number: trackingNumber };
}

function attachImages(quotes, images) {
  const quoteImages = new Map();
  for (const image of images) {
    if (!image.quote_id) continue;
    const rows = quoteImages.get(image.quote_id) || [];
    rows.push(image);
    quoteImages.set(image.quote_id, rows);
  }
  return quotes.map((quote) => ({
    ...quote,
    images: quoteImages.get(quote.id) || [],
  }));
}

function supplierAttachmentType(event, actor, attachment) {
  return [
    "attachment",
    event.id,
    actor,
    encodeURIComponent(attachment.name || "attachment"),
    encodeURIComponent(attachment.mime || "application/octet-stream"),
  ].join(":");
}

function parseSupplierAttachment(image = {}) {
  const match = text(image.image_type).match(/^attachment:([^:]+):([^:]+):([^:]*):([^:]*)$/);
  if (!match) return null;
  return {
    id: image.id,
    event_id: match[1],
    actor: safeDecodeURIComponent(match[2]),
    name: safeDecodeURIComponent(match[3]) || "attachment",
    mime: safeDecodeURIComponent(match[4]) || "",
    url: image.image_url,
    created_at: image.created_at,
  };
}

function isSupplierAttachmentImage(image = {}) {
  return text(image.image_type).startsWith("attachment:");
}

function attachEventAttachments(events, images) {
  const attachmentsByEvent = new Map();
  for (const image of images) {
    const attachment = parseSupplierAttachment(image);
    if (!attachment?.event_id) continue;
    const rows = attachmentsByEvent.get(attachment.event_id) || [];
    rows.push(attachment);
    attachmentsByEvent.set(attachment.event_id, rows);
  }

  return events.map((event) => ({
    ...event,
    attachments: attachmentsByEvent.get(event.id) || [],
  }));
}

function attachmentStatement(env,supplierRequest,event,attachment,actor) {
  return env.DB.prepare(
    `INSERT INTO supplier_request_images (
      id, supplier_request_id, quote_id, image_url, image_type, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      crypto.randomUUID(),
      supplierRequest.id,
      null,
      attachment.url,
      supplierAttachmentType(event, actor, attachment),
      event.created_at || new Date().toISOString()
    );
}

async function loadSupplierBundle(env, supplierRequest) {
  if (!supplierRequest) return null;
  await ensureHub(env);
  const follow=await env.DB.prepare(`SELECT f.received_at,f.resolution,f.resolved_by,f.resolved_at,
    (SELECT seen FROM supplier_reads WHERE thread=? AND reader='supplier') AS supplier_seen,
    (SELECT seen FROM supplier_reads WHERE thread=? AND reader='manager') AS manager_seen
    FROM (SELECT 1) LEFT JOIN supplier_followup f ON f.request_id=?`).bind(supplierRequest.id,supplierRequest.id,supplierRequest.id).first();
  supplierRequest={...supplierRequest,...follow};
  supplierRequest = await ensureSupplierRequestTranslations(env, supplierRequest);
  const [quotes, images, trackingEvents] = await Promise.all([
    safeSelect(env, "SELECT q.*,a.unit_cny,a.freight_cny FROM supplier_quotes q LEFT JOIN supplier_quote_amounts a ON a.quote_id=q.id WHERE q.supplier_request_id = ? ORDER BY q.created_at DESC,q.rowid DESC", supplierRequest.id),
    safeSelect(env, imageQuery+" WHERE supplier_request_id = ? ORDER BY created_at ASC", supplierRequest.id),
    safeSelect(env, "SELECT * FROM supplier_tracking_events WHERE supplier_request_id = ? ORDER BY created_at DESC", supplierRequest.id),
  ]);
  linkImages(images,supplierRequest.access_token);
  const translatedTrackingEvents = await ensureSupplierManagerEventTranslations(env, trackingEvents);
  const supplier = (await tableExists(env, "suppliers"))
    ? await env.DB.prepare("SELECT dashboard_access_token FROM suppliers WHERE id = ?").bind(supplierRequest.supplier_id).first()
    : null;
  const payment = await loadSupplierPaymentForRequest(env, supplierRequest);

  return {
    request: supplierRequest,
    request_images: images.filter((image) => !image.quote_id && !isSupplierAttachmentImage(image)),
    quotes: attachImages(quotes, images),
    tracking_events: attachEventAttachments(translatedTrackingEvents, images),
    payment,
    supplier_link: supplierInterfacePath(`/supplier/request/${supplierRequest.access_token}`),
    dashboard_link: supplier?.dashboard_access_token ? supplierInterfacePath(`/supplier/dashboard/${supplier.dashboard_access_token}`) : "",
  };
}

async function ensureSupplierManagerEventTranslations(env, trackingEvents = []) {
  const toSupplier = supplierTranslationDirections().managerToSupplier;
  const translatedEvents = [];
  for (const event of trackingEvents) {
    const translated = { ...event };
    const isManagerMessage = text(event.status) === "sent";
    const commentRu = text(event.comment_translated || event.comment_cn);
    if (isManagerMessage && supplierTranslationLooksMissing(commentRu, event.comment_cn, toSupplier)) {
      const commentCn = await translateSupplierText(env, commentRu, toSupplier);
      translated.comment_cn = commentCn;
      translated.comment_translated = commentRu;
      await env.DB.prepare(
        `UPDATE supplier_tracking_events
        SET comment_cn = ?, comment_translated = ?
        WHERE id = ?`
      )
        .bind(commentCn, commentRu, event.id)
        .run()
        .catch(() => null);
    }
    translatedEvents.push(translated);
  }
  return translatedEvents;
}

async function ensureSupplierRequestTranslations(env, supplierRequest) {
  if (!supplierRequest?.id) return supplierRequest;
  const fields = [];
  const translated = { ...supplierRequest };
  const toSupplier = supplierTranslationDirections().managerToSupplier;

  const hasItemNameCn = await tableHasColumn(env, "supplier_requests", "item_name_cn");
  if (hasItemNameCn) {
    const itemNameRu = text(supplierRequest.item_name_ru || supplierRequest.item_name);
    if (itemNameRu && !text(supplierRequest.item_name_ru)) {
      fields.push(["item_name_ru", itemNameRu]);
      translated.item_name_ru = itemNameRu;
    }
    if (supplierTranslationLooksMissing(itemNameRu, supplierRequest.item_name_cn, toSupplier)) {
      const itemNameCn = await translateSupplierText(env, itemNameRu, toSupplier);
      fields.push(["item_name_cn", itemNameCn]);
      translated.item_name_cn = itemNameCn;
    }
  }

  if (await tableHasColumn(env, "supplier_requests", "request_text_ru")) {
    const requestTextRu = text(supplierRequest.request_text_ru || supplierRequest.request_text);
    if (requestTextRu && !text(supplierRequest.request_text_ru)) {
      fields.push(["request_text_ru", requestTextRu]);
      translated.request_text_ru = requestTextRu;
    }
    if (supplierTranslationLooksMissing(requestTextRu, supplierRequest.request_text_cn, toSupplier)) {
      const requestTextCn = await translateSupplierText(env, requestTextRu, toSupplier);
      fields.push(["request_text_cn", requestTextCn], ["request_text", requestTextCn]);
      translated.request_text_cn = requestTextCn;
      translated.request_text = requestTextCn;
    }
  }

  if (await tableHasColumn(env, "supplier_requests", "manager_comment_ru")) {
    const managerCommentRu = text(supplierRequest.manager_comment_ru || supplierRequest.manager_comment);
    if (managerCommentRu && !text(supplierRequest.manager_comment_ru)) {
      fields.push(["manager_comment_ru", managerCommentRu]);
      translated.manager_comment_ru = managerCommentRu;
    }
    if (supplierTranslationLooksMissing(managerCommentRu, supplierRequest.manager_comment_cn, toSupplier)) {
      const managerCommentCn = await translateSupplierText(env, managerCommentRu, toSupplier);
      fields.push(["manager_comment_cn", managerCommentCn]);
      translated.manager_comment_cn = managerCommentCn;
    }
  }

  if (!fields.length) return supplierRequest;
  fields.push(["updated_at", supplierRequest.updated_at || new Date().toISOString()]);
  await env.DB.prepare(
    `UPDATE supplier_requests
    SET ${fields.map(([name]) => `${name} = ?`).join(", ")}
    WHERE id = ?`
  )
    .bind(...fields.map(([, value]) => value), supplierRequest.id)
    .run();
  return translated;
}

async function loadSupplierPaymentForRequest(env, supplierRequest) {
  if (!supplierRequest || !(await tableExists(env, "supplier_payments"))) return null;
  const hasSupplierRequestId = await tableHasColumn(env, "supplier_payments", "supplier_request_id");
  const hasPaymentId = await tableHasColumn(env, "supplier_requests", "payment_id");
  if (hasPaymentId && supplierRequest.payment_id) {
    const payment = await env.DB.prepare("SELECT * FROM supplier_payments WHERE id = ?")
      .bind(supplierRequest.payment_id)
      .first();
    return hydrateSupplierPayment(env, payment);
  }
  if (hasSupplierRequestId) {
    const payment = await env.DB.prepare(
      `SELECT * FROM supplier_payments
      WHERE supplier_request_id = ?
      ORDER BY created_at DESC
      LIMIT 1`
    )
      .bind(supplierRequest.id)
      .first();
    return hydrateSupplierPayment(env, payment);
  }
  return null;
}

function publicImage(image) {
  return {
    image_url: image.image_url,
    image_type: image.image_type,
    created_at: image.created_at,
  };
}

function supplierInterfacePath(path) {
  const raw = text(path);
  if (!raw) return "";
  if (/[?&]lang=/.test(raw)) return raw;
  return `${raw}${raw.includes("?") ? "&" : "?"}lang=zh`;
}

function publicAttachment(attachment) {
  const mime = text(attachment.mime);
  return {
    name: text(attachment.name) || "attachment",
    mime,
    kind: mime.startsWith("image/") ? "image" : mime === "application/pdf" ? "pdf" : "file",
    url: attachment.url,
    created_at: attachment.created_at,
  };
}

function publicQuote(quote) {
  return {
    id: quote.id,
    supplier_request_id: quote.supplier_request_id,
    quote_type: quote.quote_type,
    availability: quote.availability,
    unit_cny: quote.unit_cny, freight_cny: quote.freight_cny,
    price_cny: quote.price_cny,
    purchase_days: quote.purchase_days,
    china_delivery_days: quote.china_delivery_days,
    quantity: quote.quantity,
    part_number: quote.part_number,
    comment_cn: quote.comment_cn,
    comment_translated: quote.comment_ru || quote.comment_translated,
    status: quote.status,
    created_at: quote.created_at,
    updated_at: quote.updated_at,
    images: (quote.images || []).map(publicImage),
  };
}

function publicPayment(payment) {
  if (!payment) return null;
  const hasReceiptFile = Boolean(payment.receipt_telegram_file_id);
  const receipts = Array.isArray(payment.receipts) ? payment.receipts : [];
  return {
    status: payment.status,
    requested_amount: payment.requested_amount,
    requested_currency: payment.requested_currency,
    paid_amount: payment.paid_amount,
    paid_currency: payment.paid_currency,
    paid_at: payment.paid_at,
    receipt_present: hasReceiptFile,
    receipt_recorded: Boolean(payment.receipt_telegram_file_id || payment.receipt_message_id),
    receipt_count: receipts.length || number(payment.receipt_count),
    receipts: receipts.map((receipt) => ({
      amount: receipt.amount,
      currency: receipt.currency,
      receipt_present: Boolean(receipt.telegram_file_id),
      created_at: receipt.created_at,
    })),
    receipt_url: hasReceiptFile ? "payment-receipt" : "",
    updated_at: payment.updated_at,
  };
}

function publicEvent(event) {
  return {
    status: event.status,
    tracking_number: event.tracking_number,
    comment_cn: event.comment_cn,
    comment_translated: event.comment_translated,
    attachments: (event.attachments || []).map(publicAttachment),
    created_at: event.created_at,
  };
}

export function publicSupplierBundle(bundle) {
  if (!bundle) return null;
  const request = bundle.request || {};
  return {
    request: {
      public_number: request.public_number,
      status: request.status,
      supplier_name: request.supplier_name,
      car: request.car,
      car_year: request.car_year,
      vin: request.vin,
      item_name: request.item_name_cn || request.item_name,
      item_name_ru: request.item_name_ru || request.item_name,
      item_name_cn: request.item_name_cn || request.item_name,
      quantity: request.quantity,
      request_text: request.request_text_cn || request.request_text || request.request_text_ru,
      request_text_ru: request.request_text_ru || request.request_text,
      request_text_cn: request.request_text_cn || request.request_text,
      supplier_note: request.manager_comment_cn || request.manager_comment,
      supplier_note_ru: request.manager_comment_ru || request.manager_comment,
      supplier_note_cn: request.manager_comment_cn || request.manager_comment,
      delivery_cost_cny: request.delivery_cost_cny,
      delivery_cost_updated_at: request.delivery_cost_updated_at,
      created_at: request.created_at,
      updated_at: request.updated_at,
      sent_at: request.sent_at,
      received_at: request.received_at, manager_seen: request.manager_seen,
      closed_at: request.closed_at,
    },
    request_images: (bundle.request_images || []).map(publicImage),
    quotes: (bundle.quotes || []).map(publicQuote),
    tracking_events: (bundle.tracking_events || []).map(publicEvent),
    payment: publicPayment(bundle.payment),
  };
}

export async function listSupplierRequests(env, orderId) {
  const requests = await safeSelect(
    env,
    "SELECT * FROM supplier_requests WHERE order_id = ? ORDER BY created_at DESC",
    orderId
  );
  const bundles = [];
  for (const supplierRequest of requests) {
    bundles.push(await loadSupplierBundle(env, supplierRequest));
  }
  return bundles.filter(Boolean);
}

export async function createSupplierRequest(env, orderId, payload = {}, options = {}) {
  await assertSupplierTables(env);

  const order = await loadOrder(env, orderId);
  if (!order) {
    const error = new Error("Order not found");
    error.status = 404;
    throw error;
  }

  const supplierName = normalizeSupplierName(payload.supplier_name);
  if (!supplierName) {
    const error = new Error("supplier_name is required");
    error.status = 400;
    throw error;
  }

  const now = new Date().toISOString();
  const token = randomToken();
  const imageUrl = assertUrlLike(payload.image_url);
  const requestTextRu = text(payload.request_text_ru ?? payload.request_text);
  if(!text(payload.item_name)&&!requestTextRu)throw Object.assign(new Error("Укажите деталь или описание"),{status:400});
  const itemNameRu = text(payload.item_name);
  assertSupplierTextSafe(requestTextRu, payload.manager_comment, itemNameRu, payload.car || order.car,
    payload.request_text_cn,payload.item_name_cn,payload.manager_comment_cn);
  const supplier = await ensureSupplier(env, supplierName);
  const requestTextCn = text(payload.request_text_cn)
    || await translateSupplierText(env, requestTextRu, supplierTranslationDirections().managerToSupplier);
  const managerCommentRu = text(payload.manager_comment);
  const managerCommentCn = managerCommentRu
    ? text(payload.manager_comment_cn) || await translateSupplierText(env, managerCommentRu, supplierTranslationDirections().managerToSupplier)
    : "";
  const carYear = normalizeCarYear(payload.car_year) || normalizeCarYear(order.car_year);

  const itemNameCn = text(payload.item_name_cn)
    || await translateSupplierText(env, itemNameRu, supplierTranslationDirections().managerToSupplier);
  for(const [original,cn] of [[requestTextRu,requestTextCn],[itemNameRu,itemNameCn],[managerCommentRu,managerCommentCn]]){
    if(supplierTranslationLooksMissing(original,cn)) throw Object.assign(new Error("Проверьте китайский перевод и номера деталей"),{status:422});
  }
  const supplierRequest = {
    id: crypto.randomUUID(),
    public_number: await nextPublicNumber(env, "supplier_request", "SR"),
    order_id: orderId,
    supplier_id: supplier.id,
    supplier_name: supplier.display_name || supplierName,
    access_token: token,
    status: normalizeStatus(payload.status, "sent"),
    car: text(payload.car) || text(order.car),
    car_year: carYear,
    vin: (text(payload.vin) || text(order.vin)).toUpperCase(),
    item_name: itemNameRu,
    item_name_ru: itemNameRu,
    item_name_cn: itemNameCn,
    quantity: normalizeQuantity(payload.quantity, 1),
    request_text: requestTextCn,
    request_text_ru: requestTextRu,
    request_text_cn: requestTextCn,
    manager_comment: managerCommentRu,
    manager_comment_ru: managerCommentRu,
    manager_comment_cn: managerCommentCn,
    created_at: now,
    updated_at: now,
    sent_at: "",
    closed_at: "",
  };

  const requestFields = [
    ["id", supplierRequest.id],
    ["public_number", supplierRequest.public_number],
    ["order_id", supplierRequest.order_id],
    ["supplier_id", supplierRequest.supplier_id],
    ["supplier_name", supplierRequest.supplier_name],
    ["access_token", supplierRequest.access_token],
    ["status", supplierRequest.status],
    ["car", supplierRequest.car],
    ["vin", supplierRequest.vin],
    ["item_name", supplierRequest.item_name],
    ["quantity", supplierRequest.quantity],
    ["request_text", supplierRequest.request_text],
    ["manager_comment", supplierRequest.manager_comment],
    ["created_at", supplierRequest.created_at],
    ["updated_at", supplierRequest.updated_at],
    ["sent_at", supplierRequest.sent_at],
    ["closed_at", supplierRequest.closed_at],
  ];
  if (await tableHasColumn(env, "supplier_requests", "car_year")) {
    requestFields.splice(8, 0, ["car_year", supplierRequest.car_year]);
  }

  await env.DB.prepare(
    `INSERT INTO supplier_requests (
      ${requestFields.map(([name]) => name).join(", ")}
    ) VALUES (${requestFields.map(() => "?").join(", ")})`
  )
    .bind(...requestFields.map(([, value]) => value))
    .run();

  if (await tableHasColumn(env, "supplier_requests", "request_text_ru")) {
    await env.DB.prepare(
      `UPDATE supplier_requests
      SET request_text_ru = ?, request_text_cn = ?
      WHERE id = ?`
    )
      .bind(supplierRequest.request_text_ru, supplierRequest.request_text_cn, supplierRequest.id)
      .run();
  }
  if (await tableHasColumn(env, "supplier_requests", "item_name_cn")) {
    await env.DB.prepare(
      `UPDATE supplier_requests
      SET item_name_ru = ?, item_name_cn = ?
      WHERE id = ?`
    )
      .bind(supplierRequest.item_name_ru, supplierRequest.item_name_cn, supplierRequest.id)
      .run();
  }
  if (await tableHasColumn(env, "supplier_requests", "manager_comment_ru")) {
    await env.DB.prepare(
      `UPDATE supplier_requests
      SET manager_comment_ru = ?, manager_comment_cn = ?
      WHERE id = ?`
    )
      .bind(supplierRequest.manager_comment_ru, supplierRequest.manager_comment_cn, supplierRequest.id)
      .run();
  }

  if(managerCommentRu)await insertSupplierEvent(env,supplierRequest,{
    status:"sent",comment_cn:managerCommentCn,comment_translated:managerCommentRu,created_at:now
  });
  if (imageUrl) {
    const file=await prepareMedia(env,imageUrl);
    await env.DB.batch([...file.writes,env.DB.prepare(
      `INSERT INTO supplier_request_images (
        id, supplier_request_id, quote_id, image_url, image_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(crypto.randomUUID(), supplierRequest.id, null, file.url, "request", now)]);
  }

  await insertStatusEvent(env, {
    order_id: orderId,
    previous_status: order.status,
    status: order.status,
    actor: options.actor || "manager",
    comment: `Створено запит постачальнику ${supplierName}: ${supplierRequest.public_number}`,
    notify_customer: false,
    notification_status: "not_queued",
  });

  const bundle = await loadSupplierBundle(env, supplierRequest);
  const origin = options.origin || "https://evline.com.ua";
  return {
    ...bundle,
    supplier_url: supplierInterfacePath(`${origin}/supplier/request/${token}`),
    dashboard_url: supplier.dashboard_access_token ? supplierInterfacePath(`${origin}/supplier/dashboard/${supplier.dashboard_access_token}`) : "",
  };
}

export async function loadSupplierRequestByToken(env, token, options = {}) {
  await assertSupplierTables(env);
  const accessToken = text(token);
  if (!accessToken) return null;

  let supplierRequest = await env.DB.prepare("SELECT * FROM supplier_requests WHERE access_token = ?")
    .bind(accessToken)
    .first();

  if (!supplierRequest) return null;

  if (options.markViewed && ["sent", "draft"].includes(supplierRequest.status)) {
    const now = new Date().toISOString();
    await env.DB.prepare("UPDATE supplier_requests SET status = ?, updated_at = ? WHERE id = ?")
      .bind("viewed", now, supplierRequest.id)
      .run();
    supplierRequest = { ...supplierRequest, status: "viewed", updated_at: now };
  }

  return loadSupplierBundle(env, supplierRequest);
}

function telegramCaption(value) {
  const caption = text(value);
  if (caption.length <= 1000) return caption;
  return `${caption.slice(0, 997)}...`;
}

function dataUrlToBlob(dataUrl, mime) {
  const match = text(dataUrl).match(/^data:([^;]+);base64,(.+)$/i);
  if (!match) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime || match[1] || "application/octet-stream" });
}

async function telegramSendSupplierAttachment(env, chatId, attachment = {}, caption = "") {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  const mime = text(attachment.mime);
  const isImage = mime.startsWith("image/");
  const method = isImage ? "sendPhoto" : "sendDocument";
  const field = isImage ? "photo" : "document";
  const fileName = normalizeSupplierAttachmentName(attachment.name, mime);
  const form = new FormData();
  form.append("chat_id", String(chatId));
  if (caption) form.append("caption", telegramCaption(caption));

  const attachmentUrl = text(attachment.url);
  if (/^data:/i.test(attachmentUrl)) {
    const blob = dataUrlToBlob(attachmentUrl, mime);
    if (!blob) throw new Error("Attachment data is invalid");
    form.append(field, blob, fileName);
  } else {
    form.append(field, attachmentUrl);
  }

  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  return {
    ...data,
    http_ok: response.ok,
    requested_chat_id: String(chatId),
  };
}

async function sendTelegramSupplierAttachmentDetailed(env, chatId, attachment = {}, caption = "") {
  let data = await telegramSendSupplierAttachment(env, chatId, attachment, caption);
  let effectiveChatId = String(chatId);
  let migratedFromChatId = "";

  if ((!data.http_ok || !data.ok) && data.parameters?.migrate_to_chat_id) {
    migratedFromChatId = String(chatId);
    effectiveChatId = String(data.parameters.migrate_to_chat_id);
    data = await telegramSendSupplierAttachment(env, effectiveChatId, attachment, caption);
  }

  if (!data.http_ok || !data.ok) {
    const error = new Error(data.description || "Telegram attachment send failed");
    if (data.parameters?.migrate_to_chat_id) {
      error.migrate_to_chat_id = String(data.parameters.migrate_to_chat_id);
    }
    throw error;
  }

  return {
    chat_id: effectiveChatId,
    message_id: String(data.result?.message_id || ""),
    migrated_from_chat_id: migratedFromChatId,
  };
}

function supplierTelegramNotice(source, supplierRequest) {
  const supplierName = supplierRequest.supplier_name || "поставщик";
  const notices = {
    supplier_no_stock: {
      headline: `🚫 Поставщик ${supplierName} сообщил: нет поставки`,
      status: "Статус: поставка невозможна",
      action: "Проверьте запрос. Можно ответить reply на это сообщение, чтобы написать поставщику.",
    },
    supplier_needs_info: {
      headline: `❓ Поставщик ${supplierName} просит уточнение`,
      status: "Статус: нужно уточнение от EVLine",
      action: "Ответьте reply на это сообщение, чтобы отправить уточнение китайцу.",
    },
    supplier_problem: {
      headline: `⚠️ Поставщик ${supplierName} сообщил о проблеме`,
      status: "Статус: проблема по запросу",
      action: "Проверьте запрос. Можно ответить reply на это сообщение, чтобы написать поставщику.",
    },
    supplier_china_tracking: {
      headline: `📦 Поставщик ${supplierName} добавил трек`,
      status: "Статус: отправлено, ждём доставку",
      action: "Действий от менеджера сейчас не требуется.",
    },
    supplier_china_warehouse: {
      headline: `📦 Поставщик ${supplierName} добавил трек`,
      status: "Статус: на складе в Китае",
      action: "Действий от менеджера сейчас не требуется.",
    },
  };
  return notices[source] || {
    headline: `🇨🇳 Поставщик ${supplierName} ответил`,
    status: "",
    action: "Ответьте reply на это сообщение, чтобы отправить ответ китайцу.",
  };
}

async function notifyManagerSupplierQuote(env, supplierRequest, quote, requestUrl = "https://evline.com.ua", options = {}) {
  const order = await loadOrder(env, supplierRequest.order_id).catch(() => null);
  const chatId = chinaManagerChatId(env, supplierRequest);
  if (!chatId || !env.TELEGRAM_BOT_TOKEN) return { skipped: true };

  const origin = publicOrigin(requestUrl);
  const source = text(options.source || (quote ? "supplier_quote" : "supplier_message"));
  const notice = supplierTelegramNotice(source, supplierRequest);
  const messageRu = text(options.messageRu || quote?.comment_ru || quote?.comment_translated || "");
  const deliveryCost = Object.prototype.hasOwnProperty.call(options, "deliveryCostCny")
    ? normalizeOptionalAmount(options.deliveryCostCny)
    : normalizeOptionalAmount(supplierRequest.delivery_cost_cny);
  const trackingNumber = text(options.trackingNumber).toUpperCase();
  const attachment = options.attachment || null;
  const attachmentName = text(options.attachmentName || attachment?.name);
  const lines = [
    notice.headline,
    `Запрос: ${supplierRequest.public_number || supplierRequest.id}`,
    order ? `Заказ CRM: ${order.order_number || order.id}` : "",
    supplierRequest.item_name ? `Позиция: ${supplierRequest.item_name}` : "",
    supplierRequest.vin ? `VIN: ${supplierRequest.vin}` : "",
    notice.status,
    trackingNumber ? `Трек: ${trackingNumber}` : "",
    quote && Number(quote.price_cny || 0) > 0 ? `Итого с доставкой: ${quote.price_cny || 0} CNY` : "",
    quote?.purchase_days ? `Срок поставки: ${quote.purchase_days} дн.` : "",
    deliveryCost !== null ? `${quote?"В том числе доставка":"Доставка"}: ${deliveryCost} CNY` : "",
    "",
    messageRu ? `${/[一-鿿]/.test(messageRu)?"Перевод недоступен":"Сообщение"}: ${messageRu}` : "",
    attachmentName ? `Файл: ${attachmentName}` : "",
    "",
    notice.action,
    `CRM: ${origin}/admin/`,
  ];

  const body = lines.filter(Boolean).join("\n");
  const telegram = attachment?.url
    ? await sendTelegramSupplierAttachmentDetailed(env, chatId, attachment, body).catch(() => sendTelegramMessageDetailed(env, chatId, body))
    : await sendTelegramMessageDetailed(env, chatId, body);
  await saveSupplierTelegramMessage(env, supplierRequest, telegram, {
    direction: "supplier_to_manager",
    source,
    text_ru: messageRu,
    text_cn: options.messageCn || quote?.comment_cn || "",
  }).catch(() => null);

  return { skipped: false, telegram };
}

export async function createSupplierQuoteByToken(env, token, payload = {}, options = {}) {
  const bundle = await loadSupplierRequestByToken(env, token, { markViewed: false });
  if (!bundle) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }

  const supplierRequest = bundle.request;
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }
  if (!PRE_ACCEPTANCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request already has an accepted quote");
    error.status = 400;
    throw error;
  }
  if(bundle.payment&&bundle.payment.status!=="canceled")throw Object.assign(new Error("Supplier request already has an accepted quote"),{status:409});
  const existingSelected = await env.DB.prepare(
    "SELECT id FROM supplier_quotes WHERE supplier_request_id = ? AND status = 'selected' LIMIT 1"
  )
    .bind(supplierRequest.id)
    .first();
  if (existingSelected) {
    const error = new Error("Supplier request already has a selected quote");
    error.status = 400;
    throw error;
  }
  const quoteCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM supplier_quotes WHERE supplier_request_id = ?")
    .bind(supplierRequest.id)
    .first();
  if (number(quoteCount?.count) >= MAX_PUBLIC_QUOTES_PER_REQUEST) {
    const error = new Error("Supplier quote limit reached");
    error.status = 429;
    throw error;
  }

  if(!QUOTE_TYPES.has(payload.quote_type)||!["in_stock","order_needed"].includes(payload.availability)){
    throw Object.assign(new Error("请选择配件类型和库存状态"),{status:422});
  }
  const availability = payload.availability;
  const validMoney=v=>/^\d{1,7}(?:\.\d{1,2})?$/.test(text(v));
  if(!validMoney(payload.unit_cny)||!validMoney(payload.delivery_cost_cny)){
    throw Object.assign(new Error("请填写单价和运费，请刷新页面后重试"),{status:422});
  }
  const unit = Math.round(Number(payload.unit_cny)*100);
  const freight = Math.round(Number(payload.delivery_cost_cny)*100);
  const price = (unit*supplierRequest.quantity+freight)/100;
  assertSupplierTextSafe(payload.comment_cn);
  if(!unit) throw Object.assign(new Error("price_cny is required"),{status:400});
  if (availability !== "no_stock" && price <= 0) {
    const error = new Error("price_cny is required");
    error.status = 400;
    throw error;
  }
  const imageUrl = assertUrlLike(payload.image_url);
  const commentCn = text(payload.comment_cn);
  const commentRu = commentCn
    ? await translateSupplierText(env, commentCn, supplierTranslationDirections().supplierToManager)
    : "";

  const now = new Date().toISOString();
  const quote = {
    id: crypto.randomUUID(),
    supplier_request_id: supplierRequest.id,
    order_id: supplierRequest.order_id,
    supplier_id: supplierRequest.supplier_id,
    quote_type: normalizeQuoteType(payload.quote_type),
    availability,
    price_cny: availability === "no_stock" ? 0 : price,
    purchase_days: Math.max(integer(payload.purchase_days), 0),
    china_delivery_days: Math.max(integer(payload.china_delivery_days), 0),
    quantity: supplierRequest.quantity,
    part_number: text(payload.part_number),
    comment_cn: commentCn,
    comment_translated: commentRu,
    comment_ru: commentRu,
    status: "new",
    created_at: now,
    updated_at: now,
  };

  await env.DB.batch([env.DB.prepare(
    `INSERT INTO supplier_quotes (
      id, supplier_request_id, order_id, supplier_id, quote_type, availability,
      price_cny, purchase_days, china_delivery_days, quantity, part_number,
      comment_cn, comment_translated, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      quote.id,
      quote.supplier_request_id,
      quote.order_id,
      quote.supplier_id,
      quote.quote_type,
      quote.availability,
      quote.price_cny,
      quote.purchase_days,
      quote.china_delivery_days,
      quote.quantity,
      quote.part_number,
      quote.comment_cn,
      quote.comment_translated,
      quote.status,
      quote.created_at,
      quote.updated_at
    ),env.DB.prepare("INSERT INTO supplier_quote_amounts VALUES(?,?,?)").bind(quote.id,unit/100,freight/100)]);

  if (await tableHasColumn(env, "supplier_quotes", "comment_ru")) {
    await env.DB.prepare("UPDATE supplier_quotes SET comment_ru = ? WHERE id = ?")
      .bind(quote.comment_ru, quote.id)
      .run();
  }

  if (imageUrl) {
    const file=await prepareMedia(env,imageUrl);
    await env.DB.batch([...file.writes,env.DB.prepare(
      `INSERT INTO supplier_request_images (
        id, supplier_request_id, quote_id, image_url, image_type, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(crypto.randomUUID(), supplierRequest.id, quote.id, file.url, "quote", now)]);
  }

  const nextStatus = availability === "no_stock" ? "no_stock" : "quoted";
  await env.DB.prepare(
    `UPDATE supplier_requests
    SET status = CASE
        WHEN status IN ('sent', 'viewed', 'quoted', 'needs_info', 'no_stock') THEN ?
        ELSE status
      END,
      updated_at = CASE
        WHEN status IN ('sent', 'viewed', 'quoted', 'needs_info', 'no_stock') THEN ?
        ELSE updated_at
      END
    WHERE id = ?`
  )
    .bind(nextStatus, now, supplierRequest.id)
    .run();
  await insertSupplierEvent(env, { ...supplierRequest, status: nextStatus }, {
    status: nextStatus,
    comment_cn: quote.comment_cn,
    comment_translated: quote.comment_ru || quote.comment_translated,
  });

  await saveSupplierDeliveryCostPayload(env, supplierRequest, payload, now);

  await notifyManagerSupplierQuote(env, supplierRequest, quote, options.requestUrl, {
    messageRu: quote.comment_ru || quote.comment_translated,
    messageCn: quote.comment_cn,
    deliveryCostCny: payload.delivery_cost_cny,
    source: "supplier_quote",
  }).catch(() => null);

  return loadSupplierRequestByToken(env, token, { markViewed: false });
}

export async function createSupplierMessageByToken(env, token, payload = {}, options = {}) {
  const bundle = await loadSupplierRequestByToken(env, token, { markViewed: false });
  if (!bundle) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }

  const supplierRequest = bundle.request;
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }
  if (!MESSAGE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }

  const comment = text(payload.comment_cn || payload.comment_translated).slice(0, 2000);
  assertSupplierTextSafe(comment);
  const commentRu = comment
    ? await translateSupplierText(env, comment, supplierTranslationDirections().supplierToManager)
    : "";
  const attachment = normalizeSupplierAttachment(payload);
  const hasAttachment = Boolean(attachment);
  const hasDeliveryUpdate = hasDeliveryCostPayload(payload);
  if (!comment && !hasDeliveryUpdate && !hasAttachment) {
    const error = new Error("Message text or attachment is required");
    error.status = 400;
    throw error;
  }


  if (comment || hasAttachment) {
    const eventCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM supplier_tracking_events WHERE supplier_request_id = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')")
      .bind(supplierRequest.id)
      .first();
    if (number(eventCount?.count) >= MAX_PUBLIC_EVENTS_PER_REQUEST) {
      const error = new Error("Supplier event limit reached");
      error.status = 429;
      throw error;
    }
  }

  const now = new Date().toISOString();
  if (hasDeliveryUpdate) {
    await saveSupplierDeliveryCostPayload(env, supplierRequest, payload, now);
  } else {
    await env.DB.prepare("UPDATE supplier_requests SET updated_at = ? WHERE id = ?")
      .bind(now, supplierRequest.id)
      .run();
  }

  if (comment || hasAttachment) {
    await insertSupplierEvent(env, supplierRequest, {
      attachment,actor:"supplier",status: "quoted",
      comment_cn: comment,
      comment_translated: commentRu,
    });


    await notifyManagerSupplierQuote(env, supplierRequest, null, options.requestUrl, {
      messageRu: commentRu,
      messageCn: comment,
      deliveryCostCny: payload.delivery_cost_cny,
      attachment,
      attachmentName: attachment?.name || "",
      source: "supplier_message",
    }).catch(() => null);
  }

  return loadSupplierRequestByToken(env, token, { markViewed: false });
}

export async function updateSupplierDeliveryCostByToken(env, token, payload = {}) {
  const bundle = await loadSupplierRequestByToken(env, token, { markViewed: false });
  if (!bundle) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }

  const supplierRequest = bundle.request;
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }
  if (!DELIVERY_COST_SOURCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Delivery cost is not available for this supplier request");
    error.status = 400;
    throw error;
  }
  if (!(await tableHasColumn(env, "supplier_requests", "delivery_cost_cny"))) {
    const error = new Error("D1 migration 0015_supplier_delivery_cost.sql is required");
    error.status = 409;
    throw error;
  }

  const deliveryCost = normalizeOptionalAmount(payload.delivery_cost_cny);
  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE supplier_requests
    SET delivery_cost_cny = ?, delivery_cost_updated_at = ?, updated_at = ?
    WHERE id = ?`
  )
    .bind(deliveryCost, now, now, supplierRequest.id)
    .run();

  return loadSupplierRequestByToken(env, token, { markViewed: false });
}

export async function updateSupplierRequestByToken(env, token, payload = {}, options = {}) {
  const bundle = await loadSupplierRequestByToken(env, token, { markViewed: false });
  if (!bundle) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }

  const supplierRequest = bundle.request;
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }

  const nextStatus = normalizeStatus(payload.status);
  if (!SUPPLIER_EVENT_STATUSES.has(nextStatus)) {
    const error = new Error("Unsupported supplier status");
    error.status = 400;
    throw error;
  }
  if (nextStatus === "needs_info" && !PRE_ACCEPTANCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("This supplier action is no longer available after acceptance");
    error.status = 400;
    throw error;
  }
  if (nextStatus === "no_stock" && !NO_STOCK_SOURCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("This supplier action is no longer available after acceptance");
    error.status = 400;
    throw error;
  }
  if (nextStatus === "needs_info" && !text(payload.comment_cn || payload.comment_translated)) {
    const error = new Error("Clarification text is required");
    error.status = 400;
    throw error;
  }
  if (LOGISTICS_STATUSES.has(nextStatus) && !LOGISTICS_SOURCE_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Logistics status is available only after manager accepts a quote");
    error.status = 400;
    throw error;
  }
  if (PAID_LOGISTICS_STATUSES.has(nextStatus) && bundle.payment?.status !== "paid") {
    const error = new Error("Payment receipt is required before supplier tracking");
    error.status = 400;
    throw error;
  }
  if (
    PAID_LOGISTICS_STATUSES.has(nextStatus) &&
    (SUPPLIER_STATUS_PROGRESS[nextStatus] || 0) < (SUPPLIER_STATUS_PROGRESS[supplierRequest.status] || 0)
  ) {
    const error = new Error("Supplier logistics status cannot move backwards");
    error.status = 400;
    throw error;
  }
  if (["china_tracking", "china_warehouse"].includes(nextStatus)) {
    const trackingNumber = text(payload.tracking_number).toUpperCase();
    if (!trackingNumber) {
      const error = new Error("Tracking number is required");
      error.status = 400;
      throw error;
    }
    // The customer shipment is independent of domestic parcels. Protect only this line.
    if (trackingNumber.length>100 || /[\s<>]/.test(trackingNumber)) {
      throw Object.assign(new Error("Invalid tracking number"),{status:400});
    }
    const previous = await env.DB.prepare(`SELECT tracking_number FROM supplier_tracking_events
      WHERE supplier_request_id=? AND status IN ('china_tracking','china_warehouse')
      AND tracking_number<>'' ORDER BY created_at DESC,rowid DESC LIMIT 1`).bind(supplierRequest.id).first();
    const currentTracking = text(previous?.tracking_number).toUpperCase();
    if (currentTracking && currentTracking !== trackingNumber) {
      const error = new Error("CRM already has another tracking number");
      error.status = 409;
      throw error;
    }
  }
  const eventCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM supplier_tracking_events WHERE supplier_request_id = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')")
    .bind(supplierRequest.id)
    .first();
  if (number(eventCount?.count) >= MAX_PUBLIC_EVENTS_PER_REQUEST) {
    const error = new Error("Supplier event limit reached");
    error.status = 429;
    throw error;
  }

  const eventCommentCn = text(payload.comment_cn);
  const eventCommentRu = eventCommentCn
    ? await translateSupplierText(env, eventCommentCn, supplierTranslationDirections().supplierToManager)
    : "";
  const now = new Date().toISOString();
  const changedDelivery=await saveSupplierDeliveryCostPayload(env, supplierRequest, payload, now);
  const update = env.DB.prepare(`UPDATE supplier_requests
    SET status = CASE WHEN status=? AND updated_at=? THEN ? ELSE NULL END,
        updated_at=?, closed_at=CASE WHEN ?='closed' THEN ? ELSE closed_at END WHERE id=?`)
    .bind(supplierRequest.status,changedDelivery?now:supplierRequest.updated_at,nextStatus,now,nextStatus,now,supplierRequest.id);
  try {
  await insertSupplierEvent(env, { ...supplierRequest, status: nextStatus }, {
    before:[update],
    status: nextStatus,
    tracking_number: text(payload.tracking_number),
    comment_cn: eventCommentCn,
    comment_translated: eventCommentRu,
  });
  } catch(error) {
    if(String(error.message).includes("supplier_requests.status"))throw Object.assign(new Error("Please refresh the request"),{status:409});
    throw error;
  }

  if (["china_tracking", "china_warehouse"].includes(nextStatus)) {
    await syncSupplierTrackingToOrder(env, { ...supplierRequest, status: nextStatus }, {
      status: nextStatus,
      tracking_number: payload.tracking_number,
    });
  }

  if (["no_stock", "needs_info", "problem", "china_tracking", "china_warehouse", "purchased"].includes(nextStatus)) {
    await notifyManagerSupplierQuote(env, { ...supplierRequest, status: nextStatus }, null, options.requestUrl, {
      messageRu: eventCommentRu,
      messageCn: eventCommentCn,
      deliveryCostCny: payload.delivery_cost_cny,
      trackingNumber: payload.tracking_number,
      source: `supplier_${nextStatus}`,
    }).catch(() => null);
  }

  return loadSupplierRequestByToken(env, token, { markViewed: false });
}

export async function replySupplierRequestClarification(env, supplierRequestId, payload = {}) {
  await assertSupplierTables(env);
  const supplierRequest = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(text(supplierRequestId))
    .first();
  if (!supplierRequest) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }

  const managerCommentRu = text(payload.manager_comment || payload.comment || payload.comment_ru).slice(0, 2000);
  const pretranslatedCommentCn = text(payload.comment_cn).slice(0, 2000);
  assertSupplierTextSafe(managerCommentRu,pretranslatedCommentCn);
  const commentRu = managerCommentRu || (pretranslatedCommentCn
    ? await translateSupplierText(env, pretranslatedCommentCn, supplierTranslationDirections().supplierToManager)
    : "");
  const attachment = normalizeSupplierAttachment(payload);
  const hasAttachment = Boolean(attachment);
  if (!commentRu && !hasAttachment) {
    const error = new Error("Clarification text or attachment is required");
    error.status = 400;
    throw error;
  }
  if (commentRu) assertSupplierTextSafe(commentRu);
  const commentCn = pretranslatedCommentCn || (managerCommentRu
      ? await translateSupplierText(env, commentRu, supplierTranslationDirections().managerToSupplier)
      : "");
  if(supplierTranslationLooksMissing(commentRu,commentCn))throw Object.assign(new Error("Перевод не готов. Повторите отправку или укажите китайский текст."),{status:503});

  const eventCount = await env.DB.prepare("SELECT COUNT(*) AS count FROM supplier_tracking_events WHERE supplier_request_id = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')")
    .bind(supplierRequest.id)
    .first();
  if (number(eventCount?.count) >= MAX_PUBLIC_EVENTS_PER_REQUEST) {
    const error = new Error("Supplier event limit reached");
    error.status = 429;
    throw error;
  }

  const now = new Date().toISOString();
  const nextStatus = supplierRequest.status === "needs_info" ? "sent" : supplierRequest.status;
  const fields = [
    ["status", nextStatus],
    ["updated_at", now],
  ];
  if (commentRu) {
    fields.unshift(["manager_comment", commentRu]);
  }
  if (await tableHasColumn(env, "supplier_requests", "manager_comment_ru")) {
    if (commentRu) fields.push(["manager_comment_ru", commentRu], ["manager_comment_cn", commentCn]);
  }

  const before=[];
  const initial=text(supplierRequest.manager_comment_ru || supplierRequest.manager_comment);
  if(initial && commentRu)before.push(env.DB.prepare(`INSERT OR IGNORE INTO supplier_tracking_events
    (id,supplier_request_id,order_id,supplier_id,status,tracking_number,comment_cn,comment_translated,created_at)
    SELECT ?,id,order_id,supplier_id,'sent','',?,?,created_at FROM supplier_requests WHERE id=?
    AND NOT EXISTS(SELECT 1 FROM supplier_tracking_events WHERE supplier_request_id=? AND status='sent')`)
    .bind("initial-"+supplierRequest.id,text(supplierRequest.manager_comment_cn),initial,supplierRequest.id,supplierRequest.id));
  before.push(env.DB.prepare(
    `UPDATE supplier_requests
    SET ${fields.map(([name]) => `${name} = ?`).join(", ")}
    WHERE id = ?`
  )
    .bind(...fields.map(([, value]) => value), supplierRequest.id));

  await insertSupplierEvent(env, { ...supplierRequest, status: nextStatus }, {
    before,attachment,actor:"manager",status: "sent",
    comment_cn: commentCn,
    comment_translated: commentRu,
  });


  const updated = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(supplierRequest.id)
    .first();
  return loadSupplierBundle(env, updated || { ...supplierRequest, status: nextStatus, manager_comment: commentRu || supplierRequest.manager_comment, updated_at: now });
}

export async function handleSupplierTelegramUpdate(env, message = {}) {
  const chatId = text(message.chat?.id);
  const incoming = text(message.text || message.caption).slice(0, 2000);
  const messageId = text(message.message_id);
  const replyMessageId = text(message.reply_to_message?.message_id);
  const parentReplyMessageId = text(message.reply_to_message?.reply_to_message?.message_id);
  if (!chatId || !incoming) return { handled: false };
  const inChinaChat = supplierManagerChatIds(env).has(String(chatId));
  if (!replyMessageId && !parentReplyMessageId) {
    return inChinaChat
      ? { handled: true, message: "Чтобы отправить ответ китайцу, нажмите reply на сообщение по нужному запросу." }
      : { handled: false };
  }

  if(await replyRoom(env,chatId,replyMessageId,parentReplyMessageId,messageId,incoming))return {handled:true,message:"Отправлено в общий чат поставщика."};
  const linked = await supplierTelegramMessageByReply(env, chatId, [replyMessageId, parentReplyMessageId]);
  if (!linked) {
    return inChinaChat
      ? { handled: true, message: "Не нашёл запрос для этого reply. Ответьте на сообщение бота с конкретным запросом поставщика." }
      : { handled: false };
  }

  const bundle = await replySupplierRequestClarification(env, linked.supplier_request_id, {
    manager_comment: incoming,
  });
  const request = bundle.request || {};
  const latestSent = (bundle.tracking_events || [])
    .filter((event) => event.status === "sent")
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0] || {};

  await saveSupplierTelegramMessage(env, request, { chat_id: chatId, message_id: messageId }, {
    direction: "manager_to_supplier",
    source: "telegram_reply",
    text_ru: incoming,
    text_cn: latestSent.comment_cn || "",
  }).catch(() => null);

  return {
    handled: true,
    supplier_request: request,
    message: [
      `Отправил китайцу по запросу ${request.public_number || request.id}: ${incoming}`,
      latestSent.comment_cn && latestSent.comment_cn !== incoming ? `Китайская версия: ${latestSent.comment_cn}` : "",
    ].filter(Boolean).join("\n"),
  };
}

export async function deleteSupplierRequest(env, supplierRequestId) {
  await assertSupplierTables(env);
  const id = text(supplierRequestId);
  const paidRow=await env.DB.prepare("SELECT 1 FROM supplier_payments WHERE supplier_request_id=? AND (status IN ('paid','partial') OR paid_amount>0) LIMIT 1").bind(id).first();
  if(paidRow)throw Object.assign(new Error("Нельзя удалить запрос с оплатой"),{status:409});
  const supplierRequest = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(id)
    .first();
  if (!supplierRequest) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }

  await safeDelete(env, "DELETE FROM supplier_telegram_messages WHERE supplier_request_id = ?", id);
  await safeDelete(
    env,
    `DELETE FROM supplier_payment_receipt_breakdowns
    WHERE receipt_id IN (
      SELECT id FROM supplier_payment_receipts
      WHERE supplier_payment_id IN (
        SELECT id FROM supplier_payments
        WHERE supplier_request_id = ?
          OR supplier_quote_id IN (SELECT id FROM supplier_quotes WHERE supplier_request_id = ?)
      )
      OR supplier_request_id = ?
    )`,
    id,
    id,
    id
  );
  await safeDelete(
    env,
    `DELETE FROM supplier_payment_receipts
    WHERE supplier_payment_id IN (
      SELECT id FROM supplier_payments
      WHERE supplier_request_id = ?
        OR supplier_quote_id IN (SELECT id FROM supplier_quotes WHERE supplier_request_id = ?)
    )`,
    id,
    id
  );
  await safeDelete(env, "DELETE FROM supplier_payment_receipts WHERE supplier_request_id = ?", id);
  await safeDelete(env, "DELETE FROM supplier_tracking_events WHERE supplier_request_id = ?", id);
  await safeDelete(env, "DELETE FROM supplier_payments WHERE supplier_request_id = ?", id);
  await safeDelete(
    env,
    "DELETE FROM supplier_payments WHERE supplier_quote_id IN (SELECT id FROM supplier_quotes WHERE supplier_request_id = ?)",
    id
  );
  await safeDelete(env, "DELETE FROM supplier_request_images WHERE supplier_request_id = ?", id);
  await safeDelete(env, "DELETE FROM supplier_quotes WHERE supplier_request_id = ?", id);
  await safeDelete(env, "DELETE FROM supplier_requests WHERE id = ?", id);

  return supplierRequest;
}

export async function selectSupplierQuote(env, quoteId, options = {}) {
  await assertSupplierTables(env);

  const quote = await env.DB.prepare("SELECT * FROM supplier_quotes WHERE id = ?")
    .bind(text(quoteId))
    .first();
  if (!quote) {
    const error = new Error("Supplier quote not found");
    error.status = 404;
    throw error;
  }

  const supplierRequest = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(quote.supplier_request_id)
    .first();
  if (!supplierRequest) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }
  if (supplierRequest.status==="no_stock" || quote.availability === "no_stock" || number(quote.price_cny) <= 0) {
    const error = new Error("Cannot select quote without stock or price");
    error.status = 400;
    throw error;
  }
  if (quote.status === "selected") {
    return {
      request: await loadSupplierBundle(env, supplierRequest),
      quote,
    };
  }
  if (quote.status !== "new") {
    const error = new Error("Only new supplier quotes can be selected");
    error.status = 400;
    throw error;
  }

  const now = new Date().toISOString();
  await ensureHub(env);
  const terms=await env.DB.prepare("SELECT freight_cny FROM supplier_quote_amounts WHERE quote_id=?").bind(quote.id).first();
  await env.DB.prepare(
    `UPDATE supplier_quotes
    SET status = CASE WHEN id = ? THEN 'selected' ELSE 'rejected' END,
      updated_at = ?
    WHERE supplier_request_id = ?`
  )
    .bind(quote.id, now, quote.supplier_request_id)
    .run();

  await env.DB.prepare("UPDATE supplier_requests SET status = ?, updated_at = ?, delivery_cost_cny=COALESCE(?,delivery_cost_cny) WHERE id = ?")
    .bind("accepted", now, terms?.freight_cny??null,supplierRequest.id)
    .run();

  if (await tableHasColumn(env, "supplier_requests", "selected_quote_id")) {
    await env.DB.prepare("UPDATE supplier_requests SET selected_quote_id = ? WHERE id = ?")
      .bind(quote.id, supplierRequest.id)
      .run();
  }

  await insertSupplierEvent(env, { ...supplierRequest, status: "accepted" }, {
    status: "accepted",
    comment_translated: `Менеджер обрав пропозицію ${quote.price_cny || 0} CNY`,
  });

  const order = await loadOrder(env, supplierRequest.order_id).catch(() => null);
  await insertStatusEvent(env, {
    order_id: supplierRequest.order_id,
    previous_status: order?.status || "",
    status: order?.status || "proposal_sent",
    actor: options.actor || "manager",
    comment: `Обрано пропозицію постачальника ${supplierRequest.supplier_name}: ${quote.price_cny || 0} CNY`,
    notify_customer: false,
    notification_status: "not_queued",
  }).catch(() => null);

  return {
    request: await loadSupplierBundle(env, { ...supplierRequest, status: "accepted", updated_at: now }),
    quote: { ...quote, status: "selected", updated_at: now },
  };
}

export async function listChinaPreorders(env, options = {}) {
  await assertSupplierTables(env);
  const status = text(options.status || "active");
  const q = text(options.q);
  const orderId = text(options.order_id || options.orderId);
  const limit = Math.min(Math.max(integer(options.limit) || 120, 1), 300);
  const hasPaymentRequestId = await tableHasColumn(env, "supplier_payments", "supplier_request_id");
  const hasCarYear = await tableHasColumn(env, "supplier_requests", "car_year");
  const clauses = [];
  const binds = [];

  if (options.managerThread && options.managerSupplier) {
    clauses.push("supplier_requests.id = ? AND supplier_requests.supplier_id = ? AND supplier_requests.status != 'draft' AND supplier_requests.public_number NOT LIKE 'SR-QA-%'");
    binds.push(options.managerThread,options.managerSupplier);
  }
  if (status === "active") {
    clauses.push("supplier_requests.status NOT IN ('closed', 'canceled')");
  } else if (status === "purchased" && hasPaymentRequestId) {
    clauses.push(`(
      supplier_requests.status = ?
      OR EXISTS (
        SELECT 1
        FROM supplier_payments
        WHERE supplier_payments.supplier_request_id = supplier_requests.id
          AND supplier_payments.status = 'paid'
      )
    )`);
    binds.push(status);
  } else if (status && status !== "all") {
    clauses.push("supplier_requests.status = ?");
    binds.push(status);
  }
  if (q) {
    clauses.push(`(
      supplier_requests.public_number LIKE ?
      OR supplier_requests.supplier_name LIKE ?
      OR supplier_requests.car LIKE ?
      ${hasCarYear ? "OR supplier_requests.car_year LIKE ?" : ""}
      OR supplier_requests.vin LIKE ?
      OR supplier_requests.item_name LIKE ?
      OR orders.order_number LIKE ?
      OR orders.customer_name LIKE ?
      OR orders.customer_phone LIKE ?
    )`);
    binds.push(...Array(hasCarYear ? 9 : 8).fill(`%${q}%`));
  }
  if (orderId) {
    clauses.push("supplier_requests.order_id = ?");
    binds.push(orderId);
  }

  const source=` FROM supplier_requests LEFT JOIN orders ON orders.id=supplier_requests.order_id
    ${clauses.length?'WHERE '+clauses.join(' AND '):''}`;
  const offset=Math.max(0,integer(options.offset)||0);
  let rows,more=false;
  if(options.grouped){
    const count=Math.min(limit,30);
    const page=await env.DB.prepare(`WITH eligible AS (SELECT supplier_requests.* ${source}),
      batches AS (SELECT supplier_id,order_id,ROW_NUMBER() OVER(ORDER BY MAX(updated_at) DESC,order_id,supplier_id) AS pos
        FROM eligible GROUP BY supplier_id,order_id)
      SELECT e.*,b.pos FROM eligible e JOIN batches b USING(supplier_id,order_id)
      WHERE b.pos>? AND b.pos<=? ORDER BY b.pos,e.created_at,e.public_number`).bind(...binds,offset,offset+count+1).all();
    more=page.results.some(r=>r.pos>offset+count);
    rows=page.results.filter(r=>r.pos<=offset+count);
  }else{
    rows=await safeSelect(env,`SELECT supplier_requests.* ${source}
      ORDER BY supplier_requests.updated_at DESC,supplier_requests.created_at DESC,supplier_requests.id DESC
      LIMIT ? OFFSET ?`,...binds,limit,offset);
  }

  await ensureHub(env);
  const bundles=[];
  // Stay below D1's bound-parameter limit. Never hydrate every order separately.
  for(let start=0;start<rows.length;start+=60){
    const chunk=rows.slice(start,start+60);
    const ids=chunk.map(row=>row.id);
    const marks=ids.map(()=>"?").join(",");
    const query=async sql=>(await env.DB.prepare(sql).bind(...ids).all()).results;
    const [quotes,images,events,payments,receipts,related]=await Promise.all([
      query(`SELECT q.*,a.unit_cny,a.freight_cny FROM supplier_quotes q LEFT JOIN supplier_quote_amounts a ON a.quote_id=q.id WHERE q.supplier_request_id IN (${marks}) ORDER BY q.created_at DESC,q.rowid DESC`),
      query(`${imageQuery} WHERE supplier_request_id IN (${marks}) ORDER BY created_at`),
      query(`SELECT * FROM supplier_tracking_events WHERE supplier_request_id IN (${marks}) ORDER BY created_at DESC`),
      query(`SELECT * FROM supplier_payments WHERE supplier_request_id IN (${marks}) ORDER BY created_at DESC`),
      query(`SELECT c.*,b.supplier_amount,b.commission_amount FROM supplier_payment_receipts c
        LEFT JOIN supplier_payment_receipt_breakdowns b ON b.receipt_id=c.id JOIN supplier_payments p ON c.supplier_payment_id=p.id
        WHERE p.supplier_request_id IN (${marks}) ORDER BY c.created_at DESC`),
      query(`SELECT r.id AS rid,o.id,o.order_number,o.car,o.vin,o.item_name,o.customer_name,o.customer_phone,
          f.received_at,f.resolution,f.resolved_by,f.resolved_at,
          (SELECT seen FROM supplier_reads WHERE thread=r.id AND reader='supplier') AS supplier_seen,
          (SELECT seen FROM supplier_reads WHERE thread=r.id AND reader='manager') AS manager_seen
        FROM supplier_requests r LEFT JOIN orders o ON o.id=r.order_id
        LEFT JOIN supplier_followup f ON f.request_id=r.id WHERE r.id IN (${marks})`)
    ]);
    for(const row of chunk){
      const match=v=>v.supplier_request_id===row.id;
      const pics=images.filter(match);
      linkImages(pics,row.access_token);
      const payment=payments.find(v=>match(v)&&v.id===row.payment_id)||payments.find(match);
      const {received_at,resolution,resolved_by,resolved_at,supplier_seen,manager_seen,...order}=related.find(v=>v.rid===row.id)||{};
      bundles.push({order,request:{...row,received_at,resolution,resolved_by,resolved_at,supplier_seen,manager_seen},
        request_images:pics.filter(v=>!v.quote_id&&!isSupplierAttachmentImage(v)),
        quotes:attachImages(quotes.filter(match),pics),tracking_events:attachEventAttachments(events.filter(match),pics),
        payment:payment?await hydrateSupplierPayment(env,payment,receipts.filter(v=>v.supplier_payment_id===payment.id)):null,
        supplier_link:supplierInterfacePath("/supplier/request/"+row.access_token)});
    }
  }
  if(options.grouped)bundles.more=more;
  return bundles;
}

export async function sendSupplierRequestToPayment(env, supplierRequestId, payload = {}, options = {}) {
  await assertSupplierTables(env);
  const supplierRequest = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(text(supplierRequestId))
    .first();
  if (!supplierRequest) {
    const error = new Error("Supplier request not found");
    error.status = 404;
    throw error;
  }
  if (TERMINAL_REQUEST_STATUSES.has(supplierRequest.status)) {
    const error = new Error("Supplier request is closed");
    error.status = 400;
    throw error;
  }
  if (payload.client_approved !== true) {
    const error = new Error("Client approval is required before payment");
    error.status = 400;
    throw error;
  }
  const existingPayment = await loadSupplierPaymentForRequest(env, supplierRequest);
  if (existingPayment && existingPayment.status !== "canceled") {
    return {
      payment: existingPayment,
      request: await loadSupplierBundle(env, supplierRequest),
    };
  }

  let quoteId = text(payload.quote_id || supplierRequest.selected_quote_id);
  let selected = quoteId
    ? await env.DB.prepare("SELECT * FROM supplier_quotes WHERE id = ? AND supplier_request_id = ?")
      .bind(quoteId, supplierRequest.id)
      .first()
    : null;
  if (!selected) {
    selected = await env.DB.prepare(
      `SELECT * FROM supplier_quotes
      WHERE supplier_request_id = ? AND status = 'selected'
      ORDER BY updated_at DESC
      LIMIT 1`
    )
      .bind(supplierRequest.id)
      .first();
  }
  if (!selected) {
    selected = await env.DB.prepare(
      `SELECT * FROM supplier_quotes
      WHERE supplier_request_id = ? AND status = 'new' AND availability != 'no_stock' AND price_cny > 0
      ORDER BY created_at DESC
      LIMIT 1`
    )
      .bind(supplierRequest.id)
      .first();
  }
  if (!selected) {
    const error = new Error("Supplier quote is required before payment");
    error.status = 400;
    throw error;
  }
  if(supplierRequest.status==="no_stock"||!["new","selected"].includes(selected.status)||selected.availability==="no_stock"||
    (quoteId&&selected.id!==quoteId)|| (supplierRequest.selected_quote_id&&supplierRequest.selected_quote_id!==selected.id)){
    throw Object.assign(new Error("Проверьте актуальность предложения"),{status:409});
  }
  const payment = await createSupplierPaymentRequest(env, supplierRequest.order_id, {
    supplier_name: supplierRequest.supplier_name,
    requested_amount: number(selected.price_cny),
    requested_currency: "CNY",
    supplier_request_id: supplierRequest.id,
    supplier_quote_id: selected.id,
    notes: text(payload.notes) || [
      `Запрос: ${supplierRequest.public_number || supplierRequest.id}`,
      supplierRequest.item_name ? `Позиция: ${supplierRequest.item_name}` : "",
      selected.purchase_days ? `Срок: ${selected.purchase_days} дн.` : "",
      selected.comment_ru || selected.comment_translated || selected.comment_cn ? `Комментарий: ${selected.comment_ru || selected.comment_translated || selected.comment_cn}` : "",
    ].filter(Boolean).join("\n"),
  }, options);

  if (selected.status !== "selected") {
    const result = await selectSupplierQuote(env, selected.id, options);
    selected = result.quote;
  }

  const updated = await env.DB.prepare("SELECT * FROM supplier_requests WHERE id = ?")
    .bind(supplierRequest.id)
    .first();
  return {
    payment,
    request: await loadSupplierBundle(env, updated || supplierRequest),
  };
}

export async function supplierReceipt(env,token,payload) {
  const row=await env.DB.prepare("SELECT id,supplier_id,status FROM supplier_requests WHERE access_token=?").bind(token).first();
  if(!row)throw Object.assign(new Error("Supplier request not found"),{status:404});
  await ensureHub(env);
  if(payload.action==="read"){
    await markRead(env,row.supplier_id,row.id,"supplier",payload.seen);
    return {ok:true};
  }
  const now=new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO supplier_followup(request_id,received_at) VALUES(?,?) ON CONFLICT(request_id) DO UPDATE SET received_at=COALESCE(received_at,excluded.received_at)").bind(row.id,now),
    env.DB.prepare("UPDATE supplier_requests SET status='viewed',updated_at=? WHERE id=? AND status='sent'").bind(now,row.id)
  ]);
  return {ok:true};
}


// Dashboard quotes only create first offers. Revisions stay in the individual dialogue.
export async function quoteOrder(env,supplier,payload,token) {
  const fail=(status=422)=>{throw Object.assign(new Error(status===409?'Order changed':'Invalid quote rows'),{status})};
  const items=payload.items;
  if(!Array.isArray(items)||!items.length||items.length>500||new Set(items.map(i=>i?.number)).size!==items.length)fail();
  const money=value=>{
    if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(String(value)))fail();
    return Math.round(Number(value)*100);
  };
  const freight=money(payload.freight);
  const lines=items.map((item,index)=>{
    if(!item||typeof item.number!=='string'||!QUOTE_TYPES.has(item.type)||
      !['in_stock','order_needed'].includes(item.stock)||!Number.isSafeInteger(item.quantity)||item.quantity<1)fail();
    const unit=money(item.unit);
    if(!unit||!Number.isSafeInteger(unit*item.quantity+freight))fail();
    return {number:item.number,quantity:item.quantity,type:item.type,stock:item.stock,unit,
      freight:index===0?freight:0,id:crypto.randomUUID(),event:crypto.randomUUID()};
  });
  const db=env.DB,now=new Date().toISOString(),input=JSON.stringify(lines);
  const join=` FROM json_each(?) j JOIN supplier_requests r ON r.public_number=json_extract(j.value,'$.number')
    WHERE r.supplier_id=? AND r.status IN ('sent','viewed','needs_info') AND r.public_number NOT LIKE 'SR-QA-%'
    AND r.quantity=json_extract(j.value,'$.quantity') AND COALESCE(r.selected_quote_id,'')=''
    AND NOT EXISTS(SELECT 1 FROM supplier_quotes q WHERE q.supplier_request_id=r.id)
    AND NOT EXISTS(SELECT 1 FROM supplier_payments p WHERE p.supplier_request_id=r.id AND p.status!='canceled')
    AND EXISTS(SELECT 1 FROM suppliers WHERE id=r.supplier_id AND dashboard_access_token=?)`;
  const rows=(await db.prepare('SELECT r.id,r.order_id,r.supplier_id,r.supplier_name,r.public_number'+join).bind(input,supplier.id,token).all()).results;
  if(rows.length!==lines.length||new Set(rows.map(r=>r.order_id)).size!==1)fail(409);
  // Repeat the complete eligibility check inside the transaction. The NOT NULL
  // constraint rejects every line together if any price was posted concurrently.
  const guard=`WITH validated AS (SELECT count(*)=? AND count(DISTINCT r.order_id)=1 AS ok ${join})
    INSERT INTO supplier_quotes(id,supplier_request_id,order_id,supplier_id,quote_type,availability,price_cny,quantity,status,created_at,updated_at)
    SELECT j.value->>'$.id',r.id,r.order_id,r.supplier_id,j.value->>'$.type',j.value->>'$.stock',
      ((j.value->>'$.unit')*r.quantity+(j.value->>'$.freight'))/100.0,r.quantity,
      CASE WHEN (SELECT ok FROM validated) THEN 'new' ELSE NULL END,?,?
    FROM json_each(?) j JOIN supplier_requests r ON r.public_number=j.value->>'$.number' AND r.supplier_id=?`;
  let writes;
  try{
    writes=await db.batch([
      db.prepare(guard).bind(lines.length,input,supplier.id,token,now,now,input,supplier.id),
      db.prepare(`INSERT INTO supplier_quote_amounts(quote_id,unit_cny,freight_cny)
        SELECT value->>'$.id',(value->>'$.unit')/100.0,(value->>'$.freight')/100.0 FROM json_each(?)`).bind(input),
      db.prepare(`UPDATE supplier_requests SET status='quoted',updated_at=?,delivery_cost_updated_at=?,
        delivery_cost_cny=(SELECT freight_cny FROM supplier_quote_amounts a JOIN supplier_quotes q ON q.id=a.quote_id WHERE q.supplier_request_id=supplier_requests.id)
        WHERE id IN (SELECT q.supplier_request_id FROM json_each(?) j JOIN supplier_quotes q ON q.id=j.value->>'$.id')`).bind(now,now,input),
      db.prepare(`INSERT INTO supplier_tracking_events(id,supplier_request_id,order_id,supplier_id,status,tracking_number,comment_cn,comment_translated,created_at)
        SELECT j.value->>'$.event',q.supplier_request_id,q.order_id,q.supplier_id,'quoted','','','',?
        FROM json_each(?) j JOIN supplier_quotes q ON q.id=j.value->>'$.id'`).bind(now,input)
    ]);
  }catch(error){
    if(/constraint|unique/i.test(error.message))fail(409);
    throw error;
  }
  if(writes[0].meta.changes!==lines.length)fail(409);
  const total=lines.reduce((n,l)=>n+l.unit*l.quantity,freight)/100;
  const chatId=chinaManagerChatId(env,rows[0]);
  if(chatId&&env.TELEGRAM_BOT_TOKEN){
    const order=await loadOrder(env,rows[0].order_id).catch(()=>null);
    await sendTelegramMessageDetailed(env,chatId,`${supplier.display_name} · ${order?.order_number||lines[0].number}\nПолучены цены по заказу · ${lines.length} поз.\nС доставкой ${total.toFixed(2)} CNY\nhttps://evline.com.ua/admin/?tab=china`).catch(()=>null);
  }
  return {ok:true,count:lines.length,total};
}
