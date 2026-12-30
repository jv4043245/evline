import {installReplies,replyButton,combinedReply} from './client-reply.js?v=3';
installReplies((path,body)=>api(path,{method:'POST',body:JSON.stringify(body)}));
import {conversion,showCash,loadCash,pair,chatPrices,rateKey} from './cash.js?v=3';
import { createShippingClassifier } from '../assets/js/shipping-classifier-client.js?v=20260930';
import { filterMarketOffers, summarizeMarketItem, hasMarketIdentity, canSearchMarketItem } from "../assets/js/market-comparison.js?v=20260914-vin";
import { adminApiError } from "../assets/js/admin-api-errors.js";
import { recommendShipping, renderShippingRecommendation, classifyShipping, shippingCategories } from "../assets/js/shipping-recommendation.js?v=20260930";
import { finishMarketWork, marketProgressText } from "../assets/js/market-progress.js?v=20260914-vin";
import { icon as documentIcon } from "./documents/icons.js";
import { mountSupplierDocuments } from './supplier-documents.js?v=20261229-chat';
import { readOrderFilters, orderQuery, selectOrderFilter, syncPaymentSource, resetOrderFilters, createOrderLoader } from "./order-filters.js?v=20261005-payment-source";
import { createAccountingView, createAccountingPeriodState } from "./accounting.js?v=20261010-calendar";
import { createAccountingProfitView } from "./accounting-profit.js?v=20261010-period";
import { createAccountingIgorView } from "./accounting-igor.js?v=20261010-igor";
import { createAccountingProviderView } from "./accounting-provider.js?v=20261009-reports";
import { createAccountingBankExpensesView } from "./accounting-bank-expenses.js?v=20261015-receipts";
import { createAccountingBankSourcesView } from "./accounting-bank-sources.js?v=20261015-sources";
import { createBankIncomingView, mountBankOrderSummary } from './bank-incoming.js?v=20261027-invoices';
import { createOrderPaymentPicker, orderPaymentButton } from './order-payment-picker.js?v=20261225-crm';
import { createBankNotifications } from './bank-notifications.js?v=20261021-badge-states';
import { repeatOrderDraft } from './repeat-order.js';

const returnUrl = new URL(location.href);
const returnTab = returnUrl.searchParams.get('tab');
const state = {
  range: "30d",
  activeTab: ['orders','delivery','china','analytics','bank-incoming','contacts','accounting'].includes(returnTab) ? returnTab : localStorage.getItem("evline_admin_tab") || "orders",
  orders: [],
  selectedOrder: null,
  orderEditorTab: "main",
  selectedEvents: [],
  selectedNotifications: [],
  selectedTrackingEvents: [],
  selectedSupplierPayments: [],
  selectedSupplierRequests: [],
  marketResearchByOrder: {},
  marketResearchLoading: new Set(),
  marketResearchDrafts: {},
  marketFeedbackUndo: {},
  marketResearchFilters: {
    availability: "all",
    partType: "all",
  },
  marketLookup: {
    history: [],
    result: null,
    loading: false,
    error: "",
    draft: {
      car: "",
      vin: "",
      query: "",
      partNumber: "",
    },
  },
  shippingPricelist: null,
  shippingAirGuide: null,
  shippingEvidence: null,
  shippingPricelistPromise: null,
  shippingEstimateSettings: {},
  chinaPreorders: [],
  chinaOrderContext: null,
  selectedChinaPreorderId: null,
  auditEvents: [],
  auditLoaded: false,
  shipping: {
    carriers: [],
    rates: [],
    migrationRequired: false,
  },
  googleAds: {
    conversions: [],
    summary: {},
    byEventType: [],
    settings: {},
    migrationRequired: false,
    apiReady: false,
    apiMissing: [],
    apiVersion: "",
  },
  googleAdsKeywords: {
    keywords: [],
    summary: {},
    migrationRequired: false,
    error: "",
  },
  contacts: {
    totals: {},
    channels: [],
    pages: [],
    events: [],
    migrationRequired: false,
  },
};

const CHINA_SEEN_SUPPLIER_ACTIVITY_KEY = "evline_china_seen_supplier_activity_v1";
let chinaAutoRefreshTimer = null;
let chinaPreordersLoading = false;

const statusLabels = {
  new: "Нова заявка",
  accepted: "Прийнято в роботу",
  proposal_sent: "Пропозицію відправлено",
  awaiting_payment: "Очікує оплати",
  paid: "Оплачено",
  sourcing_china: "Шукаємо / замовляємо в Китаї",
  china_warehouse: "На складі в Китаї",
  left_china: "Виїхало з Китаю",
  in_ukraine: "В Україні",
  ready_for_pickup: "Готово до видачі",
  completed: "Завершено",
  canceled: "Скасовано",
};

const compactStatusLabels = {
  new: "Нова",
  accepted: "В роботі",
  proposal_sent: "КП",
  awaiting_payment: "Очікує",
  paid: "Оплачено",
  sourcing_china: "Пошук CN",
  china_warehouse: "Склад CN",
  left_china: "Виїхало CN",
  in_ukraine: "В Україні",
  ready_for_pickup: "Готово",
  completed: "Завершено",
  canceled: "Скасовано",
};

const typeLabels = {
  parts: "Запчастини",
  byd: "BYD",
  other: "Інше",
};

const contactChannelLabels = {
  telegram: "Telegram",
  phone: "Телефон",
  email: "Email",
  whatsapp: "WhatsApp",
  viber: "Viber",
};

const contactIntentLabels = {
  parts: "Запчастини",
  byd: "Програмування",
  to: "Комплекти ТО",
  sto: "Для СТО",
  general: "Загальне",
};

const paymentLabels = {
  unknown: "оплата не вказана",
  unpaid: "не оплачено",
  partial: "часткова оплата",
  paid: "оплачено",
  refunded: "повернення",
};

const supplierPaymentStatusLabels = {
  requested: "Очікує оплати",
  partial: "Частично оплачено",
  needs_review: "Перевірити",
  paid: "Оплачено",
  canceled: "Скасовано",
};

const supplierRequestStatusLabels = {
  draft: "Чернетка",
  sent: "Надіслано",
  viewed: "Переглянуто",
  quoted: "Є пропозиція",
  needs_info: "Потрібно уточнення",
  no_stock: "Нет поставки",
  accepted: "Варіант обрано",
  purchased: "Викуплено",
  china_tracking: "Отправлено по Китаю",
  china_warehouse: "На складі в Китаї",
  problem: "Проблема",
  closed: "Закрито",
  canceled: "Скасовано",
};

const supplierQuoteTypeLabels = {
  original: "Original",
  oem: "OEM",
  aftermarket: "Аналог",
  used: "б/у",
};

const supplierAvailabilityLabels = {
  in_stock: "є в наявності",
  order_needed: "під замовлення",
  no_stock: "немає",
};

const auditActionLabels = {
  "document.save": "Збережено документи клієнта",
  "document.send": "Документи надіслано клієнту",
  "document.seller_update": "Оновлено реквізити продавця",
  "invoice.numbering.advanced": "Змінено нумерацію рахунків",
  "telegram.intake.apply": "Заявку оновлено з Telegram",
  "telegram.intake.undo": "Скасовано зміну з Telegram",
  "telegram.approve_connection": "Підключено Telegram-помічника",
  "telegram.pause_connection": "Призупинено Telegram-помічника",
  "admin.sign_in": "Вхід до адмінки",
  "order.create": "Создан заказ",
  "order.create_from_lead": "Создан заказ из заявки",
  "order.update": "Изменён заказ",
  "order.status_update": "Изменён статус заказа",
  "order.delete": "Удалён заказ",
  "order.notify_manager": "Заявка отправлена менеджеру",
  "supplier_request.create": "Создан запрос в Китай",
  "supplier_request.message": "Сообщение поставщику",
  "supplier_request.delete": "Удалён запрос в Китай",
  "supplier_request.send_payment": "Запрос отправлен на оплату",
  "supplier_quote.select": "Обрано пропозицію постачальника",
  "supplier_payment.create": "Создана оплата поставщику",
  "supplier_payment.update": "Обновлена оплата поставщику",
  "tracking.sync": "Обновлён трекинг",
  "shipping_carrier.create": "Добавлен перевозчик",
  "shipping_carrier.update": "Изменён перевозчик",
  "ad_cost.create": "Додано витрати на рекламу",
  "supplier.quote": "Постачальник дал предложение",
  "supplier.message": "Постачальник написал сообщение",
  "supplier.delivery_cost": "Постачальник обновил доставку",
  "supplier.status_update": "Постачальник изменил статус",
  "supplier.tracking_update": "Постачальник добавил трек",
  "supplier.create": "Добавлен поставщик",
  "supplier.delete": "Удалён поставщик",
};

const defaultSupplierDirectory = ["Zeekr", "BYD", "Buble", "Toyota"];
let supplierDirectory = [...defaultSupplierDirectory];

const defaultShippingCarriers = [
  {
    id: "mist-china",
    name: "Meest",
    code: "meest",
    active: 1,
    tracking_url_template: "https://cab.meest.cn/",
    notes: "Основний перевізник для доставок з Китаю.",
  },
  {
    id: "brock-bridge",
    name: "Brock Bridge",
    code: "brock-bridge",
    active: 1,
    tracking_url_template: "",
    notes: "Додатковий перевізник. Тариф і строки менеджер уточнює під вантаж.",
  },
  {
    id: "ukr-china",
    name: "Ukr China",
    code: "ukr-china",
    active: 1,
    tracking_url_template: "https://ukr-china.com",
    notes: "Додатковий перевізник для доставок з Китаю.",
  },
  {
    id: "meest-commerce",
    name: "Meest Commerce",
    code: "meest-commerce",
    active: 1,
    tracking_url_template: "",
    notes: "Додатковий канал Meest для комерційних відправлень.",
  },
];

const defaultShippingRates = [
  {
    id: "mist-china-air",
    carrier_id: "mist-china",
    mode: "air",
    currency: "USD",
    rate: 11.3,
    unit: "kg",
    min_charge: 0,
    min_weight_kg: 30,
    min_volume_m3: 0,
    exchange_rate_uah: 42,
    estimated_days_min: 12,
    estimated_days_max: 15,
    active: 1,
  },
  {
    id: "mist-china-sea",
    carrier_id: "mist-china",
    mode: "sea",
    currency: "USD",
    rate: 2.5,
    unit: "kg",
    min_charge: 0,
    min_weight_kg: 0,
    min_volume_m3: 0,
    exchange_rate_uah: 42,
    estimated_days_min: 60,
    estimated_days_max: 65,
    active: 1,
  },
  {
    id: "ukr-china-air",
    carrier_id: "ukr-china",
    mode: "air",
    currency: "UAH",
    rate: 0,
    unit: "kg",
    min_charge: 0,
    min_weight_kg: 0,
    min_volume_m3: 0,
    exchange_rate_uah: 0,
    estimated_days_min: 14,
    estimated_days_max: 14,
    active: 1,
  },
  {
    id: "ukr-china-sea",
    carrier_id: "ukr-china",
    mode: "sea",
    currency: "UAH",
    rate: 0,
    unit: "kg",
    min_charge: 0,
    min_weight_kg: 0,
    min_volume_m3: 0,
    exchange_rate_uah: 0,
    estimated_days_min: 55,
    estimated_days_max: 60,
    active: 1,
  },
  ...["brock-bridge", "meest-commerce"].flatMap((carrierId) => ["air", "sea"].map((mode) => ({
    id: `${carrierId}-${mode}`,
    carrier_id: carrierId,
    mode,
    currency: "UAH",
    rate: 0,
    unit: "kg",
    min_charge: 0,
    min_weight_kg: 0,
    min_volume_m3: 0,
    exchange_rate_uah: 0,
    estimated_days_min: 0,
    estimated_days_max: 0,
    active: 1,
  }))),
];

const shippingModeLabels = {
  air: "Авіа",
  sea: "Море",
};

const rateUnitLabels = {
  kg: "кг",
  m3: "м3",
  item: "замовлення",
};

const googleAdsEventLabels = {
  lead: "Лід",
  paid: "Оплата",
  completed: "Завершення",
};

const googleAdsStatusLabels = {
  queued: "готово",
  skipped: "пропущено",
  uploaded: "відправлено",
  failed: "помилка",
};

const googleAdsValueModeLabels = {
  gross_profit: "маржа",
  revenue: "виручка",
};

const keywordLevelLabels = {
  keyword: "Ключ",
  search_term: "Запит",
  utm_term: "UTM term",
};

const adminTabs = new Set(["orders", "contacts", "china", "analytics", "delivery", "accounting", "bank-incoming"]);
const bankNotifications=createBankNotifications(document.querySelector('[data-bank-new-badge]'),api);
const orderPaymentPicker=createOrderPaymentPicker(document.querySelector('[data-orders]'),api,{
  beforeLink:()=>orderSaving || orderIsDirty()?'Спочатку збережіть або закрийте зміни відкритого замовлення.':'',
  onLinked:updated=>{
    bankNotifications.refresh();
    const order=state.orders.find(o=>o.id===updated?.id);if(!order)return;
    order.payment_status=updated.payment_status;
    order.has_bank_payment=updated.has_bank_payment;
    if(state.selectedOrder?.id===updated.id){
      state.selectedOrder.payment_status=updated.payment_status;
      const form=document.querySelector('[data-order-editor]');
      if(form?.elements.payment_status)form.elements.payment_status.value=updated.payment_status;
      if(orderFormBaseline)orderFormBaseline=JSON.stringify(JSON.parse(orderFormBaseline).map(([name,value])=>[name,name==='payment_status'?updated.payment_status:value]));
      updateOrderSaveState();
    }
    const row=document.querySelector(`[data-order-id="${CSS.escape(order.id)}"]`);
    const amount=row?.querySelector('[data-label="Сума"]');if(amount)amount.innerHTML=moneyCell(order);
  },
});
const bankIncomingView = createBankIncomingView(document.querySelector('[data-bank-incoming]'),api,{openOrder:id=>{
  if(setActiveTab('orders')) {state.orderEditorTab='payment';openOrder(id).catch(error=>alert(error.message));}
},onViewed:rows=>bankNotifications.markSeen(rows)});
const accountingView = createAccountingView(document, api);
const accountingPeriods = createAccountingPeriodState(localStorage);
const accountingProfitView = createAccountingProfitView(document.querySelector('[data-accounting-profit]'), api);
const accountingIgorView = createAccountingIgorView(document.querySelector('[data-accounting-igor]'), api);
const accountingBankViews = {
  igor: createAccountingBankExpensesView(document.querySelector('[data-accounting-bank-igor]'), api, { category: 'igor_china', title: 'Витрати Ігоря · Китай', subtitle: 'Особисті витрати під час поїздки · оплати карткою Жені' }),
  alipay: createAccountingBankExpensesView(document.querySelector('[data-accounting-bank-alipay]'), api, { category: 'zhenia_alipay', title: 'Женя · Alipay', subtitle: 'Оплати запчастин для замовлень · фактичні списання з картки' }),
  delivery: createAccountingBankExpensesView(document.querySelector('[data-accounting-bank-delivery]'), api, { category: 'zhenia_delivery', title: 'Женя · доставка', subtitle: 'Meest · оплати доставки та підтвердження' }),
  other: createAccountingBankExpensesView(document.querySelector('[data-accounting-bank-other]'), api, { category: 'order_other', title: 'Інші оплати за замовленнями', subtitle: 'Підтверджені витрати Женя · окремо від запчастин і Meest' }),
};
const accountingBankSourcesView = createAccountingBankSourcesView(document.querySelector('[data-accounting-bank-sources]'), {
  api, request: accountingReportsRequest,
  onAccessChange: allowed => {
    const button = document.querySelector('[data-accounting-tab="bank-sources"]');
    if (button) button.hidden = !allowed;
  },
});
let accountingIgorSection = localStorage.getItem('evline_accounting_igor_section') === 'advertising' ? 'advertising' : 'china';
let accountingPanel = ['profit', 'igor', 'zhenia-alipay', 'zhenia-delivery', 'bank-sources'].includes(localStorage.getItem('evline_accounting_panel')) ? localStorage.getItem('evline_accounting_panel') : 'advertising';
let accountingProvider = /^#accounting\/(google|meta)$/.exec(location.hash)?.[1] || null;
if (accountingProvider) { state.activeTab = 'accounting'; accountingPanel = 'advertising'; }
const initialBankRoute = /^#accounting\/(zhenia-alipay|zhenia-delivery|bank-sources|igor(?:\/(china|advertising))?|profit)$/.exec(location.hash);
if (initialBankRoute) {
  accountingPanel = initialBankRoute[1].startsWith('igor') ? 'igor' : initialBankRoute[1];
  if (accountingPanel === 'igor') accountingIgorSection = initialBankRoute[2] || 'china';
  state.activeTab = 'accounting';
}
const accountingProviderView = createAccountingProviderView(document.querySelector('[data-accounting-provider-view]'), {
  api, request: accountingReportsRequest, getRange: () => accountingPeriods.accounting(),
  onBack: () => navigateAccountingProvider(null),
});
const orderEditorTabs = new Set(["main", "market", "suppliers", "delivery", "payment", "history"]);

let orderFormBaseline = "";
let orderSaving = false;
let orderDocumentsController = null;
function orderFormSnapshot() {
  const form = document.querySelector("[data-order-editor]");
  return form ? JSON.stringify([...new FormData(form)]) : "";
}
function orderFieldsAreDirty() {
  return Boolean(state.selectedOrder && orderFormBaseline && orderFormSnapshot() !== orderFormBaseline);
}
function orderIsDirty() {
  return orderFieldsAreDirty() || Boolean(orderDocumentsController?.hasPendingFiles());
}
function allowDiscardOrder() {
  if (orderSaving || orderDocumentsController?.isBusy()) return false;
  if (!orderIsDirty()) return true;
  if (!confirm("Є незбережені зміни або файли замовлення. Відкинути їх?")) return false;
  renderOrderEditor(state.selectedOrder, false);
  return true;
}
function updateOrderSaveState() {
  const dirty = orderIsDirty();
  const saving = orderSaving || orderDocumentsController?.isBusy();
  const files = orderDocumentsController?.hasPendingFiles();
  const footer = document.querySelector("[data-order-save-bar]");
  if (!footer) return;
  footer.hidden = !dirty && ["market", "history", "suppliers"].includes(activeOrderEditorTab());
  const button = footer.querySelector("button");
  button.disabled = !dirty || saving;
  button.textContent = saving ? "Зберігаємо..." : "Зберегти зміни";
  footer.querySelector("[data-save-state]").textContent = saving ? "Збереження..." : files ? (orderFieldsAreDirty() ? "Є незбережені зміни та файли" : "Є незбережені файли") : dirty ? "Є незбережені зміни" : "Усі зміни збережено";
}
window.addEventListener("beforeunload", (event) => {
  if (orderIsDirty() || orderSaving || orderDocumentsController?.isBusy() || accountingProfitView.hasChanges() || accountingProfitView.isBusy() || accountingIgorView.hasChanges() || accountingIgorView.isBusy() || accountingProviderView.hasChanges() || accountingProviderView.isBusy()) { event.preventDefault(); event.returnValue = ""; }
});

const money = new Intl.NumberFormat("uk-UA", {
  style: "currency",
  currency: "UAH",
  maximumFractionDigits: 0,
});

const numberFmt = new Intl.NumberFormat("uk-UA");

const usdMoney = new Intl.NumberFormat("uk-UA", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const marketAvailabilityLabels = {
  unknown: "Статус не вказано",
  in_stock: "У наявності",
  order_needed: "Під замовлення",
  out_of_stock: "Немає в наявності",
};

const marketPartTypeLabels = {
  unknown: "Тип не вказано",
  original: "Оригінал",
  oem: "OEM",
  aftermarket: "Аналог",
  used: "Б/в",
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function textOrDash(value) {
  const valueText = String(value ?? "").trim();
  return valueText ? escapeHtml(valueText) : "-";
}

function paperclipIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
    </svg>
  `;
}

function trashIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M3 6h18"></path>
      <path d="M8 6V4h8v2"></path>
      <path d="m19 6-1 14H6L5 6"></path>
      <path d="M10 11v5"></path>
      <path d="M14 11v5"></path>
    </svg>
  `;
}

function safeClass(value) {
  return String(value || "new").replace(/[^a-z0-9_-]/gi, "");
}

function adminToken() {
  return localStorage.getItem("evline_admin_token") || "";
}

function headers(extra = {}) {
  const token = adminToken();
  return {
    "content-type": "application/json",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: headers(options.headers || {}),
  });
  if (!response.ok) {
    if (response.status === 401) {
      setAdminUser("");
      state.shippingEvidence = null;
      shippingClassifier.clear();
      setAuthVisible(true);
    }
    const message = await adminApiError(response);
    throw Object.assign(new Error(message), { status: response.status });
  }
  const userName = response.headers.get("x-evline-admin-name");
  if (userName) setAdminUser(decodeURIComponent(userName));
  const type = response.headers.get("content-type") || "";
  return type.includes("application/json") ? response.json() : response.text();
}

// Binary downloads and multipart uploads use the same existing admin session.
// Credentials stay in the Authorization header, never in a downloadable URL.
async function accountingReportsRequest(path, options = {}) {
  const requestHeaders = new Headers(headers(options.headers || {}));
  if (options.body instanceof FormData) requestHeaders.delete('content-type');
  const response = await fetch(path, { ...options, headers: requestHeaders, cache: 'no-store' });
  if (response.status === 401) {
    setAdminUser(''); state.shippingEvidence = null; shippingClassifier.clear(); setAuthVisible(true);
  }
  return response;
}

function setText(selector, value) {
  document.querySelectorAll(`[data-kpi="${selector}"]`).forEach((node) => {
    node.textContent = value;
  });
}

function setAdminUser(name) {
  const label = document.querySelector("[data-admin-user]");
  if (label) {
    label.textContent = name;
    label.hidden = !name;
  }
}

function setAuthVisible(visible) {
  if(visible)orderPaymentPicker.reset();
  if(visible)bankNotifications.reset();else if(adminToken())bankNotifications.start();
  if (visible) bankIncomingView.reset();
  else bankIncomingView.setActive(state.activeTab==='bank-incoming' && Boolean(adminToken()));
  if (visible) accountingBankSourcesView.reset();
  const panel = document.querySelector("[data-auth-panel]");
  if (panel) panel.hidden = !visible;
}

function setActiveTab(tab) {
  const nextTab = adminTabs.has(tab) ? tab : "orders";
  if (nextTab !== state.activeTab && !allowDiscardOrder()) return false;
  if (nextTab !== state.activeTab && state.activeTab === 'accounting' && accountingPanel === 'profit' && !accountingProfitView.canLeave()) return false;
  if (nextTab !== state.activeTab && state.activeTab === 'accounting' && accountingPanel === 'igor' && !accountingIgorView.canLeave()) return false;
  if (nextTab !== state.activeTab && state.activeTab === 'accounting' && accountingProvider && !accountingProviderView.canLeave()) return false;
  if (nextTab !== 'accounting' && location.hash.startsWith('#accounting')) {
    accountingProvider = null;
    history.replaceState(null, '', location.pathname + location.search);
  }
  const rangeInput = document.querySelector("#range");
  if (rangeInput) rangeInput.value = accountingPeriods.enter(nextTab, rangeInput.value);
  state.activeTab = nextTab;
  if(nextTab!=='orders')orderPaymentPicker.reset();
  bankIncomingView.setActive(nextTab === 'bank-incoming' && Boolean(adminToken()));
  localStorage.setItem("evline_admin_tab", nextTab);
  document.body.dataset.adminTab = nextTab;

  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    const isActive = button.dataset.adminTab === nextTab || (button.closest(".admin-tabs") && button.dataset.adminTab === "analytics" && nextTab === "contacts");
    button.setAttribute("aria-selected", isActive ? "true" : "false");
  });

  document.querySelectorAll("[data-admin-view]").forEach((view) => {
    view.hidden = view.dataset.adminView !== nextTab;
  });

  const analyticsNav = document.querySelector("[data-analytics-nav]");
  if (analyticsNav) analyticsNav.hidden = !["analytics", "contacts"].includes(nextTab);
  if (nextTab !== "orders") {
    setOrderDetailOpen(false);
    setMarketLookupOpen(false);
  }
  if (nextTab !== "china") setChinaRequestPanelOpen(false);
  if (nextTab !== "china") setChinaPreorderPanelOpen(false);
  if (nextTab === "china") {
    startChinaAutoRefresh();
    if(adminToken())setTimeout(()=>hubBadge().catch(()=>{}),0);
    if (adminToken()) loadChinaPreorders({ silent: true }).catch((error) => console.warn(error));
  } else {
    stopChinaAutoRefresh();
  }
  if (nextTab === "delivery") renderShippingDirectory();
  if (nextTab === 'bank-incoming' && adminToken()) bankIncomingView.load();
  syncAccountingPanel();
  if (nextTab === "accounting" && adminToken()) {
    if (accountingPanel !== 'bank-sources') accountingBankSourcesView.probeAccess().catch(() => {});
    loadAccountingPanel().catch(() => {});
  }
  return true;
}

function syncAccountingPanel() {
  document.querySelectorAll('[data-accounting-tab]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.accountingTab === accountingPanel)));
  document.querySelectorAll('[data-accounting-panel]').forEach(panel => { panel.hidden = panel.dataset.accountingPanel !== accountingPanel; });
  document.querySelector('[data-accounting-overview]').hidden = Boolean(accountingProvider);
  document.querySelector('[data-accounting-provider-view]').hidden = !accountingProvider;
  const range = document.querySelector('#range');
  if (range) range.hidden = state.activeTab === 'accounting' && accountingPanel !== 'advertising';
  document.querySelectorAll('[data-igor-section]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.igorSection === accountingIgorSection)));
  document.querySelectorAll('[data-igor-section-panel]').forEach(panel => { panel.hidden = panel.dataset.igorSectionPanel !== accountingIgorSection; });
  const active = state.activeTab === 'accounting';
  if (!active || accountingPanel !== 'igor' || accountingIgorSection !== 'china') accountingBankViews.igor.hide();
  if (!active || accountingPanel !== 'zhenia-alipay') { accountingBankViews.alipay.hide(); accountingBankViews.other.hide(); }
  if (!active || accountingPanel !== 'zhenia-delivery') accountingBankViews.delivery.hide();
  if (!active || accountingPanel !== 'bank-sources') accountingBankSourcesView.hide();
}

function loadAccountingPanel({ force = false } = {}) {
  if (accountingPanel === 'bank-sources') return accountingBankSourcesView.load({ force });
  if (accountingPanel === 'igor' && accountingIgorSection === 'china') return accountingBankViews.igor.load({ force });
  if (accountingPanel === 'zhenia-alipay') {
    if (document.querySelector('[data-accounting-bank-other-panel]')?.open) accountingBankViews.other.load({ force }).catch(() => {});
    return accountingBankViews.alipay.load({ force });
  }
  if (accountingPanel === 'zhenia-delivery') return accountingBankViews.delivery.load({ force });
  return accountingPanel === 'profit' ? accountingProfitView.load() : accountingPanel === 'igor' ? accountingIgorView.load() : accountingProvider
    ? accountingProviderView.load({ provider: accountingProvider, range: accountingPeriods.accounting() })
    : accountingView.load(accountingPeriods.accounting());
}

function navigateAccountingProvider(provider, { writeHistory = true } = {}) {
  if (provider !== null && !['google', 'meta'].includes(provider)) return false;
  if (accountingProvider && !accountingProviderView.canLeave()) return false;
  if (accountingPanel === 'profit' && !accountingProfitView.canLeave()) return false;
  if (accountingPanel === 'igor' && !accountingIgorView.canLeave()) return false;
  if (state.activeTab !== 'accounting' && !allowDiscardOrder()) return false;
  accountingProvider = provider; accountingPanel = 'advertising';
  localStorage.setItem('evline_accounting_panel', 'advertising');
  if (writeHistory) history.pushState(null, '', `${location.pathname}${location.search}#accounting${provider ? `/${provider}` : ''}`);
  setActiveTab('accounting');
  return true;
}
document.querySelectorAll('[data-accounting-provider]').forEach(link => link.addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault(); navigateAccountingProvider(link.dataset.accountingProvider);
}));
window.addEventListener('hashchange', () => {
  const section = /^#accounting\/(zhenia-alipay|zhenia-delivery|bank-sources|igor(?:\/(china|advertising))?|profit)$/.exec(location.hash);
  if (section) {
    const panel = section[1].startsWith('igor') ? 'igor' : section[1];
    if (!navigateAccountingSection(panel, section[2] || 'china', { writeHistory: false })) history.replaceState(null, '', `${location.pathname}${location.search}${currentAccountingHash()}`);
    return;
  }
  const provider = /^#accounting\/(google|meta)$/.exec(location.hash)?.[1] || null;
  if (location.hash.startsWith('#accounting') || accountingProvider) {
    if (!navigateAccountingProvider(provider, { writeHistory: false })) {
      history.replaceState(null, '', `${location.pathname}${location.search}${currentAccountingHash()}`);
    }
  }
});

function currentAccountingHash() {
  return accountingPanel === 'advertising' ? `#accounting${accountingProvider ? `/${accountingProvider}` : ''}` : `#accounting/${accountingPanel}${accountingPanel === 'igor' ? `/${accountingIgorSection}` : ''}`;
}
function navigateAccountingSection(next, igorSection = accountingIgorSection, { writeHistory = true } = {}) {
  if (!['advertising', 'profit', 'igor', 'zhenia-alipay', 'zhenia-delivery', 'bank-sources'].includes(next) || !['china', 'advertising'].includes(igorSection)) return false;
  if (accountingPanel === 'profit' && !accountingProfitView.canLeave()) return false;
  if (accountingPanel === 'igor' && !accountingIgorView.canLeave()) return false;
  if (accountingProvider && !accountingProviderView.canLeave()) return false;
  if (state.activeTab !== 'accounting' && !allowDiscardOrder()) return false;
  accountingProvider = null;
  accountingPanel = next;
  accountingIgorSection = igorSection;
  localStorage.setItem('evline_accounting_panel', next);
  localStorage.setItem('evline_accounting_igor_section', igorSection);
  if (writeHistory) history.pushState(null, '', `${location.pathname}${location.search}${currentAccountingHash()}`);
  setActiveTab('accounting');
  return true;
}
document.querySelectorAll('[data-accounting-tab]').forEach(button => button.addEventListener('click', () => {
  const next = button.dataset.accountingTab;
  if (next === accountingPanel) return;
  navigateAccountingSection(next);
}));
document.querySelectorAll('[data-igor-section]').forEach(button => button.addEventListener('click', () => {
  if (button.dataset.igorSection !== accountingIgorSection) navigateAccountingSection('igor', button.dataset.igorSection);
}));
document.querySelector('[data-accounting-bank-other-panel]')?.addEventListener('toggle', event => {
  if (!event.currentTarget.open) { accountingBankViews.other.hide(); return; }
  if (state.activeTab === 'accounting' && accountingPanel === 'zhenia-alipay' && adminToken()) accountingBankViews.other.load().catch(() => {});
});

function renderSummary(data) {
  state.campaignReport = data.campaigns || [];
  const totals = data.totals || {};
  setText("leads", numberFmt.format(totals.leads || 0));
  setText("new_leads", numberFmt.format(totals.new_leads || 0));
  setText("active_orders", numberFmt.format(totals.active_orders || 0));
  setText("completed_orders", numberFmt.format(totals.completed_orders || 0));
  setText("revenue_uah", money.format(totals.revenue_uah || 0));
  setText("avg_order_uah", money.format(totals.avg_order_uah || 0));
  setText("ad_spend_uah", money.format(totals.ad_spend_uah || 0));
  setText("cpl_uah", money.format(totals.cpl_uah || 0));
  setText("gross_profit_uah", money.format(totals.gross_profit_uah || 0));
  setText("profit_roas", `${Number(totals.profit_roas || 0).toFixed(1)}x`);
  setText("roas", `${Number(totals.roas || 0).toFixed(1)}x`);
  setText("close_rate", `${Math.round((totals.close_rate || 0) * 100)}%`);
  renderChart(data.daily || []);
  renderSources(data.sources || []);
  renderCampaigns(data.campaigns || []);
  renderInsights(data);
}

function renderContactBreakdown(rootSelector, rows, labelForRow) {
  const root = document.querySelector(rootSelector);
  if (!root) return;
  const max = Math.max(1, ...rows.map((row) => Number(row.clicks || 0)));
  root.innerHTML = rows.length
    ? rows.map((row) => {
        const clicks = Number(row.clicks || 0);
        const unique = Number(row.unique_intents || 0);
        const leads = Number(row.converted_leads || 0);
        const width = Math.max(3, Math.round((clicks / max) * 100));
        return `
          <div class="contact-breakdown__item">
            <div class="contact-breakdown__head">
              <strong>${escapeHtml(labelForRow(row))}</strong>
              <b>${numberFmt.format(clicks)}</b>
            </div>
            <span>${numberFmt.format(unique)} унікальних · ${numberFmt.format(leads)} лідів</span>
            <div class="source-meter"><span style="width:${width}%"></span></div>
          </div>
        `;
      }).join("")
    : '<p class="muted">За цей період звернень немає.</p>';
}

function renderContactEvents(data) {
  const totals = data.totals || {};
  setText("contact_clicks", numberFmt.format(totals.clicks || 0));
  setText("contact_unique", numberFmt.format(totals.unique_intents || 0));
  setText("contact_leads", numberFmt.format(totals.converted_leads || 0));
  setText("contact_conversion", `${Math.round(Number(totals.conversion_rate || 0) * 100)}%`);

  const status = document.querySelector("[data-contact-status]");
  if (status) {
    status.textContent = data.migration_required
      ? "Потрібно застосувати міграцію 0020_contact_events.sql."
      : "Фіксуємо намір зв'язатися окремо від заявок і замовлень.";
  }

  renderContactBreakdown(
    "[data-contact-channels]",
    data.channels || [],
    (row) => contactChannelLabels[row.channel] || row.channel || "Інше",
  );
  renderContactBreakdown(
    "[data-contact-pages]",
    data.pages || [],
    (row) => `${contactPageLabel(row.page_url)}${row.cta_text ? ` · ${row.cta_text}` : ""}`,
  );

  const root = document.querySelector("[data-contact-events]");
  if (!root) return;
  const events = data.events || [];
  root.innerHTML = events.length
    ? events.map((event) => {
        const linkedNumber = event.order_number || event.lead_number || "";
        return `
          <article class="contact-event${event.lead_id ? " contact-event--converted" : ""}">
            <div class="contact-event__time">${escapeHtml(shortDateTime(event.created_at))}</div>
            <div class="contact-event__channel">
              <strong>${escapeHtml(contactChannelLabels[event.channel] || event.channel || "Інше")}</strong>
              <span>${escapeHtml(contactIntentLabels[event.intent_type] || event.intent_type || "Загальне")}</span>
            </div>
            <div class="contact-event__context">
              <strong>${escapeHtml(event.cta_text || "Контактна кнопка")}</strong>
              <details><summary>${escapeHtml(contactPageLabel(event.page_url))}</summary><span>${escapeHtml(event.page_url || "")}</span></details>
              <small>${escapeHtml(attributionLabels[event.attribution_type] || event.attribution_type || "Direct")}${event.campaign ? ` · ${escapeHtml(event.campaign)}` : ""}</small>
            </div>
            <div class="contact-event__result">
              ${event.lead_id
                ? `<span class="contact-result contact-result--converted">Лід${linkedNumber ? ` · ${escapeHtml(linkedNumber)}` : ""}</span>`
                : `<span class="contact-result">Перехід</span>`}
              ${Number(event.is_unique) === 1 ? '<small>унікальне</small>' : '<small>повторне</small>'}
            </div>
          </article>
        `;
      }).join("")
    : '<p class="muted contact-event-list__empty">За цей період звернень немає.</p>';
}

function renderChart(days) {
  const chart = document.querySelector("[data-chart]");
  if (!chart) return;
  const max = Math.max(1, ...days.map((day) => day.orders || 0));
  chart.innerHTML = days
    .map((day) => {
      const height = Math.max(3, Math.round(((day.orders || 0) / max) * 180));
      const label = escapeHtml(`${day.day || "-"}: ${day.orders || 0} замовлень`);
      return `<div class="mini-chart__bar" style="height:${height}px" data-label="${label}"></div>`;
    })
    .join("");
}

function renderSources(sources) {
  const root = document.querySelector("[data-sources]");
  if (!root) return;
  const max = Math.max(1, ...sources.map((source) => source.orders || 0));
  root.innerHTML = sources.length
    ? sources
        .map((source) => {
          const width = Math.round(((source.orders || 0) / max) * 100);
          return `
            <div class="source-item">
              <strong>${textOrDash(source.source)}</strong>
              <span>${source.orders || 0} / ${money.format(source.gross_profit_uah || 0)}</span>
              <div class="source-meter"><span style="width:${width}%"></span></div>
            </div>
          `;
        })
        .join("")
    : "<p class=\"muted\">Поки немає джерел.</p>";
}

function contactPageLabel(value) {
  try {
    const pathname = decodeURIComponent(new URL(value, location.origin).pathname).replace(/^\/ru(?=\/)/, "");
    const known = { "/": "Головна", "/index.html": "Головна", "/byd.html": "Програмування BYD", "/zeekr.html": "Програмування Zeekr", "/запчастини-з-китаю/": "Запчастини з Китаю" };
    return known[pathname] || pathname.replace(/\/$|^\//g, "").replace(/\.html$/, "").replace(/[-_]/g, " ") || "Головна";
  } catch { return "Сторінка"; }
}

function renderCampaigns(campaigns) {
  const root = document.querySelector("[data-campaigns]");
  if (!root) return;
  const max = Math.max(1, ...campaigns.map((campaign) => campaign.ad_spend_uah || campaign.gross_profit_uah || campaign.orders || campaign.leads || 0));
  root.innerHTML = campaigns.length
    ? campaigns
        .map((campaign) => {
          const value = campaign.ad_spend_uah || Math.max(0, campaign.gross_profit_uah || 0) || campaign.orders || campaign.leads || 0;
          const width = Math.max(3, Math.round((value / max) * 100));
          const profitRoas = Number(campaign.profit_roas || 0).toFixed(1);
          const paidRate = Math.round((campaign.lead_to_paid_rate || 0) * 100);
          const named = campaign.source === "google" ? state.googleAdsKeywords.keywords.find((row) => String(row.campaign_id) === String(campaign.campaign) && row.campaign_name) : null;
          return `
            <div class="source-item">
              <strong title="${escapeHtml(campaign.campaign)}">${textOrDash(named?.campaign_name || campaign.campaign)}</strong>
              <span>${textOrDash(campaign.source)} · ${numberFmt.format(campaign.leads || 0)} лідів · ${numberFmt.format(campaign.paid_orders || 0)} оплат клієнта</span>
              <span>${money.format(campaign.ad_spend_uah || 0)} витрати · ${money.format(campaign.gross_profit_uah || 0)} маржа · ${escapeHtml(profitRoas)}x</span>
              <span>${paidRate}% лід → оплата</span>
              <div class="source-meter"><span style="width:${width}%"></span></div>
            </div>
          `;
        })
        .join("")
    : "<p class=\"muted\">Поки немає кампаній.</p>";
}

function renderInsights(data) {
  const root = document.querySelector("[data-insights]");
  if (!root) return;
  const totals = data.totals || {};
  const insights = [];

  if ((totals.orders || 0) === 0) {
    insights.push(["Поки немає замовлень", "Після перших заявок тут з'являться рекомендації щодо реклами, SEO і роботи менеджера."]);
  } else {
    const profit = Number(totals.gross_profit_uah || 0);
    if (profit <= 0 && Number(totals.revenue_uah || 0) > 0) {
      insights.push(["Прибуток ще не видно", "Заповнюйте закупку, доставку, мито, рекламу та інші витрати у картці замовлення."]);
    }
    if ((totals.cpl_uah || 0) > 0 && (totals.avg_order_uah || 0) > 0 && totals.cpl_uah > totals.avg_order_uah * 0.2) {
      insights.push(["CPL зависокий відносно середнього чеку", "Варто розділяти кампанії по брендах і відключати запити з низькою якістю."]);
    }
    if ((totals.active_orders || 0) > 0) {
      insights.push(["Є активні замовлення", "Оновлюйте статуси після кожного етапу: це база для прозорості клієнту і майбутнього Telegram-бота."]);
    }
    if ((totals.ad_spend_uah || 0) === 0) {
      insights.push(["Немає витрат по рекламі", "Додайте витрати Google/Facebook, щоб рахувати CPL, CPA, ROAS і profit ROAS."]);
    }
  }

  root.innerHTML = insights
    .map(([title, body]) => `<div class="insight"><strong>${title}</strong><span>${body}</span></div>`)
    .join("");
}

function googleAdsIdentifierLabel(row) {
  if (row.gclid) return "gclid";
  if (row.gbraid) return "gbraid";
  if (row.wbraid) return "wbraid";
  if (Number(row.has_customer_identifier) === 1) return "enhanced";
  return "немає";
}

const attributionLabels = {
  google_ads: "Google Ads",
  organic: "Organic",
  direct: "Direct",
  referral: "Referral",
  social: "Social",
  other: "Інше",
};

function attributionType(row = {}) {
  const source = plainText(row.source).toLowerCase();
  const medium = plainText(row.medium).toLowerCase();
  const referrer = plainText(row.referrer).toLowerCase();
  const internalReferrer = /\/\/(www\.)?(evline\.com\.ua|evline\.pages\.dev|jv4043245\.github\.io)/.test(referrer);
  if (row.attribution_type) return row.attribution_type;
  if (row.gclid || row.gbraid || row.wbraid || (source === "google" && /(cpc|ppc|paid|ads?)/.test(medium))) return "google_ads";
  if (medium === "organic" || (source === "google" && !medium) || /\/\/(www\.)?google\./.test(referrer)) return "organic";
  if ((!source || source === "site" || source === "direct") && !medium && (!referrer || internalReferrer)) return "direct";
  if (/facebook|instagram|tiktok|youtube|telegram|social/.test(source) || row.fbclid) return "social";
  if (referrer) return "referral";
  return "other";
}

function clickIdentifier(row = {}) {
  if (row.gclid) return "gclid";
  if (row.gbraid) return "gbraid";
  if (row.wbraid) return "wbraid";
  return "";
}

function attributionCell(row = {}) {
  const type = attributionType(row);
  const campaign = row.campaign || "без кампанії";
  const click = clickIdentifier(row);
  const term = row.term || "";
  return `
    <span class="source-badge source-badge--${safeClass(type)}">${escapeHtml(attributionLabels[type] || type)}</span>
    <br><span class="muted">${textOrDash(row.source || "site")} / ${textOrDash(row.medium)}</span>
    <br><span class="muted">${textOrDash(campaign)}</span>
    ${term ? `<br><span class="muted">term: ${escapeHtml(term)}</span>` : ""}
    ${click ? `<br><span class="click-badge">${escapeHtml(click)} є</span>` : ""}
  `;
}

function shortUrl(value) {
  const raw = plainText(value);
  if (!raw) return "-";
  try {
    const url = new URL(raw);
    return `${url.hostname}${url.pathname}${url.search ? "?" : ""}${url.search ? url.search.slice(1, 42) : ""}`;
  } catch {
    return raw.length > 64 ? `${raw.slice(0, 61)}...` : raw;
  }
}

function attributionDetails(order = {}) {
  const click = clickIdentifier(order);
  return `
    <details class="attribution-details">
      <summary>Атрибуція: ${escapeHtml(attributionLabels[attributionType(order)] || attributionType(order))}${click ? ` · ${escapeHtml(click)}` : ""}</summary>
      <dl>
        <div><dt>Source / medium</dt><dd>${textOrDash(order.source || "site")} / ${textOrDash(order.medium)}</dd></div>
        <div><dt>Campaign</dt><dd>${textOrDash(order.campaign || "без кампанії")}</dd></div>
        <div><dt>Keyword / term</dt><dd>${textOrDash(order.term)}</dd></div>
        <div><dt>Content</dt><dd>${textOrDash(order.content)}</dd></div>
        <div><dt>Click ID</dt><dd>${textOrDash(click)}${click ? " збережено" : ""}</dd></div>
        <div><dt>Landing page</dt><dd>${order.landing_page ? `<a href="${escapeHtml(order.landing_page)}" target="_blank" rel="noopener">${escapeHtml(shortUrl(order.landing_page))}</a>` : "-"}</dd></div>
        <div><dt>Page URL</dt><dd>${order.page_url ? `<a href="${escapeHtml(order.page_url)}" target="_blank" rel="noopener">${escapeHtml(shortUrl(order.page_url))}</a>` : "-"}</dd></div>
        <div><dt>Form</dt><dd>${textOrDash(order.form_name || order.form_id)}</dd></div>
        <div><dt>Submitted</dt><dd>${textOrDash(shortDateTime(order.submitted_at || order.created_at))}</dd></div>
        <div><dt>Referrer</dt><dd>${order.referrer ? `<span title="${escapeHtml(order.referrer)}">${escapeHtml(shortUrl(order.referrer))}</span>` : "-"}</dd></div>
      </dl>
    </details>
  `;
}

function renderGoogleAds(data = state.googleAds) {
  const statusNode = document.querySelector("[data-google-ads-status]");
  const summaryRoot = document.querySelector("[data-google-ads-summary]");
  const tableRoot = document.querySelector("[data-google-ads-conversions]");
  if (!statusNode || !summaryRoot || !tableRoot) return;

  if (data.migrationRequired) {
    statusNode.textContent = "Потрібно застосувати D1-міграцію Google Ads перед використанням черги.";
    summaryRoot.innerHTML = "";
    tableRoot.innerHTML = `<tr><td colspan="7" class="muted">Міграція ще не застосована.</td></tr>`;
    return;
  }

  if (data.error) {
    statusNode.textContent = `Google Ads черга: ${data.error}`;
  }

  const summary = data.summary || {};
  const settings = data.settings || {};
  if (!data.error) {
    const missing = (data.apiMissing || []).map((item) => item.name || item).filter(Boolean);
    const apiState = data.apiReady ? "готовий до відправки" : `поки CSV/черга · бракує ${missing.length || "ключів"}`;
    const valueMode = googleAdsValueModeLabels[settings.conversion_value_mode] || settings.conversion_value_mode || "маржа";
    statusNode.textContent = `Customer ID: ${settings.customer_id || "4028488894"} · API ${
      data.apiVersion || "v24"
    }: ${apiState} · value: ${valueMode}`;
  }

  const eventBreakdown = (data.byEventType || [])
    .map((item) => `${googleAdsEventLabels[item.event_type] || item.event_type}: ${item.total || 0}`)
    .join(" · ");

  summaryRoot.innerHTML = `
    <div class="google-ads-summary__item">
      <span>Усього</span>
      <strong>${numberFmt.format(summary.total || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Готово</span>
      <strong>${numberFmt.format(summary.queued || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Відправлено</span>
      <strong>${numberFmt.format(summary.uploaded || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Пропущено</span>
      <strong>${numberFmt.format(summary.skipped || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Помилки</span>
      <strong>${numberFmt.format(summary.failed || 0)}</strong>
    </div>
    <p class="muted">${escapeHtml(eventBreakdown || "Події ще не підготовлені.")}</p>
    ${
      data.apiReady
        ? ""
        : `<p class="muted">Для прямої відправки додайте в Cloudflare: ${escapeHtml(
            (data.apiMissing || []).map((item) => item.name || item).join(", ") || "Google Ads secrets"
          )}</p>`
    }
  `;

  tableRoot.innerHTML = data.conversions?.length
    ? data.conversions
        .map((row) => {
          const orderText = row.item_name || row.service_name || row.car || row.vin || row.order_id;
          const clickLabel = googleAdsIdentifierLabel(row);
          const status = row.status || "queued";
          return `
            <tr>
              <td>${escapeHtml(shortDateTime(row.conversion_time || row.created_at))}<br><span class="muted">черга ${escapeHtml(shortDateTime(row.created_at))}</span></td>
              <td><strong>${escapeHtml(googleAdsEventLabels[row.event_type] || row.event_type)}</strong><br><span class="muted">${textOrDash(row.conversion_action_name)}</span></td>
              <td>${textOrDash(orderText)}<br><span class="muted">${textOrDash(row.customer_phone || row.customer_telegram)}</span></td>
              <td>${textOrDash(row.source || "site")}<br><span class="muted">${textOrDash(row.campaign || "без кампанії")}</span></td>
              <td>${escapeHtml(clickLabel)}<br><span class="muted">${row.has_click_id ? "click id є" : "через контакт клієнта"}</span></td>
              <td>${money.format(row.conversion_value || 0)}<br><span class="muted">маржа ${money.format(row.gross_profit_uah || 0)}</span></td>
              <td><span class="conversion-status conversion-status--${safeClass(status)}">${escapeHtml(googleAdsStatusLabels[status] || status)}</span>${row.skip_reason ? `<br><span class="muted">${escapeHtml(row.skip_reason)}</span>` : ""}</td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="7" class="muted">Поки немає підготовлених конверсій.</td></tr>`;
}

function renderGoogleAdsKeywords(data = state.googleAdsKeywords) {
  const statusNode = document.querySelector("[data-google-ads-keywords-status]");
  const summaryRoot = document.querySelector("[data-google-ads-keywords-summary]");
  const tableRoot = document.querySelector("[data-google-ads-keywords]");
  if (!statusNode || !summaryRoot || !tableRoot) return;

  if (data.migrationRequired) {
    statusNode.textContent = "Потрібно застосувати D1-міграцію для keyword/search-term статистики.";
    summaryRoot.innerHTML = "";
    tableRoot.innerHTML = `<tr><td colspan="6" class="muted">Міграція google_ads_keyword_stats ще не застосована.</td></tr>`;
    return;
  }

  if (data.error) {
    statusNode.textContent = `Звіт по ключах: ${data.error}`;
  } else {
    statusNode.textContent = "Витрати Google Ads і звернення CRM. Незаповнена економіка — не нульовий прибуток. UTM-ключ — не фактичний пошуковий запит. CRM — за датою створення (межа періоду UTC), не когортна окупність; повторні звернення рахуються окремо.";
  }

  const summary = data.summary || {};
  const metric = (value, formatter) => value === null || value === undefined ? "—" : formatter.format(value);
  const ratio = (value) => value === null || value === undefined ? "—" : `${Number(value).toFixed(1)}x`;
  const matchLabels = {
    campaign_term: "Збіг кампанії та UTM-ключа",
    utm_term_only: "CRM за UTM-ключем, без розподілу між критеріями",
    ambiguous_campaign_term: "Кілька критеріїв — точний розподіл невідомий",
    search_query_unavailable: "CRM не визначає фактичний пошуковий запит",
    unmatched: "Немає точного зіставлення з CRM",
  };
  summaryRoot.innerHTML = `
    <div class="google-ads-summary__item">
      <span>Рядків</span>
      <strong>${numberFmt.format(summary.rows || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Витрати</span>
      <strong>${money.format(summary.spend_uah || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Оплачені клієнтом</span>
      <strong>${numberFmt.format(summary.paid_orders || 0)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Підтверджена маржа</span>
      <strong>${metric(summary.value_uah, money)}</strong>
    </div>
    <div class="google-ads-summary__item">
      <span>Profit ROAS</span>
      <strong>${ratio(summary.profit_roas)}</strong>
    </div>
    <p class="muted">Підсумок завантажених рядків${summary.traffic_level === "keyword" ? ": витрати лише рівня ключів, без повторного додавання пошукових запитів" : ""}.${summary.stats_limit_reached ? " Досягнуто ліміт рекламних рядків: це не повний підсумок кампаній." : ""} Для рішення потрібні результат звернення та перевірена економіка.</p>
  `;

  tableRoot.innerHTML = data.keywords?.length
    ? data.keywords
        .map((row) => {
          const term = row.search_term || row.keyword_text || row.term || "-";
          const level = row.level === "utm_term" ? "CRM: UTM-ключ" : keywordLevelLabels[row.level] || row.level || "Ключ";
          const recommendation = row.recommendation || {};
          const profitRoas = ratio(row.profit_roas);
          const cpa = metric(row.cpa_uah, money);
          const crmMetrics = row.crm_metrics_available === false
            ? "— лідів · — оплат"
            : `${metric(row.leads, numberFmt)} лідів · ${metric(row.paid_orders, numberFmt)} оплат клієнта`;
          return `
            <tr>
              <td><strong>${textOrDash(term)}</strong><br><span class="muted">${escapeHtml(level)}${row.match_type ? ` · ${escapeHtml(row.match_type)}` : ""}</span></td>
              <td>${textOrDash(row.campaign_name || row.campaign_id || row.campaign)}<br><span class="muted">${textOrDash(row.ad_group_name || row.ad_group_id)}</span></td>
              <td>${metric(row.spend_uah, money)}<br><span class="muted">${metric(row.clicks, numberFmt)} кліків · ${metric(row.impressions, numberFmt)} показів</span></td>
              <td>${crmMetrics}<br><span class="muted">CPA ${escapeHtml(cpa)}${row.crm_match ? ` · ${escapeHtml(matchLabels[row.crm_match] || row.crm_match)}` : ""}</span></td>
              <td>${metric(row.value_uah, money)}<br><span class="muted">Записано в CRM: ${metric(row.gross_profit_uah, money)} · цінність Google: ${metric(row.google_conversion_value, money)} · ROAS ${profitRoas}</span></td>
              <td><span class="conversion-status conversion-status--${safeClass(recommendation.code || "watch")}">${textOrDash(recommendation.label || "Спостерігати")}</span><br><span class="muted">${textOrDash(recommendation.reason)}</span></td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="6" class="muted">Поки немає keyword/search-term статистики.</td></tr>`;
}

function rateFromMode(carrierId, mode) {
  return ratesForCarrier(carrierId).find((rate) => rate.mode === mode) || {};
}

function fillShippingForm(carrierId = "") {
  const form = document.querySelector("[data-shipping-form]");
  if (!form) return;
  form.hidden = false;
  const field = (name) => form.elements.namedItem(name);
  const carrier = carrierById(carrierId) || {};
  const air = rateFromMode(carrier.id, "air");
  const sea = rateFromMode(carrier.id, "sea");
  form.reset();
  field("id").value = carrier.id || "";
  field("name").value = carrier.name || "";
  field("code").value = carrier.code || "";
  field("active").value = carrier.active === 0 ? "0" : "1";
  field("tracking_url_template").value = carrier.tracking_url_template || "";
  field("notes").value = carrier.notes || "";

  for (const [mode, rate] of Object.entries({ air, sea })) {
    field(`${mode}_id`).value = rate.id || "";
    field(`${mode}_rate`).value = rate.rate ?? "";
    field(`${mode}_currency`).value = rate.currency || "USD";
    field(`${mode}_unit`).value = rate.unit || (mode === "sea" ? "m3" : "kg");
    field(`${mode}_exchange_rate_uah`).value = rate.exchange_rate_uah ?? "";
    field(`${mode}_min_charge`).value = rate.min_charge ?? "";
    field(`${mode}_estimated_days_min`).value = rate.estimated_days_min ?? "";
    field(`${mode}_estimated_days_max`).value = rate.estimated_days_max ?? "";
  }
  field("air_min_weight_kg").value = air.min_weight_kg ?? "";
  field("sea_min_volume_m3").value = sea.min_volume_m3 ?? "";
}

function renderShippingDirectory() {
  const root = document.querySelector("[data-shipping-list]");
  if (!root) return;
  if (state.shipping.migrationRequired) {
    root.innerHTML = `<p class="muted">Потрібно застосувати міграцію D1 для довідника доставки.</p>`;
    return;
  }
  const carriers = allCarriers();
  root.innerHTML = carriers.length
    ? carriers
        .map((carrier) => {
          const rates = ratesForCarrier(carrier.id);
          const isPersisted = Boolean(persistedCarrierById(carrier.id));
          return `
            <article class="shipping-card ${Number(carrier.active) === 0 ? "shipping-card--inactive" : ""}">
              <div class="shipping-card__head">
                <div>
                  <strong>${textOrDash(carrier.name)}</strong>
                  <span class="muted">${textOrDash(carrier.code)}${carrierTrackingLabel(carrier)}${Number(carrier.active) === 0 ? " · вимкнено" : ""}${isPersisted ? "" : " · шаблон"}</span>
                </div>
                <button class="admin-btn admin-btn--small" type="button" data-edit-shipping-carrier="${escapeHtml(carrier.id)}">Редагувати</button>
              </div>
              <div class="shipping-rate-row">
                ${
                  rates.length
                    ? rates
                        .map((rate) => `<span class="shipping-pill ${Number(rate.active) === 0 ? "shipping-pill--muted" : ""}">${escapeHtml(rateLabel(rate))}</span>`)
                        .join("")
                    : `<span class="shipping-pill shipping-pill--muted">Тарифи не задані</span>`
                }
              </div>
              ${carrier.notes ? `<p class="muted">${escapeHtml(carrier.notes)}</p>` : ""}
            </article>
          `;
        })
        .join("")
    : `<p class="muted">Перевізників ще немає. Додайте першого, наприклад Meest.</p>`;

}

function badge(status, compact = false) {
  const labels = compact ? compactStatusLabels : statusLabels;
  return `<span class="badge ${compact ? "badge--compact" : ""} badge--${safeClass(status)}">${escapeHtml(labels[status] || statusLabels[status] || status || "new")}</span>`;
}

function paymentLabel(value) {
  return paymentLabels[value] || value || "оплата не вказана";
}

function plainText(value) {
  return String(value ?? "").trim();
}

function numeric(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function allCarriers() {
  const carriers = new Map(defaultShippingCarriers.map((carrier) => [carrier.id, carrier]));
  for (const carrier of state.shipping.carriers) {
    const defaults = carriers.get(carrier.id);
    carriers.set(carrier.id, defaults ? { ...carrier, name: defaults.name, code: defaults.code || carrier.code } : carrier);
  }
  return Array.from(carriers.values()).sort((a, b) => {
    const activeDiff = Number(b.active !== 0) - Number(a.active !== 0);
    return activeDiff || String(a.name || "").localeCompare(String(b.name || ""), "uk");
  });
}

function activeCarriers() {
  return allCarriers().filter((carrier) => Number(carrier.active) !== 0);
}

function carrierById(id) {
  return allCarriers().find((carrier) => carrier.id === id) || null;
}

function normalizeCarrierName(value) {
  return plainText(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function carrierByName(name) {
  const normalized = normalizeCarrierName(name);
  if (!normalized) return null;
  const aliases = {
    "meest china": "mist-china",
    "mist china": "mist-china",
    "meest": "mist-china",
    "mist": "mist-china",
    "ukr-china": "ukr-china",
    "ukr china": "ukr-china",
    "ukrchina": "ukr-china",
  };
  const aliasId = aliases[normalized];
  return allCarriers().find((carrier) => carrier.id === aliasId || normalizeCarrierName(carrier.name) === normalized || normalizeCarrierName(carrier.code) === normalized) || null;
}

function persistedCarrierById(id) {
  return state.shipping.carriers.find((carrier) => carrier.id === id) || null;
}

function allRates() {
  const rates = new Map(defaultShippingRates.map((rate) => [rate.id, rate]));
  for (const rate of state.shipping.rates) {
    rates.set(rate.id, rate);
  }
  return Array.from(rates.values());
}

function ratesForCarrier(carrierId) {
  return allRates().filter((rate) => rate.carrier_id === carrierId);
}

function rateById(id) {
  return allRates().find((rate) => rate.id === id) || null;
}

function selectRate(carrierId, mode, preferredRateId = "") {
  const preferred = preferredRateId ? rateById(preferredRateId) : null;
  if (preferred && preferred.carrier_id === carrierId && (!mode || preferred.mode === mode)) return preferred;
  return (
    ratesForCarrier(carrierId).find((rate) => Number(rate.active) !== 0 && rate.mode === mode) ||
    ratesForCarrier(carrierId).find((rate) => Number(rate.active) !== 0) ||
    null
  );
}

function rateLabel(rate) {
  if (!rate) return "Тариф не вибрано";
  const unit = rateUnitLabels[rate.unit] || rate.unit || "-";
  const rateValue = numeric(rate.rate);
  const exchange = rate.currency === "UAH" || rateValue <= 0 ? "" : ` · курс ${numeric(rate.exchange_rate_uah) || "-"}`;
  const days = rate.estimated_days_min || rate.estimated_days_max
    ? ` · ${numeric(rate.estimated_days_min) || "?"}-${numeric(rate.estimated_days_max) || "?"} днів`
    : "";
  if (rateValue <= 0) return `${shippingModeLabels[rate.mode] || rate.mode}: індивідуально${days}`;
  return `${shippingModeLabels[rate.mode] || rate.mode}: ${numeric(rate.rate)} ${rate.currency}/${unit}${exchange}${days}`;
}

function carrierTrackingLabel(carrier) {
  if (!carrier) return "";
  if (Number(carrier.tracking_auto_enabled) === 1) return " · авто-трекінг";
  if (carrier.tracking_provider === "manual") return " · ручний статус";
  return "";
}

function calculateDeliveryCost(rate, weightKg, volumeM3) {
  if (!rate) return 0;
  if (numeric(rate.rate) <= 0) return 0;
  let base = 0;
  if (rate.unit === "m3") {
    base = Math.max(numeric(volumeM3), numeric(rate.min_volume_m3));
  } else if (rate.unit === "item") {
    base = 1;
  } else {
    base = Math.max(numeric(weightKg), numeric(rate.min_weight_kg));
  }
  const subtotal = Math.max(base * numeric(rate.rate), numeric(rate.min_charge));
  const exchange = rate.currency === "UAH" ? 1 : numeric(rate.exchange_rate_uah);
  return exchange > 0 ? Math.round(subtotal * exchange) : Math.round(subtotal);
}

function shortDate(value) {
  return value ? new Date(value).toLocaleDateString("uk-UA") : "-";
}

function shortDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString("uk-UA", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function uniqueParts(parts) {
  const seen = new Set();
  return parts
    .map((part) => plainText(part))
    .filter((part) => {
      if (!part || seen.has(part)) return false;
      seen.add(part);
      return true;
    });
}

function auditDetailText(event) {
  const details = event.details || {};
  if (event.action === 'invoice.numbering.advanced') return `Наступний номер: ${details.previous_number} → ${details.next_number}`;
  const statusChange = details.status_from || details.status_to
    ? `${details.status_from || "-"} -> ${details.status_to || "-"}`
    : "";
  const amount = details.requested_amount || details.paid_amount || details.price_cny || details.spend_uah
    ? `${details.requested_amount || details.paid_amount || details.price_cny || details.spend_uah} ${details.requested_currency || details.paid_currency || (details.price_cny ? "CNY" : details.spend_uah ? "UAH" : "")}`.trim()
    : "";
  const changed = Array.isArray(details.changed_fields) && details.changed_fields.length
    ? `поля: ${details.changed_fields.join(", ")}`
    : "";
  return uniqueParts([
    event.entity_label,
    details.order_number,
    details.public_number,
    details.supplier_name,
    details.customer_name,
    details.customer_phone,
    details.car,
    details.vin,
    details.item_name || details.service_name,
    details.supplier_name||details.price_cny?chatPrices(amount):amount,
    statusChange,
    changed,
  ]).join(" · ");
}

function renderAuditLog() {
  const root = document.querySelector("[data-audit-log]");
  if (!root) return;
  const events = state.auditEvents || [];
  if (!events.length) {
    root.innerHTML = `<p class="muted">В журнале пока нет действий.</p>`;
    return;
  }
  root.innerHTML = `
    <ol class="audit-log-list">
      ${events.map((event) => {
        const title = auditActionLabels[event.action] || event.action || "Действие";
        const details = auditDetailText(event);
        return `
          <li class="audit-log-item">
            <strong>${escapeHtml(title)}</strong>
            <span>${escapeHtml(shortDateTime(event.created_at))} · ${textOrDash(event.actor)}${event.order_id ? ` · order ${textOrDash(event.order_id)}` : ""}</span>
            ${details ? `<p>${escapeHtml(details)}</p>` : ""}
          </li>
        `;
      }).join("")}
    </ol>
  `;
}

function setAuditLogOpen(open) {
  const panel = document.querySelector("[data-audit-panel]");
  document.body.classList.toggle("audit-log-open", Boolean(open));
  if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
}

async function loadAuditLog() {
  const root = document.querySelector("[data-audit-log]");
  if (root) root.innerHTML = `<p class="muted">Загружаю журнал...</p>`;
  const data = await api("/api/admin/audit-log?limit=80");
  state.auditEvents = data.events || [];
  state.auditLoaded = true;
  renderAuditLog();
}

async function refreshAuditLogIfOpen() {
  if (!document.body.classList.contains("audit-log-open")) return;
  await loadAuditLog();
}

function dateMs(value) {
  const parsed = new Date(value || "").getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function mutedLine(value, className = "") {
  const text = plainText(value);
  if (!text) return "";
  return `<br><span class="muted ${className}">${escapeHtml(text)}</span>`;
}

function orderTypePill(type) {
  const label = typeLabels[type] || type || "-";
  return `<span class="order-type-pill order-type-pill--${safeClass(type || "other")}">${escapeHtml(label)}</span>`;
}

function contactLine(order) {
  const contact = plainText(order.customer_phone || order.customer_email || order.customer_telegram);
  if (!contact) return "";
  if (/^\+?[\d\s().-]{7,}$/.test(contact)) {
    const href = contact.replace(/[^\d+]/g, "");
    return `<a class="orders-table__contact" href="tel:${escapeHtml(href)}">${escapeHtml(contact)}</a>`;
  }
  return `<span class="orders-table__contact">${escapeHtml(contact)}</span>`;
}

function moneyCell(order) {
  const revenue = Number(order.revenue_uah || 0);
  const payment = paymentLabel(order.payment_status);
  const paymentState = order.payment_status || "unknown";
  const clientBadge = paymentState === "unknown"
    ? ""
    : `<span class="orders-table__finance-badge orders-table__finance-badge--${safeClass(paymentState)}">${escapeHtml(payment)}</span>`;
  const clientLine = revenue > 0 ? `
    <div class="orders-table__finance-main">
      <span>Клієнту</span>
      <strong>${escapeHtml(money.format(revenue))}</strong>
      ${clientBadge}
    </div>
  ` : "";
  const chips = [
    supplierRequestChip(order),
    supplierPaymentChip(order),
    deliveryChip(order),
    marginChip(order),
  ].filter(Boolean).join("");

  if (!clientLine && !chips) return "";

  return `
    <div class="orders-table__finance">
      ${clientLine}
      ${chips ? `<div class="orders-table__finance-chips">${chips}</div>` : ""}
    </div>
  `;
}

function supplierAmount(amount, currency = "CNY") {
  return pair(amount,escapeHtml(currency||'CNY'));
}

function supplierDeliveryCostLine(value) {
  if (value === null || value === undefined || value === "") return "";
  return `<span>Доставка: ${supplierAmount(value, "CNY")}</span>`;
}

function supplierPaymentChip(order) {
  const count = Number(order.supplier_payment_count || 0);
  if (!count) return "";

  const paid = Number(order.supplier_payment_paid_count || 0);
  const open = Number(order.supplier_payment_open_count || 0);
  const review = Number(order.supplier_payment_review_count || 0);
  const paidAmount = Number(order.supplier_payment_paid_amount || 0);
  const currency = order.supplier_payment_currency || "CNY";
  let stateName = "pending";
  let label = "Постач. очікує";

  if (review > 0) {
    stateName = "review";
    label = "Постач. перевірити";
  } else if (paid > 0 && paid === count) {
    stateName = "paid";
    label = "Постач. оплачено";
  } else if (paid > 0 || order.supplier_payment_status === "partial") {
    stateName = "partial";
    label = "Постач. частково";
  } else if (open > 0) {
    stateName = "pending";
    label = "Постач. очікує";
  }

  const amount = paidAmount > 0 ? supplierAmount(paidAmount, currency) : "";
  const value = amount
    ? `${stateName === "partial" ? "частк." : "опл."} ${amount}`
    : label.replace("Постач. ", "");
  return financeChip("Постач.", value, stateName);
}

function supplierRequestChip(order) {
  const count = Number(order.supplier_request_count || 0);
  if (!count) return "";

  const quoted = Number(order.supplier_request_quoted_count || 0);
  const accepted = Number(order.supplier_request_accepted_count || 0);
  const problem = Number(order.supplier_request_problem_count || 0);
  if (accepted > 0) return financeChip("Запити CN", `${accepted}/${count} обрано`, "paid");
  if (quoted > 0) return financeChip("Запити CN", `${quoted}/${count} ціна`, "partial");
  if (problem > 0) return financeChip("Запити CN", `${problem}/${count} уточн.`, "review");
  return financeChip("Запити CN", `${count} очікує`, "neutral");
}

function deliveryChip(order) {
  const delivery = Number(order.delivery_cost_uah || 0);
  if (delivery <= 0) return "";
  return financeChip("Дост.", money.format(delivery), "neutral");
}

function marginChip(order) {
  const revenue = Number(order.revenue_uah || 0);
  const costs =
    Number(order.purchase_cost_uah || 0) +
    Number(order.delivery_cost_uah || 0) +
    Number(order.customs_cost_uah || 0) +
    Number(order.processing_cost_uah || 0) +
    Number(order.ad_cost_uah || 0) +
    Number(order.other_cost_uah || 0);
  if (revenue <= 0 || costs <= 0 || Number(order.purchase_cost_uah || 0) <= 0) return "";

  const profit = Number(order.gross_profit_uah || 0);
  return financeChip("Маржа", money.format(profit), profit >= 0 ? "paid" : "review");
}

function financeChip(label, value, stateName = "neutral") {
  return `
    <span class="orders-table__finance-chip orders-table__finance-chip--${safeClass(stateName)}">
      <span>${escapeHtml(label)}</span>
      <b>${escapeHtml(value)}</b>
    </span>
  `;
}

function supplierPaymentBadge(status) {
  const value = status || "requested";
  return `<span class="supplier-payment-status supplier-payment-status--${safeClass(value)}">${escapeHtml(supplierPaymentStatusLabels[value] || value)}</span>`;
}

function supplierPaymentDelta(payment = {}) {
  const requested = Number(payment.requested_amount || 0);
  const paid = Number(payment.paid_amount || 0);
  const requestedCurrency = payment.requested_currency || "CNY";
  const paidCurrency = payment.paid_currency || requestedCurrency;
  if (!requested || !paid || requestedCurrency !== paidCurrency) {
    return { amount: 0, currency: paidCurrency, significant: false, state: "none" };
  }
  const amount = Math.round((paid - requested) * 100) / 100;
  const significant = Math.abs(amount) > Math.max(5, requested * 0.05);
  return {
    amount,
    currency: paidCurrency,
    significant,
    state: amount > 0 ? "overpaid" : amount < 0 ? "underpaid" : "exact",
  };
}

function signedSupplierAmount(value, currency = "CNY") {
  const amount = Number(value || 0);
  return `${amount > 0 ? "+" : ""}${supplierAmount(amount, currency)}`;
}

function supplierPaymentAmountLines(payment = {}) {
  const paid = Number(payment.paid_amount || 0);
  const commission = Number(payment.commission_amount || 0);
  const charged = Number(payment.charged_total_amount || (paid + commission));
  const receiptCount = Number(payment.receipt_count || 0);
  const currency = payment.paid_currency || payment.requested_currency;
  return `
    <span>Рахунок: <b>${supplierAmount(payment.requested_amount, payment.requested_currency)}</b></span>
    ${paid > 0 ? `<span>Постачальнику: <b>${supplierAmount(paid, currency)}</b></span>` : ""}
    ${commission > 0 ? `<span>Комісія: <b>${supplierAmount(commission, currency)}</b></span>` : ""}
    ${charged > 0 ? `<span>Списано: <b>${supplierAmount(charged, currency)}</b></span>` : ""}
    ${(payment.requested_currency || "CNY") === (currency || "CNY") && payment.status !== "canceled" ? `<span>Залишок постачальнику: <b>${supplierAmount(Math.max(0, Number(payment.requested_amount || 0) - paid), currency)}</b></span>` : ""}
    ${receiptCount > 1 ? `<span>Скрини: <b>${receiptCount}</b></span>` : ""}
  `;
}

function supplierPaymentAmountNotice(payment = {}) {
  const delta = supplierPaymentDelta(payment);
  if (!delta.amount) return "";
  if (delta.state === "overpaid") {
    return {
      text: `Переплата постачальнику: ${signedSupplierAmount(delta.amount, delta.currency)}. Комісія рахується окремо.`,
      state: "warning",
    };
  }
  return {
    text: `Залишилося сплатити постачальнику ${supplierAmount(Math.abs(delta.amount), delta.currency)}.`,
    state: "warning",
  };
}

function supplierReceiptLinks(payment) {
  const receipts = payment.receipts?.length ? payment.receipts : [{ chat_id: payment.receipt_chat_id, message_id: payment.receipt_message_id }];
  return receipts.filter((receipt) => /^-100\d+$/.test(String(receipt.chat_id)) && /^\d+$/.test(String(receipt.message_id))).map((receipt, index) => `<a target="_blank" rel="noopener noreferrer" href="https://t.me/c/${String(receipt.chat_id).slice(4)}/${receipt.message_id}">Квитанція ${index + 1} у Telegram</a>`).join(" ");
}

function renderSupplierPaymentNotice(payment = {}) {
  const notice = supplierPaymentAmountNotice(payment);
  if (!notice) return "";
  return `<p class="supplier-payment-card__summary supplier-payment-card__summary--${escapeHtml(notice.state)}">${escapeHtml(notice.text)}</p>`;
}

function supplierRequestBadge(status) {
  const value = status || "sent";
  return `<span class="supplier-request-status supplier-request-status--${safeClass(value)}">${escapeHtml(supplierRequestStatusLabels[value] || value)}</span>`;
}

function supplierDirectoryOptions(selectedName = "", labels = {}) {
  const normalized = plainText(selectedName);
  const directoryMatch = supplierDirectory.find((name) => name.toLocaleLowerCase() === normalized.toLocaleLowerCase());
  const selected = directoryMatch || normalized;
  return [
    `<option value="">${escapeHtml(labels.placeholder || "Оберіть постачальника")}</option>`,
    ...supplierDirectory.map((name) => `<option value="${escapeHtml(name)}" ${selected === name ? "selected" : ""}>${escapeHtml(name)}</option>`),
    `<option value="__custom__" ${normalized && !directoryMatch ? "selected" : ""}>${escapeHtml(labels.custom || "Інший / додати нового")}</option>`,
  ].join("");
}

function setSupplierDirectory(rows = []) {
  const names = [...defaultSupplierDirectory];
  const seen = new Set(names.map((name) => name.toLocaleLowerCase()));
  rows.forEach((row) => {
    const name = plainText(row?.display_name || row?.supplier_name || row?.name);
    const key = name.toLocaleLowerCase();
    if (!name || seen.has(key)) return;
    seen.add(key);
    names.push(name);
  });
  supplierDirectory = names;
  const chinaSelect = document.querySelector("[data-china-supplier]");
  if (chinaSelect) {
    const selected = chinaSelect.value;
    chinaSelect.innerHTML = supplierDirectoryOptions(selected, {
      placeholder: "Оберіть",
      custom: "Інший / добавить нового",
    });
  }
}

async function loadSupplierDirectory() {
  const data = await api("/api/admin/suppliers");
  setSupplierDirectory(data.suppliers || []);
  return supplierDirectory;
}

function syncSupplierCustomField(root) {
  const select = root.querySelector("[data-supplier-payment-supplier]");
  const customLabel = root.querySelector("[data-supplier-payment-custom]");
  if (!select || !customLabel) return;
  customLabel.hidden = select.value !== "__custom__";
  if (!customLabel.hidden) customLabel.querySelector("input")?.focus();
}

function syncSupplierRequestCustomField(root) {
  const select = root.querySelector("[data-supplier-request-supplier]");
  const customLabel = root.querySelector("[data-supplier-request-custom]");
  if (!select || !customLabel) return;
  customLabel.hidden = select.value !== "__custom__";
  if (!customLabel.hidden) customLabel.querySelector("input")?.focus();
}

function supplierUrl(pathOrUrl) {
  const raw = plainText(pathOrUrl);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${window.location.origin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function supplierImageList(images = []) {
  const urls = images.map((image) => plainText(image.image_url)).filter(Boolean);
  if (!urls.length) return "";
  return `
    <div class="supplier-request-images">
      ${urls.map((url) => `<a href="${escapeHtml(url)}" target="_blank" rel="noopener"><img src="${escapeHtml(url)}" alt="Фото постачальника" loading="lazy"></a>`).join("")}
    </div>
  `;
}

function hideChinaCreatedLink(form = document) {
  const root = form.querySelector?.("[data-china-created-link]") || document.querySelector("[data-china-created-link]");
  if (!root) return;
  root.hidden = true;
  root.innerHTML = "";
}

function showChinaCreatedLink(form, rawLink) {
  const root = form.querySelector("[data-china-created-link]");
  const link = supplierUrl(rawLink);
  if (!root || !link) return;
  root.hidden = false;
  root.innerHTML = `
    <div>
      <strong>Посилання для постачальника</strong>
      <a class="china-created-link__url" href="${escapeHtml(link)}" target="_blank" rel="noopener">${escapeHtml(link)}</a>
    </div>
    <a class="admin-btn admin-btn--small" href="${escapeHtml(link)}" target="_blank" rel="noopener">Відкрити</a>
    <button class="admin-btn admin-btn--small" type="button" data-copy-supplier-link="${escapeHtml(link)}">Скопировать</button>
  `;
}

function selectedSupplierQuote(bundle = {}) {
  const quotes = bundle.quotes || [];
  return quotes.find((quote) => quote.status === "selected")
    || quotes.find((quote) => quote.status === "new" && quote.availability !== "no_stock" && Number(quote.price_cny || 0) > 0)
    || null;
}

function chinaPreorderStage(bundle = {}) {
  const request = bundle.request || {};
  const quote = selectedSupplierQuote(bundle);
  const payment = bundle.payment || {};
  if(request.status==="no_stock")return request.resolution?"Отказ урегулирован":Number(payment.paid_amount)>0?"Возврат или замена · "+supplierAmount(payment.paid_amount,payment.paid_currency):"Нет поставки";
  if(request.status==="sent"&&!request.received_at&&!request.sent_at)return "В кабинете · ждём получения";
  if (request.status === "china_tracking") return "Отправлено, ждём доставку";
  if (request.status === "china_warehouse") return "На складе в Китае";
  if (payment.status === "paid") return "Оплачено";
  if (payment.status === "partial") return "Частично оплачено";
  if (payment.status === "requested" || payment.status === "needs_review") return "Ждём оплату";
  if (request.status === "accepted") return "Согласовано";
  if (quote) return "Цена получена";
  if (request.status === "no_stock") return "Нет поставки";
  if (request.status === "needs_info") return "Нужно уточнение";
  return "Ждём ответ";
}

function chinaQuoteChatText(quote = {}) {
  return [
    quote.unit_cny!=null ? [({original:"Оригинал",oem:"OEM",aftermarket:"Аналог",used:"Б/у"})[quote.quote_type],
      quote.availability==="in_stock"?"В наличии":"Под заказ",quote.part_number,
      supplierAmount(quote.unit_cny)+" × "+quote.quantity+" + доставка "+supplierAmount(quote.freight_cny)+" = "+supplierAmount(quote.price_cny)].filter(Boolean).join(" · ") :
    quote.price_cny ? `${supplierAmount(quote.price_cny, "CNY")}` : "",
    quote.purchase_days ? `Срок поставки: ${Number(quote.purchase_days)} дн.` : "",
    plainText(quote.comment_ru || quote.comment_translated || quote.comment_cn),
  ].filter(Boolean).join("\n");
}

function isDuplicateChinaQuoteEvent(event = {}, quotes = []) {
  const eventComment = plainText(event.comment_translated || event.comment_cn);
  return quotes.some((quote) => {
    const comments = [
      plainText(quote.comment_ru),
      plainText(quote.comment_translated),
      plainText(quote.comment_cn),
    ].filter(Boolean);
    const commentsMatch = eventComment && comments.includes(eventComment);
    const timeGap = Math.abs(dateMs(event.created_at) - dateMs(quote.created_at));
    return commentsMatch && timeGap <= 2000;
  });
}

function supplierChatTitle(request = {}) {
  const name = plainText(request.supplier_name);
  return name ? `Постачальник ${name}` : "Постачальник";
}

function chinaIsLogisticsStatus(status = "") {
  return ["china_tracking", "china_warehouse"].includes(plainText(status));
}

function latestChinaLogisticsEvent(bundle = {}) {
  return (bundle.tracking_events || [])
    .filter((event) => chinaIsLogisticsStatus(event.status) && (plainText(event.tracking_number) || plainText(event.comment_translated || event.comment_cn)))
    .sort((a, b) => dateMs(b.created_at) - dateMs(a.created_at))[0] || null;
}

function chinaSupplierActivityMs(bundle = {}) {
  const request = bundle.request || {};
  const supplierEventStatuses = new Set(["quoted", "needs_info", "no_stock", "problem","china_tracking","china_warehouse"]);
  const quoteTimes = (bundle.quotes || []).map((quote) => dateMs(quote.created_at));
  const eventTimes = (bundle.tracking_events || [])
    .filter((event) => supplierEventStatuses.has(plainText(event.status)))
    .map((event) => dateMs(event.created_at));
  return Math.max(0, dateMs(request.delivery_cost_updated_at), ...quoteTimes, ...eventTimes);
}

function chinaManagerActivityMs(bundle = {}) {
  const request = bundle.request || {};
  const payment = bundle.payment || {};
  const managerEventStatuses = new Set(["sent", "accepted", "purchased"]);
  const eventTimes = (bundle.tracking_events || [])
    .filter((event) => managerEventStatuses.has(plainText(event.status)))
    .map((event) => dateMs(event.created_at));
  const selectedQuoteTimes = (bundle.quotes || [])
    .filter((quote) => quote.status === "selected")
    .map((quote) => dateMs(quote.updated_at || quote.created_at));
  return Math.max(0, dateMs(request.created_at), dateMs(payment.updated_at), ...eventTimes, ...selectedQuoteTimes);
}

function chinaSeenSupplierActivityMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(CHINA_SEEN_SUPPLIER_ACTIVITY_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveChinaSeenSupplierActivityMap(map = {}) {
  try {
    localStorage.setItem(CHINA_SEEN_SUPPLIER_ACTIVITY_KEY, JSON.stringify(map));
  } catch {
    // localStorage can be unavailable in private/blocked contexts; visual state will still work for this page load.
  }
}

function chinaSupplierNeedsAttention(bundle = {}) {
  const request = bundle.request || {};
  if (["closed", "canceled"].includes(request.status)) return false;
  if (chinaIsLogisticsStatus(request.status)) return false;
  return chinaSupplierActivityMs(bundle) > chinaManagerActivityMs(bundle);
}

function chinaSupplierHasUnread(bundle = {}) {
  const request = bundle.request || {};
  const id = request.id || "";
  const latestSupplier = chinaSupplierActivityMs(bundle);
  if (!id || !latestSupplier) return false;
  const seen = Math.max(dateMs(request.manager_seen),Number(chinaSeenSupplierActivityMap()[id] || 0));
  return latestSupplier > seen;
}

function markChinaSupplierActivitySeen(requestId = "") {
  const bundle = (state.chinaPreorders || []).find((item) => item.request?.id === requestId);
  const latestSupplier = chinaSupplierActivityMs(bundle);
  if (!requestId || !latestSupplier) return;
  const seen = chinaSeenSupplierActivityMap();
  if (Number(seen[requestId] || 0) >= latestSupplier) return;
  seen[requestId] = latestSupplier;
  saveChinaSeenSupplierActivityMap(seen);
}

function chinaTelegramSettingsMessage(settings = {}) {
  const routeLabels = {
    supplier_chat: "отдельный чат",
    missing: "не настроено",
  };
  const lines = [
    "Telegram для Китая",
    "",
    `Карта поставщиков: ${settings.supplier_chat_map?.count || 0}`,
    `Reply-мост: ${settings.reply_bridge?.configured ? "готов" : "нет таблицы"}`,
    `Cloudflare AI · ${settings.translation?.ai_binding ? "подключён" : "не подключён"}`,
    ...(settings.translation?.probes||[]).map(p=>p.from+" → "+p.to+" · "+p.result),
    "",
    "Постачальники:",
  ];
  const suppliers = settings.suppliers || [];
  if (!suppliers.length) {
    lines.push("пока нет данных");
  } else {
    suppliers.forEach((supplier) => {
      const route = routeLabels[supplier.route_source] || supplier.route_source || "неизвестно";
      const chat = supplier.chat_id ? ` (${supplier.chat_id})` : "";
      lines.push(`${supplier.supplier_name || supplier.supplier_id || "поставщик"}: ${route}${chat}`);
    });
  }
  return lines.join("\n");
}

async function showChinaTelegramSettings(button) {
  const defaultText = button?.textContent || "";
  if (button) {
    button.disabled = true;
    button.textContent = "Проверяю...";
  }
  try {
    const data = await api("/api/admin/supplier-telegram-settings");
    const dialog=dialogShell();
    dialog.innerHTML='<h2>Проверка перевода и Telegram</h2><p style="white-space:pre-wrap"></p><button class="admin-btn">Закрыть</button>';
    dialog.querySelector("p").textContent=chinaTelegramSettingsMessage(data.settings||{});
    dialog.querySelector("button").onclick=()=>dialog.close();
    dialog.showModal();
  } catch (error) {
    alert(error.message);
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = defaultText || "Проверка Telegram";
    }
  }
}

function chinaChatAttachmentLabel(attachment = {}) {
  return plainText(attachment.name) || (attachment.kind === "pdf" ? "document.pdf" : "Файл");
}

function renderChinaChatAttachments(attachments = []) {
  const visible = attachments.filter((attachment) => plainText(attachment.url));
  if (!visible.length) return "";
  return `
    <div class="china-chat__attachments">
      ${visible.map((attachment) => {
        const label = chinaChatAttachmentLabel(attachment);
        if (attachment.kind === "image" || String(attachment.mime || "").startsWith("image/")) {
          return `
            <a class="china-chat__attachment china-chat__attachment--image" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener" title="${escapeHtml(label)}">
              <img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(label)}" loading="lazy">
            </a>
          `;
        }
        return `
          <a class="china-chat__attachment china-chat__attachment--file" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener">
            ${paperclipIcon()}
            <span>${escapeHtml(label)}</span>
          </a>
        `;
      }).join("")}
    </div>
  `;
}

function chinaReplyFileButton() {
  return `
    <label class="china-file-button" aria-label="Прикрепить файл" title="Прикрепить файл">
      <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-china-reply-file>
      ${paperclipIcon()}
      <span data-china-reply-file-name></span>
    </label>
  `;
}

function chinaChatMessages(bundle = {}) {
  const request = bundle.request || {};
  const events = bundle.tracking_events || [];
  const quotes = bundle.quotes || [];
  const messages = [];
  const initialText = plainText(request.request_text_ru || request.request_text);
  if (initialText) {
    messages.push({
      actor: "evline",
      title: "EVLine",
      meta: "Запрос",
      text: initialText,
      created_at: request.created_at,
      order: 0,
      status: "request",
    });
  }

  const managerComment = plainText(request.manager_comment_ru || request.manager_comment);
  const hasNoteEvent = events.some((event) => event.status === "sent" && plainText(event.comment_translated || event.comment_cn) === managerComment);
  if (managerComment && !hasNoteEvent) {
    messages.push({
      actor: "evline",
      title: "EVLine",
      meta: "Уточнение",
      text: managerComment,
      created_at: request.updated_at || request.created_at,
      order: 1,
      status: "sent",
    });
  }

  for (const quote of quotes) {
    const textValue = chinaQuoteChatText(quote);
    if (!textValue) continue;
    messages.push({
      actor: "supplier",
      title: supplierChatTitle(request),
      meta: "Предложение",
      text: textValue, original:quote.comment_cn,code:quote.part_number,quoteId:quote.id,
      created_at: quote.created_at,
      order: 2,
      status: "quoted",
    });
  }

  for (const event of events) {
    const status = plainText(event.status);
    const comment = plainText(event.comment_translated || event.comment_cn);
    const attachments = event.attachments || [];
    const hasAttachments = attachments.length > 0;
    if (status === "quoted") {
      if ((comment || hasAttachments) && (!comment || !isDuplicateChinaQuoteEvent(event, quotes) || hasAttachments)) {
        messages.push({
          actor: "supplier",
          title: supplierChatTitle(request),
          meta: "Сообщение",
          text: comment,
          attachments,
          created_at: event.created_at,
          order: 3,
          status,
        });
      }
      continue;
    }
    if (status === "needs_info" && (comment || hasAttachments)) {
      messages.push({
        actor: "supplier",
        title: supplierChatTitle(request),
        meta: "Нужно уточнение",
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 3,
        status,
      });
    } else if (status === "sent" && (comment || hasAttachments)) {
      messages.push({
        actor: "evline",
        title: "EVLine",
        meta: "Ответ",
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 4,
        status,
      });
    } else if (status === "no_stock") {
      messages.push({
        actor: "supplier",
        title: supplierChatTitle(request),
        meta: "Нет поставки",
        text: comment || "Постачальник отметил, что по позиции нет поставки.",
        attachments,
        created_at: event.created_at,
        order: 5,
        status,
      });
    } else if (status === "problem" && (comment || hasAttachments)) {
      messages.push({
        actor: "supplier",
        title: supplierChatTitle(request),
        meta: "Проблема",
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 6,
        status,
      });
    } else if (["china_tracking", "china_warehouse"].includes(status) && (comment || plainText(event.tracking_number) || hasAttachments)) {
      messages.push({
        actor: "system",
        title: "Логистика",
        meta: status === "china_tracking" ? "Отправлено, ждём доставку" : "На складе в Китае",
        text: [plainText(event.tracking_number) ? `Трек: ${plainText(event.tracking_number)}` : "", comment].filter(Boolean).join("\n"),
        attachments,
        created_at: event.created_at,
        order: 7,
        status,
      });
    }
  }

  return messages.sort((a, b) => (dateMs(a.created_at) - dateMs(b.created_at)) || (a.order - b.order));
}

function renderChinaThread(bundle = {}) {
  const request = bundle.request || {};
  const messages = chinaChatMessages(bundle);
  const canReply = !["closed", "canceled"].includes(request.status);
  if (!messages.length && !canReply) return "";
  return `
    <div class="china-preorder-card__thread">
      <strong>Диалог по заказу</strong>
      ${messages.length ? `
        <div class="china-chat">
          ${messages.map((message) => `
          <article class="china-chat__message china-chat__message--${escapeHtml(message.actor)}">
            <div class="china-chat__bubble">
              <div class="china-chat__meta">
                <b>${escapeHtml(message.title)}</b>
                <span>${escapeHtml(message.meta)} · ${escapeHtml(shortDateTime(message.created_at))}</span>
              </div>
              ${message.text ? `<p>${escapeHtml(chatPrices(message.text,message.original||bundle.tracking_events?.find(v=>v.created_at===message.created_at)?.comment_cn))}</p>` : ""}
              ${message.actor==="evline"&&message.created_at<=request.supplier_seen?"<small>Прочитано</small>":""}
              ${message.actor==="supplier"&&/[一-鿿]/.test(message.text)?"<small>⚠ Перевод недоступен</small>":""}
              ${(()=>{const m=bundle.tracking_events?.find(v=>v.created_at===message.created_at);return m?.comment_cn&&m.comment_cn!==message.text?`<details><summary>中文</summary>${escapeHtml(m.comment_cn)}</details>`:""})()}
              ${renderChinaChatAttachments(message.attachments || [])}
              ${message.actor==='supplier'&&message.text?replyButton(chatPrices(message.text,message.original),{...request,quoteId:message.quoteId},message.code):''}
            </div>
          </article>
          `).join("")}
        </div>
      ` : `<p class="muted">Повідомлень ще немає.</p>`}
      ${canReply ? `
        <label>
          <span>Повідомлення · ${escapeHtml(request.supplier_name)} · ${escapeHtml(request.public_number)}</span>
          <textarea rows="2" placeholder="Повідомлення щодо цього запиту" data-china-reply-text></textarea>
        </label>
        <div class="china-preorder-card__thread-actions">
          ${chinaReplyFileButton()}
          <button class="admin-btn admin-btn--small" type="button" data-china-reply="${escapeHtml(request.id)}">Надіслати</button>
        </div>
      ` : ""}
    </div>
  `;
}

function renderChinaPreorderDetail(bundle = {}) {
  const request = bundle.request || {};
  const order = bundle.order || {};
  const quote = selectedSupplierQuote(bundle);
  const payment = bundle.payment || null;
  const link = supplierUrl(bundle.supplier_url || bundle.supplier_link);
  const receiptLink = payment?.receipt_telegram_file_id && request.access_token
    ? `/api/supplier/request/${encodeURIComponent(request.access_token)}/payment-receipt`
    : "";
  const trackingEvent = latestChinaLogisticsEvent(bundle);
  const canSendPayment = quote && !payment && !["closed", "canceled","no_stock"].includes(request.status);
  return `
    <div class="china-preorder-card" data-china-preorder="${escapeHtml(request.id)}">
      <div class="china-preorder-card__head">
        <div>
          <strong>${escapeHtml(request.public_number || request.id || "Запрос")}</strong>
          <span>${escapeHtml(chinaPreorderStage(bundle))} · ${escapeHtml(request.supplier_name || "поставщик")}</span>
        </div>
        ${supplierRequestBadge(request.status)}
      </div>
      <div class="china-preorder-card__grid">
        <div>
          <span>Замовлення CRM</span>
          <button class="admin-link-button" type="button" data-open-order="${escapeHtml(request.order_id)}">${escapeHtml(order.order_number || request.order_id || "-")}</button>
        </div>
        <div><span>Авто</span><strong>${escapeHtml(request.car || order.car || "-")}</strong></div>
        <div><span>Рік</span><strong>${escapeHtml(request.car_year || "-")}</strong></div>
        <div><span>VIN</span><strong class="orders-table__mono">${escapeHtml(request.vin || order.vin || "-")}</strong></div>
        <div class="wide"><span>Деталь</span><strong>${escapeHtml(request.item_name || order.item_name || "-")}</strong></div>
        <div><span>Кількість</span><strong>${Number(request.quantity || 1)}</strong></div>
        ${request.delivery_cost_cny !== null && request.delivery_cost_cny !== undefined ? `<div><span>Доставка</span><strong>${supplierAmount(request.delivery_cost_cny, "CNY")}</strong></div>` : ""}
      </div>
      ${supplierImageList(bundle.request_images || [])}
      ${request.received_at?`<small>Получено · ${shortDateTime(request.received_at)}</small>`:request.status==="sent"&&!request.sent_at?'<button type="button" class="admin-btn" data-hub-action="sent">Отметить передачу ссылки</button>':""}
      ${request.status==="no_stock"&&Number(payment?.paid_amount)>0?(request.resolution?`<p>${escapeHtml(request.resolution)} · ${escapeHtml(request.resolved_by)}</p>`:`
        <strong>Отказ после оплаты · ${supplierAmount(payment.paid_amount,payment.paid_currency)}</strong>
        <button class="admin-btn" data-hub-action="refund">Возврат получен</button><button class="admin-btn" data-hub-action="replacement">Замена получена</button>`):""}
      ${combinedReply(bundle.quotes,request)}
      ${renderChinaThread(bundle)}
      <div class="china-preorder-card__payment">
        <strong>Оплата</strong>
        ${payment ? `
          <div class="china-preorder-card__quote-line">
            ${supplierPaymentBadge(payment.status)}
            <span class="supplier-payment-amounts">${supplierPaymentAmountLines(payment)}</span>
            ${receiptLink ? `<a href="${escapeHtml(receiptLink)}" target="_blank" rel="noopener">відкрити квитанцію</a>` : `<span>квитанції ще немає</span>`}
          </div>
          ${renderSupplierPaymentNotice(payment)}
        ` : `<p class="muted">Запрос на оплату ещё не отправляли.</p>`}
      </div>
      ${trackingEvent ? `
        <div class="china-preorder-card__tracking">
          <strong>${escapeHtml(chinaPreorderStage(bundle))}</strong>
          ${trackingEvent.tracking_number ? `<span class="orders-table__mono">${escapeHtml(trackingEvent.tracking_number)}</span>` : ""}
          <small>Действий от менеджера сейчас не требуется. Просто ожидаем движение доставки.</small>
        </div>
      ` : ""}
      <div class="china-preorder-card__actions">
        <a class="admin-btn admin-btn--small" href="${escapeHtml(link)}" target="_blank" rel="noopener">Відкрити картку</a>
        <button class="admin-btn admin-btn--small" type="button" data-copy-supplier-link="${escapeHtml(link)}">Скопіювати посилання</button>
        ${canSendPayment ? `
          <select aria-label="Предложение к оплате" data-offer-for-payment>${bundle.quotes.filter(q=>q.id===quote.id||(!request.selected_quote_id&&q.status==="new"&&q.price_cny>0)).map(q=>`<option value="${escapeHtml(q.id)}">${escapeHtml(chinaQuoteChatText(q))}</option>`).join("")}</select>
          <button class="admin-btn admin-btn--primary admin-btn--small" type="button" data-china-send-payment="${escapeHtml(request.id)}" data-china-quote-id="${escapeHtml(quote.id)}">
            Оплата постачальнику
          </button>
        ` : ""}
        <button type="button" class="admin-btn" data-wechat>WeChat · копіювати</button>
        ${!payment&&!['closed','canceled'].includes(request.status)?`<details><summary>Ще</summary>
          <button type="button" class="admin-btn" data-archive-request>Скасувати зі збереженням історії</button>
        </details>`:''}
      </div>
    </div>
  `;
}

function groupRequests(root,rows){
  const groups=new Map();
  const list=root.querySelector('.china-request-list');
  for(const [index,b] of rows.entries()){
    const r=b.request,key=JSON.stringify([r.supplier_id,r.order_id]);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push({b,node:list.children[index]});
  }
  for(const [key,parts] of groups){
    if(parts.length<2)continue;
    const group=document.createElement('details');
    group.className='china-order-group';
    group.dataset.group=key;
    const first=parts[0].b;
    const quotes=parts.filter(p=>!['no_stock','canceled'].includes(p.b.request.status)).map(p=>selectedSupplierQuote(p.b)).filter(Boolean);
    const total=quotes.reduce((n,q)=>n+Math.round(q.price_cny*100),0)/100;
    const unread=parts.filter(p=>chinaSupplierHasUnread(p.b)).length;
    group.innerHTML=`<summary><b>${escapeHtml([first.order.order_number,first.request.car,first.request.supplier_name].filter(Boolean).join(' · '))}</b>
      ${unread?' · Нові відповіді '+unread:''}
      <small>З ціною ${quotes.length} із ${parts.length}${total?' · '+supplierAmount(total,'CNY'):''}</small>${conversion(total)}</summary>`;
    parts[0].node.before(group);
    for(const {node} of parts)group.append(node);
    group.open=expandedChina.has(key)||parts.some(({b})=>b.request.id===state.selectedChinaPreorderId);
    group.ontoggle=()=>{if(group.isConnected)group.open?expandedChina.add(key):expandedChina.delete(key)};
  }
  root.insertAdjacentHTML('afterbegin','<small data-cash-note></small>');
  showCash(api);
}
const expandedChina=new Set();
function renderChinaPreorders() {
  const root = document.querySelector("[data-china-preorders]");
  if (!root) return;
  const rows = state.chinaPreorders || [];
  if (!rows.length) {
    root.innerHTML = `<p class="muted china-preorders__empty">Активних запитів ще немає.</p>`;
    return;
  }

  root.innerHTML = `
    <div class="china-request-list">
      ${rows.map((bundle) => {
    const request = bundle.request || {};
    const order = bundle.order || {};
    const quote = selectedSupplierQuote(bundle);
    const payment = bundle.payment || null;
    const hasUnreadSupplier = chinaSupplierHasUnread(bundle);
    const needsSupplierAttention = chinaSupplierNeedsAttention(bundle);
    const logisticsEvent = latestChinaLogisticsEvent(bundle);
    const orderNumber = order.order_number || request.order_id || "-";
    const quoteLine = quote?.unit_cny!=null?chinaQuoteChatText(quote):quote
      ? `${supplierAmount(quote.price_cny, "CNY")}${quote.purchase_days ? ` · ${Number(quote.purchase_days)} дн.` : ""}${request.delivery_cost_cny !== null && request.delivery_cost_cny !== undefined ? ` · доставка ${supplierAmount(request.delivery_cost_cny, "CNY")}` : ""}`
      : "ответа нет";
    const paymentLine = request.status==="no_stock"&&payment?.paid_amount?chinaPreorderStage(bundle):payment
      ? `${supplierAmount(payment.requested_amount, payment.requested_currency)} · ${supplierPaymentStatusLabels[payment.status] || payment.status || "оплата"}`
      : "не отправляли";
    return `
      <article class="china-request-row china-request-row--status-${safeClass(request.status || "sent")} ${state.selectedChinaPreorderId === request.id ? "is-selected" : ""} ${needsSupplierAttention ? "has-supplier-attention" : ""} ${hasUnreadSupplier ? "has-unread-supplier" : ""} ${logisticsEvent ? "has-logistics-status" : ""}" data-china-preorder-row="${escapeHtml(request.id)}">
        <button class="china-request-row__summary" type="button" data-china-open-preorder="${escapeHtml(request.id)}" aria-label="Відкрити ${escapeHtml(request.public_number || request.id || "запрос")}">
          <span class="china-request-row__number">
            <strong>${escapeHtml(request.public_number || request.id || "Запрос")}</strong>
            <small>${escapeHtml(shortDateTime(request.created_at))}</small>
            ${hasUnreadSupplier ? `<b class="china-request-row__attention" data-china-unread-badge>Нова відповідь</b>` : needsSupplierAttention ? `<b class="china-request-row__attention china-request-row__attention--soft">Потребує дії</b>` : logisticsEvent ? `<b class="china-request-row__attention china-request-row__attention--logistics">Очікуємо доставку</b>` : ""}
          </span>
          <span>
            <small>Постачальник</small>
            <strong>${escapeHtml(request.supplier_name || "поставщик")}</strong>
          </span>
          <span>
            <small>Замовлення CRM</small>
            <strong>${escapeHtml(orderNumber)}</strong>
          </span>
          <span>
            <small>Авто / VIN</small>
            <strong>${escapeHtml(request.car || order.car || "-")}</strong>
            ${request.vin || order.vin ? `<em class="orders-table__mono">${escapeHtml(request.vin || order.vin)}</em>` : ""}
          </span>
          <span>
            <small>Деталь</small>
            <strong>${escapeHtml(request.item_name || order.item_name || "-")}</strong>
          </span>
          <span>
            <small>Пропозиція</small>
            <strong>${escapeHtml(chatPrices(quoteLine))}</strong>${conversion(quote?.price_cny)}
          </span>
          <span>
            <small>Оплата постачальнику</small>
            <strong>${escapeHtml(paymentLine)}</strong>
          </span>
          <span class="china-request-row__status">
            ${supplierRequestBadge(request.status)}
          </span>
        </button>

      </article>
    `;
  }).join("")}
    </div>
  `;
  groupRequests(root,rows);
  if (state.selectedChinaPreorderId) renderChinaPreorderPanel();
}

function renderSupplierTrackingEvents(events = []) {
  if (!events.length) return `<p class="muted">Китайський трек і статуси ще не вносилися.</p>`;
  return `
    <ol class="event-list supplier-tracking-events">
      ${events.map((event) => `
        <li>
          <strong>${escapeHtml(supplierRequestStatusLabels[event.status] || event.status || "Статус")}</strong>
          <span>${escapeHtml(shortDateTime(event.created_at))}${event.tracking_number ? ` · ${escapeHtml(event.tracking_number)}` : ""}</span>
          ${event.comment_cn ? `<p lang="zh-CN">${escapeHtml(chatPrices(event.comment_cn))}</p>` : ""}
          ${event.comment_translated ? `<p>${escapeHtml(chatPrices(event.comment_translated,event.comment_cn))}</p>` : ""}
        </li>
      `).join("")}
    </ol>
  `;
}

function renderSupplierQuoteCard(quote, request) {
  const selected = quote.status === "selected";
  const rejected = quote.status === "rejected";
  const canSelect = quote.status === "new" && quote.availability !== "no_stock" && Number(quote.price_cny || 0) > 0 && !["canceled", "closed"].includes(request.status);
  return `
    <article class="supplier-quote-card ${selected ? "supplier-quote-card--selected" : ""} ${rejected ? "supplier-quote-card--rejected" : ""}">
      <div class="supplier-quote-card__head">
        <div>
          <strong>${escapeHtml(supplierQuoteTypeLabels[quote.quote_type] || quote.quote_type || "Original")}</strong>
          <span>${escapeHtml(supplierAvailabilityLabels[quote.availability] || quote.availability || "-")} · ${escapeHtml(shortDateTime(quote.created_at))}</span>
        </div>
        <b>${supplierAmount(quote.price_cny, "CNY")}</b>
      </div>
      <div class="supplier-quote-card__meta">
        ${quote.part_number ? `<span>№ ${escapeHtml(quote.part_number)}</span>` : ""}
        ${quote.quantity ? `<span>К-сть: ${Number(quote.quantity)}</span>` : ""}
        ${quote.purchase_days ? `<span>Викуп: ${Number(quote.purchase_days)} дн.</span>` : ""}
        ${quote.china_delivery_days ? `<span>Китай: ${Number(quote.china_delivery_days)} дн.</span>` : ""}
        ${supplierDeliveryCostLine(request.delivery_cost_cny)}
        <span>${escapeHtml({ new: "Нова пропозиція", selected: "Обрано", rejected: "Відхилено" }[quote.status] || quote.status || "Нова пропозиція")}</span>
      </div>
      ${quote.comment_cn ? `<p lang="zh-CN">${escapeHtml(chatPrices(quote.comment_cn))}</p>` : ""}
      ${quote.comment_translated ? `<p>${escapeHtml(chatPrices(quote.comment_translated,quote.comment_cn))}</p>` : ""}
      ${supplierImageList(quote.images || [])}
      ${selected ? `<strong class="supplier-quote-card__selected">Обрано для роботи</strong>` : canSelect ? `
        <button class="admin-btn admin-btn--small" type="button" data-select-supplier-quote="${escapeHtml(quote.id)}" data-supplier-request-id="${escapeHtml(quote.supplier_request_id)}">
          Відправити на оплату
        </button>
      ` : `<span class="muted">Цей варіант не можна обрати.</span>`}
    </article>
  `;
}

function renderSupplierRequests(order) {
  const rows = state.selectedSupplierRequests || [];
  return `
    <section class="supplier-requests wide">
      <div class="editor-band editor-band--request supplier-requests__intro">
      <div class="supplier-requests__head">
        <div>
          <strong>Запити постачальникам</strong>

        </div>
      </div>

      <div class="supplier-request-card__actions">
        <button class="admin-btn admin-btn--primary" type="button" data-order-to-china="${escapeHtml(order.id)}">Запросити пропозицію</button>
        <button class="admin-btn" type="button" data-open-supplier-payment>Оплата постачальнику</button>
      </div>
      </div>

      ${rows.length ? `
        <div class="supplier-requests__list">
          ${rows.map((bundle) => {
            const request = bundle.request || {};
            const link = supplierUrl(bundle.supplier_url || bundle.supplier_link);
            const dashboardLink = supplierUrl(bundle.dashboard_url || bundle.dashboard_link);
            return `
              <article class="supplier-request-card" data-supplier-request-card="${escapeHtml(request.id)}">
                <div class="supplier-request-card__head">
                  <div>
                    <strong>${textOrDash(request.public_number || request.id)}</strong>
                    ${supplierRequestBadge(request.status)}
                    <span>${textOrDash(request.supplier_name)} · ${escapeHtml(shortDateTime(request.created_at))}</span>
                  </div>
                  <a class="admin-btn admin-btn--small" href="${escapeHtml(link)}" target="_blank" rel="noopener">Відкрити CN</a>
                </div>
                <div class="supplier-request-card__body">
                  <div class="supplier-request-card__info">
                    <span>Авто: <b>${textOrDash(request.car)}</b></span>
                    <span>VIN: <b class="orders-table__mono">${textOrDash(request.vin)}</b></span>
                    <span>Позиція: <b>${textOrDash(request.item_name)}</b></span>
                    <span>К-сть: <b>${Number(request.quantity || 1)}</b></span>
                  </div>
                  ${supplierImageList(bundle.request_images || [])}
                  <label class="supplier-link-field">
                    Посилання для постачальника
                    <input value="${escapeHtml(link)}" readonly>
                  </label>
                  <div class="supplier-request-card__actions">
                    <button class="admin-btn admin-btn--small" type="button" data-copy-supplier-link="${escapeHtml(link)}">Скопіювати посилання</button>
                    ${dashboardLink ? `<button class="admin-btn admin-btn--small" type="button" data-copy-supplier-link="${escapeHtml(dashboardLink)}">Скопіювати список</button>` : ""}
                  </div>
                </div>
                <div class="supplier-request-card__quotes">
                  <strong>Пропозиції</strong>
                  ${bundle.quotes?.length
                    ? bundle.quotes.map((quote) => renderSupplierQuoteCard(quote, request)).join("")
                    : `<p class="muted">Постачальник ще не відповів.</p>`}
                </div>
                <details class="supplier-request-card__events">
                  <summary>Китайський трек і події</summary>
                  ${renderSupplierTrackingEvents(bundle.tracking_events || [])}
                </details>
              </article>
            `;
          }).join("")}
        </div>
      ` : `<p class="muted supplier-requests__empty">Запитів постачальникам ще немає.</p>`}
    </section>
  `;
}

function allocationControls(p,rows){
  if(!p.supplier_request_id||p.receipt_count!==1||!(Number(p.paid_amount)>Number(p.requested_amount)))return '';
  const others=rows.filter(o=>o.id!==p.id&&o.supplier_request_id&&o.status==='requested'&&!Number(o.paid_amount)&&o.supplier_name===p.supplier_name&&o.requested_currency===p.paid_currency);
  if(!others.length)return '';
  return `<details class="allocation"><summary>Розподілити квитанцію · ${supplierAmount(p.paid_amount,p.paid_currency)}</summary>
  <strong>${escapeHtml(p.supplier_name)} · ${escapeHtml(p.payment_number)} · ${supplierAmount(p.requested_amount,p.requested_currency)}</strong>
  ${others.map(o=>`<label><input type="checkbox" value="${escapeHtml(o.id)}" data-cost="${Number(o.requested_amount)}"> ${escapeHtml(o.payment_number)} · ${supplierAmount(o.requested_amount,o.requested_currency)}</label>`).join('')}
  <button type="button" class="admin-btn" data-allocate>Розподілити оплату</button></details>`;
}
function renderSupplierPayments(order) {
  const rows = state.selectedSupplierPayments || [];
  const active=rows.filter(p=>p.status!=='canceled');
  const requestedPlaceholder = order.type === "byd" ? "VDS / програмування" : "постачальник / Taobao / склад";
  return `
    <section class="supplier-payments wide">
      <div class="editor-band editor-band--request">
      <div class="supplier-payments__head">
        <div>
          <strong>Оплата постачальнику</strong>

        </div>
      </div>

      <div class="supplier-payments__create" data-supplier-payment-create>
        <label>
          Постачальник
          <select data-supplier-payment-input="supplier_name" data-supplier-payment-supplier>
            ${supplierDirectoryOptions()}
          </select>
        </label>
        <label data-supplier-payment-custom hidden>
          Інший постачальник
          <input data-supplier-payment-input="supplier_name_custom" placeholder="${escapeHtml(requestedPlaceholder)}">
        </label>
        <label>
          Сума
          <input data-supplier-payment-input="requested_amount" type="number" step="0.01" min="0" placeholder="1000">
        </label>
        <label>
          Валюта
          <select data-supplier-payment-input="requested_currency">
            <option value="CNY">CNY</option>
            <option value="USD">USD</option>
            <option value="UAH">UAH</option>
          </select>
        </label>
        <label class="wide">
          Коментар до оплати, необов'язково
          <textarea data-supplier-payment-input="notes" rows="2"></textarea>
        </label>
        <button class="admin-btn admin-btn--primary wide" type="button" data-create-supplier-payment="${escapeHtml(order.id)}">
          Надіслати запит на оплату в Telegram
        </button>
      </div>
      </div>

      ${rows.length ? `
        <p><b>Клієнт · ${escapeHtml(paymentLabels[order.payment_status]||"—")}</b> &nbsp; Постачальнику оплачено ${active.filter(p=>p.status==="paid").length} із ${active.length}</p>
        <div class="supplier-payments__list">
          ${rows.map((payment) => `
            <article class="supplier-payment-card" data-supplier-payment-card="${escapeHtml(payment.id)}">
              ${allocationControls(payment,rows)}
              <div class="supplier-payment-card__main">
                <div>
                  <strong>${textOrDash(payment.payment_number || payment.id)}</strong>
                  ${supplierPaymentBadge(payment.status)}
                  <span>${escapeHtml(shortDateTime(payment.created_at))}</span>
                </div>
                <div>
                  <span class="supplier-payment-amounts">${supplierPaymentAmountLines(payment)}</span>
                  <span>${payment.supplier_name ? escapeHtml(payment.supplier_name) : "постачальник не вказаний"}</span>
                </div>
              </div>
              <button class="admin-btn admin-btn--small" type="button" data-sd-payment-open="${escapeHtml(payment.id)}">${documentIcon('FileText')} Документи постачальника</button>
              <details class="order-editor__details"><summary>Квитанції та розпізнавання${Number(payment.receipt_count || 0) ? ` · ${Number(payment.receipt_count)}` : ""}</summary>
              <div class="supplier-receipt-links">${supplierReceiptLinks(payment)}</div>
              <div class="supplier-payment-card__telegram">
                <span>Запит: ${payment.request_message_id ? `msg ${escapeHtml(payment.request_message_id)}` : "не відправлено"}</span>
                <span>Скрин: ${payment.receipt_message_id ? `msg ${escapeHtml(payment.receipt_message_id)}` : "ще немає"}${Number(payment.receipt_count || 0) > 1 ? ` · ${Number(payment.receipt_count || 0)} шт.` : ""}</span>
                ${payment.matched_by ? `<span>Збіг: ${escapeHtml(payment.matched_by)} · ${escapeHtml(payment.match_confidence || "-")}</span>` : ""}
              </div>
              </details>
              <details class="order-editor__details"><summary>Виправити оплату</summary>
              <div class="supplier-payment-card__edit">
                <label>
                  Статус
                  <select data-supplier-payment-field="status">
                    ${Object.entries(supplierPaymentStatusLabels).map(([value, label]) => `<option value="${value}" ${payment.status === value ? "selected" : ""}>${label}</option>`).join("")}
                  </select>
                </label>
                <label>
                  Постачальнику
                  <input data-supplier-payment-field="paid_amount" type="number" step="0.01" min="0" value="${Number(payment.paid_amount || 0)}">
                </label>
                <label>
                  Комісія
                  <input data-supplier-payment-field="commission_amount" type="number" step="0.01" min="0" value="${Number(payment.commission_amount || 0)}">
                </label>
                <label>
                  Валюта
                  <select data-supplier-payment-field="paid_currency">
                    ${["CNY", "USD", "UAH"].map((currency) => `<option value="${currency}" ${(payment.paid_currency || payment.requested_currency || "CNY") === currency ? "selected" : ""}>${currency}</option>`).join("")}
                  </select>
                </label>
                <label class="wide">
                  Коментар
                  <textarea data-supplier-payment-field="notes" rows="2">${escapeHtml(payment.notes || "")}</textarea>
                </label>
                <button class="admin-btn admin-btn--small wide" type="button" data-update-supplier-payment="${escapeHtml(payment.id)}">
                  Оновити оплату
                </button>
              </div>
              </details>
              ${Number(payment.paid_amount || 0) > 0 ? `
                ${renderSupplierPaymentNotice(payment) || `<p class="supplier-payment-card__summary">Сплачено: ${supplierAmount(payment.paid_amount, payment.paid_currency)}</p>`}
              ` : `<p class="muted">Очікуємо квитанцію.</p>`}
            </article>
          `).join("")}
        </div>
      ` : `<p class="muted supplier-payments__empty">Запитів на оплату постачальнику ще немає.</p>`}
    </section>
  `;
}

function renderOrders() {
  orderPaymentPicker.reset();
  const root = document.querySelector("[data-orders]");
  if (!root) return;
  root.innerHTML = state.orders.length
    ? state.orders
        .map((order) => {
          const duplicate = state.orders.find((other) => other.id !== order.id && String(order.customer_phone || "").replace(/\D/g, "").slice(-9).length === 9 && String(other.customer_phone || "").replace(/\D/g, "").slice(-9) === String(order.customer_phone).replace(/\D/g, "").slice(-9) && String(other.vin || "").trim().toUpperCase() === String(order.vin || "").trim().toUpperCase() && plainText(other.item_name || other.service_name || other.request_text).toLowerCase() === plainText(order.item_name || order.service_name || order.request_text).toLowerCase() && Math.abs(Date.parse(order.created_at) - Date.parse(other.created_at)) < 86400000);
          const request = order.item_name || order.service_name || order.request_text || "";
          const customerName = plainText(order.customer_name);
          const carName = plainText(order.car);
          const deliveryMode = shippingModeLabels[order.shipping_mode] || "";
          const deliveryLine = deliveryMode && Number(order.delivery_cost_uah) > 0 ? `${deliveryMode} · ${money.format(order.delivery_cost_uah)}` : "";
          const publicNumber = order.order_number || "без номера";
          const trackingStatus = order.tracking_status_text
            ? `${order.tracking_status_text}${order.tracking_status_location ? ` · ${order.tracking_status_location}` : ""}`
            : "";
          const nextAction = order.next_action_at ? `Далі: ${shortDate(order.next_action_at)}` : "";
          const trackMain = order.tracking_carrier || order.tracking_number || trackingStatus || deliveryLine;
          const trackCell = trackMain
            ? `${textOrDash(trackMain)}${order.tracking_carrier ? mutedLine(order.tracking_number, "orders-table__mono") : ""}${trackMain !== trackingStatus ? mutedLine(trackingStatus) : ""}${trackMain !== deliveryLine ? mutedLine(deliveryLine) : ""}`
            : "";
          return `
            <tr data-order-id="${escapeHtml(order.id)}">
              <td class="orders-table__number-cell" data-label="№ / дата"><strong class="order-number">${textOrDash(publicNumber)}</strong><span class="orders-table__date">${escapeHtml(shortDateTime(order.created_at))}</span>${orderTypePill(order.type)}${duplicate ? `<button class="order-duplicate" type="button" data-open-order="${escapeHtml(duplicate.id)}" title="Переглянути можливий дубль">Схоже на ${escapeHtml(duplicate.order_number)}</button>` : ""}</td>
              <td data-label="Клієнт">${customerName ? `<strong class="orders-table__primary">${escapeHtml(customerName)}</strong>` : ""}${contactLine(order)}<button class="orders-table__documents" type="button" data-order-supplier-documents="${escapeHtml(order.id)}" hidden title="Документи постачальника" aria-label="Документи постачальника">${documentIcon('FileText')}<span></span></button></td>
              <td class="orders-table__request-cell" data-label="Авто / запит">${carName ? `<strong class="orders-table__primary">${escapeHtml(carName)}</strong>` : ""}${mutedLine(order.vin, "orders-table__mono")}${mutedLine(request, "orders-table__request")}</td>
              <td data-label="Статус">${badge(order.status || "new", true)}${mutedLine(nextAction)}</td>
              <td data-label="Сума">${moneyCell(order)}</td>
              <td class="orders-table__track-cell" data-label="Трек">${trackCell}</td>
              <td data-label="Дії">
                <div class="orders-table__actions">
                  <div class="orders-table__primary-stack">
                  <button class="admin-btn admin-btn--icon orders-table__open" type="button" data-open-order="${escapeHtml(order.id)}" aria-label="Відкрити картку ${escapeHtml(publicNumber)}" title="Відкрити картку">
                    <span aria-hidden="true">✎</span>
                  </button>
                  ${order.status!=='canceled'?orderPaymentButton(order.id,publicNumber,order.has_bank_payment):''}
                  </div>
                  <div class="orders-table__china-stack">
                    ${order.type === "parts" ? `<button class="admin-btn admin-btn--small orders-table__china" type="button" data-order-to-china="${escapeHtml(order.id)}" aria-label="Запит у Китай для ${escapeHtml(publicNumber)}" title="Запит у Китай">
                      В Китай
                    </button>` : ""}

                  </div>
                </div>
              </td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="7" class="muted">Замовлень за обраними фільтрами немає.</td></tr>`;
  highlightSelectedOrder();
  for (const order of state.orders) setSupplierDocumentCount(order.id,Number(order.supplier_document_count || 0));
}

function setSupplierDocumentCount(id,count) {
  const order=state.orders.find(order=>order.id===id);
  if (order) order.supplier_document_count=count;
  const button=document.querySelector(`[data-order-supplier-documents="${CSS.escape(id)}"]`);
  if (!button) return;
  button.hidden=!count;
  button.querySelector('span').textContent=String(count);
}

function updateOrderDetailSubtitle(order) {
  const node = document.querySelector("[data-order-detail-subtitle]");
  if (!node) return;
  if (!order) {
    node.textContent = "Оберіть замовлення в таблиці.";
    return;
  }
  const publicNumber = order.order_number || "без номера";
  const request = order.item_name || order.service_name || order.car || order.customer_phone || "";
  node.textContent = `${publicNumber}${request ? ` · ${request}` : ""}`;
}

function setOrderDetailOpen(open) {
  const panel = document.querySelector("[data-order-detail-panel]");
  document.body.classList.toggle("order-detail-open", Boolean(open));
  if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
}

function highlightSelectedOrder() {
  const selectedId = state.selectedOrder?.id || "";
  document.querySelectorAll("[data-order-id]").forEach((row) => {
    row.classList.toggle("orders-table__row--selected", row.dataset.orderId === selectedId);
  });
}

function closeOrderDetail(options = {}) {
  if (!options.force && !allowDiscardOrder()) return false;
  setOrderDetailOpen(false);
  shippingClassifier.cancel("order");
  if (options.clearSelection) {
    state.selectedOrder = null;
    state.orderEditorTab = "main";
    state.selectedEvents = [];
    state.selectedNotifications = [];
    state.selectedTrackingEvents = [];
    state.selectedSupplierPayments = [];
    state.selectedSupplierRequests = [];
    renderOrderEditor(null);
    highlightSelectedOrder();
  }
  return true;
}

function setMarketLookupOpen(open) {
  const panel = document.querySelector("[data-market-lookup-panel]");
  document.body.classList.toggle("market-lookup-open", Boolean(open));
  if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
}

function closeMarketLookup() {
  shippingClassifier.cancel("lookup");
  setMarketLookupOpen(false);
}

function setChinaRequestPanelOpen(open) {
  const panel = document.querySelector("[data-china-request-panel]");
  document.body.classList.toggle("china-request-open", Boolean(open));
  if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
}

function updateChinaRequestSubtitle(order = null) {
  const node = document.querySelector("[data-china-request-subtitle]");
  if (!node) return;
  node.textContent = order?.id
    ? `${order.order_number || order.id}${order.item_name || order.service_name || order.car ? ` · ${order.item_name || order.service_name || order.car}` : ""}`
    : "Запит пропозиції постачальнику.";
}

function resetChinaPreorderForm(order = null) {
  const form = document.querySelector("[data-china-preorder-form]");
  if (!form) return;
  form.reset();
  const search = form.querySelector("[data-china-order-search]");
  if (search) { search.readOnly = Boolean(order); search.value = ""; search.setCustomValidity(""); }
  renderChinaOrderOptions(state.orders);
  clearChinaPhoto(form);
  hideChinaCreatedLink(form);
  const customSupplier = document.querySelector("[data-china-custom-supplier]");
  if (customSupplier) customSupplier.hidden = true;
  if (order) fillChinaPreorderFormFromOrder(form, order);
  updateChinaRequestSubtitle(order);
}

function openChinaRequestPanel(order = null) {
  setChinaPreorderPanelOpen(false);
  state.chinaOrderContext = order?.id ? {
    orderId: order.id,
    orderNumber: order.order_number || order.id,
  } : null;
  resetChinaPreorderForm(order);
  setChinaRequestPanelOpen(true);
  document.querySelector("[data-china-preorder-form] [name='supplier_name']")?.focus();
}

function selectedChinaPreorderBundle() {
  const id = state.selectedChinaPreorderId || "";
  return (state.chinaPreorders || []).find((bundle) => bundle.request?.id === id) || null;
}

function setChinaPreorderPanelOpen(open, requestId = "") {
  const panel = document.querySelector("[data-china-preorder-panel]");
  if (open) setChinaRequestPanelOpen(false);
  if (open && requestId) state.selectedChinaPreorderId = requestId;
  if (!open) state.selectedChinaPreorderId = null;
  document.body.classList.toggle("china-preorder-open", Boolean(open));
  if (panel) panel.setAttribute("aria-hidden", open ? "false" : "true");
  renderChinaPreorderPanel();
  document.querySelectorAll("[data-china-preorder-row]").forEach((row) => {
    row.classList.toggle("is-selected", Boolean(open) && row.dataset.chinaPreorderRow === state.selectedChinaPreorderId);
  });
}

const chinaDrafts=new Map();
function renderChinaPreorderPanel() {
  const body = document.querySelector("[data-china-preorder-detail]");
  const title = document.querySelector("[data-china-preorder-title]");
  const subtitle = document.querySelector("[data-china-preorder-subtitle]");
  if (!body) return;
  const old=body.querySelector('[data-china-preorder]');
  if(old){
    const field=old.querySelector('[data-china-reply-text]'),file=old.querySelector('input[type=file]');
    if(field?.value||file?.files.length)chinaDrafts.set(old.dataset.chinaPreorder,{value:field?.value||'',file:file?.files[0]});
    else chinaDrafts.delete(old.dataset.chinaPreorder);
  }
  const bundle = selectedChinaPreorderBundle();
  if (!bundle) {
    body.innerHTML = `<p class="muted">Оберіть запит у списку.</p>`;
    if (title) title.textContent = "Карточка запроса";
    if (subtitle) subtitle.textContent = "Оберіть запит у списку.";
    return;
  }
  const request = bundle.request || {};
  const order = bundle.order || {};
  if (title) title.textContent = request.public_number || "Карточка запроса";
  if (subtitle) {
    subtitle.textContent = `${request.supplier_name || "поставщик"}${order.order_number || request.order_id ? ` · ${order.order_number || request.order_id}` : ""}`;
  }
  body.innerHTML = renderChinaPreorderDetail(bundle);
  const price=selectedSupplierQuote(bundle)?.price_cny;
  if(price){
    body.insertAdjacentHTML('afterbegin',`<b>${supplierAmount(price)}${conversion(price)}</b><small data-cash-note></small>`);
    showCash(api);
  }
  const draft=chinaDrafts.get(request.id), field=body.querySelector('[data-china-reply-text]');
  if(draft&&field){
    field.value=draft.value;
    const file=body.querySelector('input[type=file]');
    if(file&&draft.file){const dt=new DataTransfer();dt.items.add(draft.file);file.files=dt.files;file.dispatchEvent(new Event('change',{bubbles:true}))}
  }
  const last=bundle.tracking_events?.find(e=>["quoted","needs_info","no_stock","problem","china_tracking","china_warehouse"].includes(e.status));
  if(last&&last.created_at>(request.manager_seen||"")&&body.getClientRects().length){
    hubPost({id:request.supplier_id,action:"read",thread:request.id,seen:last.created_at}).catch(()=>{});
  }
}

function activeOrderEditorTab() {
  return orderEditorTabs.has(state.orderEditorTab) ? state.orderEditorTab : "main";
}

function setOrderEditorTab(tab) {
  state.orderEditorTab = orderEditorTabs.has(tab) ? tab : "main";
  const active = activeOrderEditorTab();
  document.querySelectorAll("[data-order-tab]").forEach((button) => {
    const selected = button.dataset.orderTab === active;
    button.classList.toggle("is-active", selected);
    button.setAttribute("aria-selected", selected ? "true" : "false");
  });
  document.querySelectorAll("[data-order-pane]").forEach((pane) => {
    const selected = pane.dataset.orderPane === active;
    pane.classList.toggle("is-active", selected);
    pane.hidden = !selected;
  });
  updateOrderSaveState();
  if (active === "market" && state.selectedOrder?.id) {
    loadMarketResearch(state.selectedOrder.id, { refreshIfNeeded: true }).catch((error) => {
      console.warn("market research", error);
    });
  }
}

function marketDraft(order) {
  if (!order?.id) return { query: "", partNumber: "", car: "" };
  if (!state.marketResearchDrafts[order.id]) {
    const summary = state.marketResearchByOrder[order.id]?.summary?.items?.[0];
    state.marketResearchDrafts[order.id] = {
      query: order.item_name || order.service_name || "",
      partNumber: summary?.part_numbers?.[0] || "",
      car: summary?.car || order.car || "",
    };
  }
  return state.marketResearchDrafts[order.id];
}

function marketConfidenceLabel(value) {
  return {
    high: "Висока точність",
    medium: "Середня точність",
    low: "Попередній орієнтир",
  }[value] || "Попередній орієнтир";
}

function marketLeadTime(offer) {
  const from = Number(offer.lead_time_min || 0);
  const to = Number(offer.lead_time_max || 0);
  if (from && to && from !== to) return `${from}–${to} днів`;
  if (from) return `${from} днів`;
  return "";
}

function filteredMarketOffers(data, itemKey) {
  return filterMarketOffers((data?.offers || []).filter((offer) => offer.item_key === itemKey), state.marketResearchFilters);
}

function marketFilterButton(group, value, label) {
  const active = state.marketResearchFilters[group] === value;
  return `<button class="market-filter ${active ? "is-active" : ""}" type="button" data-market-filter-group="${escapeHtml(group)}" data-market-filter-value="${escapeHtml(value)}" aria-pressed="${active ? "true" : "false"}">${escapeHtml(label)}</button>`;
}

function renderMarketOffer(offer) {
  const matchLabel = { exact: "Підтверджено", probable: "Потрібна перевірка" }[offer.match_type] || "Потрібна перевірка";
  const offerKey = escapeHtml(JSON.stringify([offer.item_key, offer.source_key, offer.product_url]));
  const partType = marketPartTypeLabels[offer.part_type] || marketPartTypeLabels.unknown;
  const availability = marketAvailabilityLabels[offer.availability] || marketAvailabilityLabels.unknown;
  return `
    <article class="market-offer market-offer--${escapeHtml(offer.match_type)}" data-market-offer-key="${offerKey}">
      <div class="market-offer__seller">
        <a href="${escapeHtml(offer.product_url || offer.source_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(offer.source_name)}</a>
        <span class="market-chip market-chip--${escapeHtml(offer.match_type)}">${matchLabel}</span>
      </div>
      <div class="market-offer__product">
        <strong>${escapeHtml(offer.title)}</strong>
        ${offer.part_number ? `<span class="orders-table__mono">${escapeHtml(offer.part_number)}</span>` : ""}
        <small class="market-offer__reason">${escapeHtml(offer.match_reason || (offer.match_type === "exact" ? "Артикул підтверджено" : "Перевірте застосування"))}</small>
        ${offer.ai_review ? `<details class="market-evidence"><summary>Що перевірити</summary><span>Запит: ${escapeHtml(offer.ai_review.request_quote)}</span><span>Товар: ${escapeHtml(offer.ai_review.product_quote)}</span></details>` : ""}
      </div>
      <strong class="market-offer__price">${offer.price_uah > 0 ? money.format(Number(offer.price_uah)) : offer.original_price && offer.currency !== "unknown" ? `${Number(offer.original_price).toLocaleString("uk-UA")} ${escapeHtml(offer.currency)}` : "Ціну уточнити"}</strong>
      <div class="market-offer__terms">
        <span>${escapeHtml(availability)}</span>
        ${offer.availability_conflict ? `<small title="${escapeHtml(offer.availability_evidence?.visible || '')}">Суперечливі дані продавця</small>` : ""}
        ${marketLeadTime(offer) ? `<small>${offer.availability_conflict ? "На сторінці: " : ""}${escapeHtml(marketLeadTime(offer))}</small>` : ""}
      </div>
      <span class="market-chip market-chip--neutral">${escapeHtml(partType)}</span>
      <div class="market-offer__feedback">
        ${offer.feedback?.rejected ? `<button type="button" class="admin-btn admin-btn--small" data-market-feedback-undo>Скасувати позначку</button>` : `<details><summary>Не та деталь</summary><div class="market-feedback-controls"><select aria-label="Причина відхилення" data-market-feedback-reason><option value="component">Інша деталь</option><option value="model">Інша модель</option><option value="side">Інша сторона</option><option value="equipment">Інша комплектація</option><option value="price">Некоректна ціна</option><option value="other">Не підходить</option></select><button class="admin-btn admin-btn--small" type="button" data-market-feedback-save>Відхилити</button></div></details>`}
        <span role="status" class="market-feedback-status"></span>
      </div>
    </article>
  `;
}

function renderMarketFeedbackUndo(item, data) {
  const offerKey = state.marketFeedbackUndo[data?.run?.id];
  const rejected = offerKey && data.offers?.some((offer) => offer.item_key === item.key && offer.feedback?.rejected && JSON.stringify([offer.item_key, offer.source_key, offer.product_url]) === offerKey);
  if (!rejected) return "";
  return `<div class="market-feedback-notice" data-market-offer-key="${escapeHtml(offerKey)}"><span role="status">Пропозицію приховано.</span><button class="admin-btn admin-btn--small" type="button" data-market-feedback-undo>Скасувати</button><span role="status" class="market-feedback-status"></span></div>`;
}

function renderMarketSummaryItem(item, data) {
  if (!canSearchMarketItem(item)) return `<section class="market-item"><h3>${escapeHtml(item.label)}</h3><p class="market-note market-note--caution">Уточніть модель авто або артикул. Ціни деталей для різних автомобілів не порівнюємо.</p></section>`;
  const offers = filteredMarketOffers(data, item.key).filter((offer) => ["exact", "probable"].includes(offer.match_type) && !offer.feedback?.rejected);
  const summary = summarizeMarketItem(item, offers);
  const exact = offers.filter((offer) => offer.match_type === "exact");
  const similar = offers.filter((offer) => offer.match_type === "probable");
  return `
    <section class="market-item">
      <div class="market-item__head">
        <div>
          <span class="market-item__eyebrow">Позиція</span>
          <h3>${escapeHtml(item.label)}</h3>
          ${item.part_numbers?.length ? `<p>Артикул: ${escapeHtml(item.part_numbers.join(", "))}</p>` : ""}
        </div>
        <div class="market-trust-counts" aria-label="Групи відповідності"><span class="market-chip market-chip--exact">Підтверджені: ${exact.length}</span><span class="market-chip market-chip--probable">Перевірити: ${similar.length}</span></div>
      </div>
      ${!hasMarketIdentity(item) ? `<p class="market-note market-note--caution">Пошук за маркою ${escapeHtml(item.car)}. Модель не підтверджено: перевірте застосування кожної деталі.</p>` : ""}
      ${renderMarketFeedbackUndo(item, data)}
      ${summary.groups.map((group) => `
        <div class="market-price-group">
          <div><span>${escapeHtml(marketGroupLabel(group))}</span>
          <strong>${money.format(group.median_uah)}</strong><small>${group.offer_count > 1 ? "Медіана" : "Одна пропозиція"} · продавців: ${group.seller_count}</small></div>
          <div><span>Діапазон</span><strong>${money.format(group.min_uah)} – ${money.format(group.max_uah)}</strong>
          <details><summary>Середня ціна</summary>${money.format(group.average_uah)}</details></div>
        </div>`).join("")}
      ${!hasMarketIdentity(item) ? '' : !exact.length ? `<p class="market-note market-note--caution">${offers.length ? "Є лише схожі товари. Уточніть артикул: їхні ціни не об'єднуємо в ринковий орієнтир." : "За цими фільтрами точних пропозицій немає."}</p>` : `<p class="market-note">Збіг артикула не підтверджує комплектацію та актуальність наявності. Перевірте у продавця.</p>`}
      ${exact.length ? `<div class="market-trust-group market-trust-group--exact"><h4>Підтверджені збіги <span>${exact.length}</span></h4><div class="market-offers">${exact.slice(0, 5).map(renderMarketOffer).join("")}</div>${exact.length > 5 ? `<details class="market-more"><summary>Ще пропозиції: ${exact.length - 5}</summary>${exact.slice(5).map(renderMarketOffer).join("")}</details>` : ""}</div>` : ""}
      ${similar.length ? `<details class="market-trust-group market-trust-group--probable" ${exact.length ? "" : "open"}><summary>Потрібна перевірка <span>${similar.length}</span></summary><p class="market-group-note">Не враховано в ціновому орієнтирі.</p>${similar.slice(0, 5).map(renderMarketOffer).join("")}${similar.length > 5 ? `<details class="market-more"><summary>Ще пропозиції: ${similar.length - 5}</summary>${similar.slice(5).map(renderMarketOffer).join("")}</details>` : ""}</details>` : ""}
    </section>
  `;
}

function renderMarketSources(data) {
  const sources = data?.sources || [];
  if (!sources.length) return "";
  const successful = sources.filter((source) => ["ok", "empty"].includes(source.status)).length;
  const uniqueSources = new Set(sources.map((source) => source.key)).size;
  return `
    <details class="market-sources">
      <summary>Перевірені джерела: ${successful}/${sources.length}${uniqueSources !== sources.length ? ` (${uniqueSources} магазинів)` : ""}</summary>
      <div class="market-sources__list">
        ${sources.map((source) => `
          <a href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" class="market-source market-source--${escapeHtml(source.status)}">
            <strong>${escapeHtml(source.name)}</strong>
            <span>${source.status === "ok" ? `кандидатів: ${Number(source.count || 0)}` : { empty: "Нічого не знайдено", partial: "Картку не вдалося перевірити", unreadable: "Не вдалося прочитати товари", failed: "Джерело недоступне" }[source.status] || "Не вдалося перевірити"}</span>
          </a>
        `).join("")}
      </div>
    </details>
  `;
}

function marketSummaryText(data) {
  const lines = ["Орієнтир ринку України", `Фільтри: ${marketAvailabilityLabels[state.marketResearchFilters.availability] || "Уся наявність"} · ${marketPartTypeLabels[state.marketResearchFilters.partType] || "Усі типи"}`];
  for (const item of data?.summary?.items || []) {
    const summary = summarizeMarketItem(item, data.offers || [], state.marketResearchFilters);
    lines.push(item.label);
    for (const group of summary.groups) {
      lines.push(`${marketGroupLabel(group)}: ${money.format(group.median_uah)}; діапазон ${money.format(group.min_uah)} – ${money.format(group.max_uah)}; продавців: ${group.seller_count}`);
    }
    if (!summary.groups.length) lines.push("Точних цін немає. Схожі товари не включені в розрахунок.");
    lines.push(`Точних пропозицій: ${summary.exact_offer_count}, схожих: ${summary.probable_offer_count}`);
  }
  lines.push("Ринкова підказка, не фінальна ціна клієнту.");
  return lines.join("\n");
}

function marketGroupLabel(group) {
  return [marketPartTypeLabels[group.part_type] || "Тип не підтверджено", { new: "Нова", used: "Б/у", unknown: "Стан уточнити" }[group.condition], marketAvailabilityLabels[group.availability] || "Наявність уточнити", { left: "ліва", right: "права" }[group.side], { front: "передня", rear: "задня" }[group.position], { drl: "ДХО", fog: "протитуманна" }[group.lamp], group.technology?.toUpperCase()].filter(Boolean).join(" · ");
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-market-feedback-save], [data-market-feedback-undo]");
  if (!button) return;
  const row = button.closest("[data-market-offer-key]");
  const lookup = Boolean(button.closest("[data-market-lookup-panel]"));
  const orderId = state.selectedOrder?.id;
  const data = lookup ? state.marketLookup.result : state.marketResearchByOrder[orderId];
  if (!row || !data?.run) return;
  const undo = button.hasAttribute("data-market-feedback-undo");
  button.disabled = true;
  const status = row.querySelector(".market-feedback-status");
  try {
    const result = await api("/api/admin/market-feedback", { method: "POST", body: JSON.stringify({
      run_id: data.run.id, ...(lookup ? { lookup_id: data.run.id } : { order_id: orderId }),
      offer_key: row.dataset.marketOfferKey, reason: row.querySelector("[data-market-feedback-reason]")?.value || "other", undo,
    }) });
    if (undo) delete state.marketFeedbackUndo[data.run.id];
    else state.marketFeedbackUndo[data.run.id] = row.dataset.marketOfferKey;
    if (lookup && state.marketLookup.result?.run?.id === data.run.id) { state.marketLookup.result = result; renderMarketLookup(); }
    else if (!lookup) { state.marketResearchByOrder[orderId] = result; if (state.selectedOrder?.id === orderId) updateMarketResearchRoot(); }
  } catch (error) { status.textContent = error.message; button.disabled = false; }
});

function renderMarketVehicle(data) {
  const lookup = data?.summary?.vehicle_lookup;
  if (!lookup || ['not_needed', 'missing_vin', 'pending'].includes(lookup.status)) return '';
  if (lookup.status === 'resolved') return `<p class="market-note" data-market-vehicle>Авто за VIN: <strong>${escapeHtml(lookup.car)}</strong> · 17VIN</p>`;
  const messages = {
    not_configured: 'Автовизначення за VIN ще не підключено. Модель можна вказати вручну.',
    invalid_vin: 'Перевірте VIN: потрібно 17 латинських літер і цифр, без I, O та Q.',
    ambiguous: 'VIN-каталог не підтвердив єдину модель. Уточніть авто вручну.',
    conflict: 'Модель за VIN суперечить указаній марці. Перевірте VIN та авто.',
    input_changed: 'VIN у заявці змінився. Оновіть пошук.',
    not_found: 'Модель за VIN не знайдено. Уточніть авто вручну.',
    provider_error: 'VIN-каталог тимчасово недоступний. Модель можна вказати вручну.',
  };
  return messages[lookup.status] ? `<p class="market-note market-note--caution" data-market-vehicle>${escapeHtml(messages[lookup.status])}</p>` : '';
}

function renderMarketResearchBody(order) {
  const data = state.marketResearchByOrder[order.id];
  const loading = state.marketResearchLoading.has(order.id);
  const draft = marketDraft(order);
  const summaryItems = data?.summary?.items || [];
  const updatedAt = data?.run?.updated_at || data?.run?.created_at;
  return `
    <div class="market-panel__head">
      <div>
        <h2>Ринок України</h2>
      </div>
      ${updatedAt ? `<span class="market-panel__updated">Оновлено ${escapeHtml(shortDateTime(updatedAt))}</span>` : ""}
    </div>
    ${renderMarketVehicle(data)}
    <details class="market-search-details" ${summaryItems.length && summaryItems.every(hasMarketIdentity) ? "" : "open"}><summary>Уточнити авто / запчастину / артикул</summary>
    <div class="market-search">
      <label>Авто / модель<input value="${escapeHtml(draft.car)}" placeholder="Напр.: BYD Yuan Plus" data-market-car></label>
      <label>
        Запчастина
        <input value="${escapeHtml(draft.query)}" placeholder="Напр.: задній бампер" data-market-query>
      </label>
      <label>
        Артикул
        <input value="${escapeHtml(draft.partNumber)}" placeholder="Напр.: 13158405-00" data-market-part-number>
      </label>
      <button class="admin-btn admin-btn--primary" type="button" data-market-refresh ${loading ? "disabled" : ""}>${loading ? "Перевіряємо 11 джерел..." : "Оновити пошук"}</button>
    </div>
    </details>
    <p class="market-note" data-market-progress ${loading ? "" : "hidden"}>${escapeHtml(marketProgressText(data))}</p>
    ${data?.error ? `<p class="market-note market-note--error">${escapeHtml(data.error)}</p>` : ""}
    ${loading && !summaryItems.length ? `<div class="market-loading"><span></span><strong>Збираємо ціни та наявність у 11 профільних продавців</strong><small>Карткою замовлення можна користуватися паралельно.</small></div>` : ""}
    ${!loading && !data?.run && !summaryItems.length ? `<p class="market-empty">Вкажіть запчастину або артикул. Пошук запуститься автоматично після відкриття вкладки.</p>` : ""}
    ${summaryItems.length && (!loading || data?.offers?.length) ? `
      <div class="market-toolbar">
        <div class="market-filters" aria-label="Фільтр наявності">
          ${marketFilterButton("availability", "all", "Усі")}
          ${marketFilterButton("availability", "in_stock", "У наявності")}
          ${marketFilterButton("availability", "order_needed", "Під замовлення")}
        </div>
        <div class="market-filters" aria-label="Фільтр типу деталі">
          ${marketFilterButton("partType", "all", "Усі типи")}
          ${marketFilterButton("partType", "original", "Оригінал")}
          ${marketFilterButton("partType", "oem", "OEM")}
        </div>
        <button class="admin-btn admin-btn--small" type="button" data-copy-market-summary>Скопіювати орієнтир</button>
      </div>
      ${data.summary.ignored_item_count ? `<p class="market-note">Автоматично перевірено перші 3 позиції. Ще ${Number(data.summary.ignored_item_count)} краще шукати окремо.</p>` : ""}
      <div class="market-items">${summaryItems.map((item) => renderMarketSummaryItem(item, data)).join("")}</div>
      ${renderMarketSources(data)}
    ` : ""}
    <div class="shipping-estimate" data-shipping-estimate-root>${renderShippingEstimate(order)}</div>
  `;
}

function renderMarketResearch(order) {
  return `<div class="market-panel" data-market-research-root data-order-id="${escapeHtml(order.id)}">${renderMarketResearchBody(order)}</div>`;
}

function updateMarketResearchRoot(order = state.selectedOrder) {
  const root = document.querySelector("[data-market-research-root]");
  if (!root || !order || root.dataset.orderId !== order.id) return;
  root.innerHTML = renderMarketResearchBody(order);
  ensureShippingPricelist().then(() => updateShippingEstimateRoot(order)).catch((error) => {
    const shippingRoot = root.querySelector("[data-shipping-estimate-root]");
    if (shippingRoot) shippingRoot.innerHTML = `<p class="market-note market-note--error">${escapeHtml(error.message)}</p>`;
  });
}

function marketLookupOrder() {
  const draft = state.marketLookup.draft;
  const runId = state.marketLookup.result?.run?.id || "draft";
  return {
    id: `market-lookup-${runId}`,
    car: draft.car,
    vin: draft.vin,
    item_name: draft.query || draft.partNumber,
    request_text: "",
  };
}

function marketLookupOrderOptions(selectedId = "") {
  const options = (state.orders || []).map((order) => {
    const number = order.order_number || "без номера";
    const context = order.item_name || order.service_name || order.car || order.customer_phone || "без опису";
    return `<option value="${escapeHtml(order.id)}" ${selectedId === order.id ? "selected" : ""}>${escapeHtml(`${number} · ${context}`)}</option>`;
  });
  return [`<option value="">Оберіть замовлення</option>`, ...options].join("");
}

function renderMarketLookupHistory() {
  const history = state.marketLookup.history || [];
  if (!history.length) return `<p class="market-lookup-history__empty">Історія з'явиться після першої перевірки.</p>`;
  return `
    <div class="market-lookup-history__list">
      ${history.map((run) => {
        const item = run.summary?.items?.[0];
        const label = item?.label || run.query || run.part_number || "Пошук без назви";
        const car = run.car || "Авто не вказано";
        return `
          <button class="market-lookup-history__item ${state.marketLookup.result?.run?.id === run.id ? "is-active" : ""}" type="button" data-market-lookup-history="${escapeHtml(run.id)}">
            <span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(car)}</small></span>
            <time>${escapeHtml(shortDateTime(run.created_at))}</time>
          </button>
        `;
      }).join("")}
    </div>
  `;
}

function renderMarketLookupResult() {
  const data = state.marketLookup.result;
  const loading = state.marketLookup.loading;
  const summaryItems = data?.summary?.items || [];
  if (loading && !summaryItems.length) {
    return `<div class="market-loading"><span></span><strong>Перевіряємо 11 профільних продавців</strong><small>Пошук не створює заявку і не впливає на CRM-аналітику.</small></div>`;
  }
  if (state.marketLookup.error) return `<p class="market-note market-note--error">${escapeHtml(state.marketLookup.error)}</p>`;
  if (!data?.run) {
    return `<div class="market-lookup-welcome"><strong>Введіть запчастину або артикул</strong><span>За підключеного VIN-каталогу код передається лише 17VIN для визначення авто. Конкурентам VIN не надсилаємо.</span></div>`;
  }
  const updatedAt = data.run.updated_at || data.run.created_at;
  const linkedOrderId = data.run.linked_order_id || "";
  return `
    <section class="market-lookup-results">
      ${renderMarketVehicle(data)}
      <div class="market-lookup-results__head">
        <div>
          <span class="market-panel__kicker">Результат швидкої перевірки</span>
          <h3>${escapeHtml(state.marketLookup.draft.query || state.marketLookup.draft.partNumber)}</h3>
        </div>
        ${updatedAt ? `<span class="market-panel__updated">Оновлено ${escapeHtml(shortDateTime(updatedAt))}</span>` : ""}
      </div>
      <div class="market-toolbar">
        <div class="market-filters" aria-label="Фільтр наявності">
          ${marketFilterButton("availability", "all", "Усі")}
          ${marketFilterButton("availability", "in_stock", "У наявності")}
          ${marketFilterButton("availability", "order_needed", "Під замовлення")}
        </div>
        <div class="market-filters" aria-label="Фільтр типу деталі">
          ${marketFilterButton("partType", "all", "Усі типи")}
          ${marketFilterButton("partType", "original", "Оригінал")}
          ${marketFilterButton("partType", "oem", "OEM")}
        </div>
      </div>
      ${data.summary?.ignored_item_count ? `<p class="market-note">Перевірено перші 3 позиції. Ще ${Number(data.summary.ignored_item_count)} краще шукати окремо.</p>` : ""}
      <div class="market-items">${loading && !data.offers?.length ? "" : summaryItems.map((item) => renderMarketSummaryItem(item, data)).join("")}</div>
      ${renderMarketSources(data)}
      <div class="shipping-estimate" data-market-lookup-shipping>${renderShippingEstimate(marketLookupOrder())}</div>
      <div class="market-lookup-actions">
        <button class="admin-btn admin-btn--primary" type="button" data-market-lookup-create-order>Створити заявку</button>
        <div class="market-lookup-attach">
          <select data-market-lookup-order aria-label="Замовлення для прив'язки">
            ${marketLookupOrderOptions(linkedOrderId)}
          </select>
          <button class="admin-btn" type="button" data-market-lookup-attach ${linkedOrderId || data.run.status !== "complete" ? "disabled" : ""}>${linkedOrderId ? "Прив'язано" : "Прив'язати"}</button>
        </div>
        <button class="admin-btn" type="button" data-market-lookup-copy>Скопіювати орієнтир</button>
      </div>
    </section>
  `;
}

function renderMarketLookup() {
  const root = document.querySelector("[data-market-lookup-root]");
  if (!root) return;
  const draft = state.marketLookup.draft;
  root.innerHTML = `
    <form class="market-lookup-form" data-market-lookup-form>
      <label class="market-lookup-form__car">
        Авто / модель / рік
        <input name="car" value="${escapeHtml(draft.car)}" placeholder="Напр.: BYD Yuan Plus 2023">
      </label>
      <label class="market-lookup-form__query">
        Запчастина
        <input name="query" value="${escapeHtml(draft.query)}" placeholder="Напр.: передній бампер">
      </label>
      <label>
        Артикул
        <input name="part_number" value="${escapeHtml(draft.partNumber)}" placeholder="Напр.: 13158405-00">
      </label>
      <label>
        VIN, необов'язково
        <input name="vin" value="${escapeHtml(draft.vin)}" placeholder="17 символів">
      </label>
      <button class="admin-btn admin-btn--primary" type="submit" ${state.marketLookup.loading ? "disabled" : ""}>${state.marketLookup.loading ? "Шукаємо..." : "Знайти ціни"}</button>
    </form>
    <p class="market-note" data-market-progress ${state.marketLookup.loading ? "" : "hidden"}>${escapeHtml(marketProgressText(state.marketLookup.result))}</p>
    <div class="market-lookup-content">${renderMarketLookupResult()}</div>
    <details class="market-lookup-history" ${state.marketLookup.history.length ? "" : "open"}>
      <summary>Останні перевірки${state.marketLookup.history.length ? ` · ${state.marketLookup.history.length}` : ""}</summary>
      ${renderMarketLookupHistory()}
    </details>
  `;
  ensureShippingPricelist().then(updateMarketLookupShippingRoot).catch((error) => {
    const shippingRoot = root.querySelector("[data-market-lookup-shipping]");
    if (shippingRoot) shippingRoot.innerHTML = `<p class="market-note market-note--error">${escapeHtml(error.message)}</p>`;
  });
}

function updateMarketLookupShippingRoot() {
  const root = document.querySelector("[data-market-lookup-root] [data-market-lookup-shipping]");
  if (root) root.innerHTML = renderShippingEstimate(marketLookupOrder());
}

async function loadMarketLookupHistory() {
  const data = await api("/api/admin/market-search?limit=12");
  state.marketLookup.history = data.history || [];
  renderMarketLookup();
}

async function loadMarketLookup(id) {
  state.marketLookup.loading = true;
  state.marketLookup.error = "";
  renderMarketLookup();
  try {
    const data = await api(`/api/admin/market-search?id=${encodeURIComponent(id)}`);
    state.marketLookup.result = data;
    state.marketLookup.draft = {
      car: data.run?.car || "",
      vin: data.run?.vin || "",
      query: data.run?.query || "",
      partNumber: data.run?.part_number || "",
    };
    renderMarketLookup();
    state.marketLookup.result = await drainMarketLookup(data);
  } catch (error) {
    state.marketLookup.error = error.message;
  } finally {
    state.marketLookup.loading = false;
    renderMarketLookup();
  }
}

async function runMarketLookup() {
  state.marketLookup.loading = true;
  state.marketLookup.error = "";
  state.marketLookup.result = null;
  renderMarketLookup();
  try {
    state.marketLookup.result = await api("/api/admin/market-search", {
      method: "POST",
      body: JSON.stringify({
        car: state.marketLookup.draft.car,
        vin: state.marketLookup.draft.vin,
        query: state.marketLookup.draft.query,
        part_number: state.marketLookup.draft.partNumber,
      }),
    });
    renderMarketLookup();
    state.marketLookup.result = await drainMarketLookup(state.marketLookup.result);
    await loadMarketLookupHistory();
  } catch (error) {
    state.marketLookup.error = error.message;
  } finally {
    state.marketLookup.loading = false;
    renderMarketLookup();
  }
}

async function openMarketLookup() {
  closeOrderDetail({ clearSelection: false });
  setMarketLookupOpen(true);
  renderMarketLookup();
  try {
    await loadMarketLookupHistory();
  } catch (error) {
    state.marketLookup.error = error.message;
    renderMarketLookup();
  }
  document.querySelector("[data-market-lookup-form] [name='query']")?.focus();
}

async function loadMarketResearch(orderId, options = {}) {
  if (!orderId || state.marketResearchLoading.has(orderId)) return;
  state.marketResearchLoading.add(orderId);
  updateMarketResearchRoot();
  try {
    const data = await api(`/api/admin/orders/${encodeURIComponent(orderId)}/market-research`);
    state.marketResearchByOrder[orderId] = data;
    updateMarketResearchRoot();
    if (data.run?.status === 'pending' && data.summary?.work?.version === 1) {
      state.marketResearchByOrder[orderId] = await drainOrderMarket(orderId, data);
    } else if (options.refreshIfNeeded && data.should_refresh && data.can_search) {
      await refreshMarketResearch(orderId, {}, { automatic: true });
    }
  } catch (error) {
    state.marketResearchByOrder[orderId] = { ...(state.marketResearchByOrder[orderId] || {}), error: error.message };
    updateMarketResearchRoot();
  } finally {
    state.marketResearchLoading.delete(orderId);
    updateMarketResearchRoot();
  }
}

async function refreshMarketResearch(orderId, overrides = {}, options = {}) {
  if (!orderId || (state.marketResearchLoading.has(orderId) && !options.automatic)) return;
  if (!options.automatic) state.marketResearchLoading.add(orderId);
  updateMarketResearchRoot();
  try {
    const data = await api(`/api/admin/orders/${encodeURIComponent(orderId)}/market-research`, {
      method: "POST",
      body: JSON.stringify(overrides),
    });
    state.marketResearchByOrder[orderId] = data;
    updateMarketResearchRoot();
    state.marketResearchByOrder[orderId] = await drainOrderMarket(orderId, data);
  } catch (error) {
    state.marketResearchByOrder[orderId] = { ...(state.marketResearchByOrder[orderId] || {}), error: error.message };
    if (!options.automatic) throw error;
  } finally {
    if (!options.automatic) state.marketResearchLoading.delete(orderId);
    updateMarketResearchRoot();
  }
}

function updateMarketProgress(root, data) {
  const node = root?.querySelector('[data-market-progress]');
  if (node) node.textContent = marketProgressText(data);
}

function drainOrderMarket(orderId, data) {
  return finishMarketWork(data, runId => api(`/api/admin/orders/${encodeURIComponent(orderId)}/market-research`, {
    method: 'POST', body: JSON.stringify({ action: 'continue', run_id: runId }),
  }), next => {
    state.marketResearchByOrder[orderId] = next;
    if (state.selectedOrder?.id === orderId) updateMarketProgress(document.querySelector('[data-order-editor]'), next);
  });
}

function drainMarketLookup(data) {
  return finishMarketWork(data, runId => api('/api/admin/market-search', {
    method: 'POST', body: JSON.stringify({ action: 'continue', run_id: runId }),
  }), next => {
    state.marketLookup.result = next;
    updateMarketProgress(document.querySelector('[data-market-lookup-panel]'), next);
  });
}

async function ensureShippingPricelist() {
  if (state.shippingPricelistPromise) return state.shippingPricelistPromise;
  if (state.shippingPricelist) return state.shippingPricelist;
  if (!state.shippingPricelistPromise) {
    state.shippingPricelistPromise = fetch("/admin/shipping-pricelist/pricelist.json", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`Не вдалося завантажити прайс доставки (${response.status})`);
        return response.json();
      })
      .then((data) => {
        state.shippingPricelist = data;
        return data;
      })
      .then(async data => {
        try {
          const response = await fetch('/admin/shipping-pricelist/air-guide.json', { cache: 'no-store' });
          if (response.ok) state.shippingAirGuide = await response.json();
        } catch { /* Sea estimates remain available if the air reference is offline. */ }
        try { const auth = localStorage.getItem('evline_admin_token'); const data = await api('/api/admin/shipping-reference', { cache:'no-store' }); if (auth === localStorage.getItem('evline_admin_token')) state.shippingEvidence = data; } catch { /* Planning fallback works without private history. */ }
        return data;
      })
      .finally(() => {
        state.shippingPricelistPromise = null;
      });
  }
  return state.shippingPricelistPromise;
}

function shippingOptions(rows, selected) {
  return rows.map((row) => `<option value="${escapeHtml(row.id)}" ${selected === row.id ? "selected" : ""}>${escapeHtml(row.name)}</option>`).join("");
}

const shippingClassifier = createShippingClassifier({
  getAuth: () => localStorage.getItem('evline_admin_token'),
  request: (order, {signal}) => api('/api/admin/shipping-classify', {method:'POST',body:JSON.stringify(order),signal,cache:'no-store'}),
  onResult: view => { if(view === 'order') updateShippingEstimateRoot(); else updateMarketLookupShippingRoot(); },
});

function renderShippingEstimate(order) {
  const pricelist = state.shippingPricelist;
  if (!pricelist) return `<div class="market-loading market-loading--small"><span></span><strong>Завантажуємо орієнтир доставки</strong></div>`;
  const settings = state.shippingEstimateSettings[order.id] ||= { profile: "auto", vehicle: "auto", packing: "shared" };
  const profiles = shippingCategories(pricelist, state.shippingAirGuide);
  const view = String(order.id).startsWith('market-lookup-') ? 'lookup' : 'order';
  if (state.shippingEvidence?.ai_enabled && classifyShipping(order, profiles).category === 'unknown') shippingClassifier.ensure(view,order);
  else shippingClassifier.cancel(view);
  const result = recommendShipping({ order, mode: settings.mode, pricelist, airGuide: state.shippingAirGuide, evidence: state.shippingEvidence, ai: shippingClassifier.get(order), overrides: {
    category: settings.profile === 'auto' ? undefined : settings.profile,
    size: settings.vehicle === 'auto' ? undefined : settings.vehicle,
    packing: settings.packing,
    // Legacy generic fields do not establish net/gross/billed or packed outer volume.
    reportedWeightKg: Number(order.shipping_weight_kg) > 0 ? order.shipping_weight_kg : undefined,
    reportedVolumeM3: Number(order.shipping_volume_m3) > 0 ? order.shipping_volume_m3 : undefined,
    carrier: order.tracking_carrier || undefined,
  } });
  return `<div class="shipping-estimate__head"><h3>Орієнтир доставки</h3><a href="/admin/shipping-pricelist/" target="_blank" rel="noopener">Калькулятор і прайс</a></div>
    <div class="shipping-mode-switch" role="group" aria-label="Спосіб доставки">
      <button type="button" data-estimate-mode="sea" aria-pressed="${settings.mode !== 'air'}">Море</button>
      <button type="button" data-estimate-mode="air" aria-pressed="${settings.mode === 'air'}">Авіа</button>
    </div>${renderShippingRecommendation(result)}
    <details class="order-editor__details" data-shipping-options><summary>Необов’язкове уточнення</summary>
      <div class="shipping-estimate__controls">
        <label>Тип деталі<select data-shipping-estimate-profile><option value="auto" ${settings.profile === 'auto' ? 'selected' : ''}>Автоматично</option>${shippingOptions(profiles, settings.profile)}</select></label>
        <label>Розмір авто<select data-shipping-estimate-vehicle><option value="auto" ${settings.vehicle === 'auto' ? 'selected' : ''}>Автоматично</option>${shippingOptions(pricelist.vehicle_size_factors, settings.vehicle)}</select></label>
        <label>Пакування<select data-shipping-estimate-packing>${shippingOptions(pricelist.packing_factors, settings.packing)}</select></label>
      </div><p class="muted">Заповнювати ці поля не потрібно: рекомендація вже враховує назву, опис, кількість і типове пакування. Маса авто не використовується як маса деталі.</p>
    </details>`;
}

function updateShippingEstimateRoot(order = state.selectedOrder) {
  const root = document.querySelector("[data-shipping-estimate-root]");
  if (root && order && state.selectedOrder?.id === order.id && root.closest("[data-market-research-root]")?.dataset.orderId === order.id) {
    const open = root.querySelector("[data-shipping-options]")?.open;
    root.innerHTML = renderShippingEstimate(order);
    if (open && root.querySelector("[data-shipping-options]")) root.querySelector("[data-shipping-options]").open = true;
  }
}

function messagePreview(order, status) {
  const label = statusLabels[status] || statusLabels.new;
  const item = order.item_name || order.service_name || "ваше замовлення";
  const managerContact = order.manager_contact || (order.type === "byd" ? "@evline_tech" : "@evline_support");
  const lines = [
    `Добрий день! Статус EVLine оновлено: ${label}.`,
    `Замовлення: ${item}`,
  ];
  if (order.car) lines.push(`Авто: ${order.car}`);
  if (order.tracking_number) lines.push(`Трек-номер: ${order.tracking_number}`);
  lines.push(`Менеджер EVLine: ${managerContact}`);
  return lines.join("\n");
}

function shippingCarrierOptions(selectedId) {
  const carriers = activeCarriers();
  return [
    `<option value="">Не вибрано</option>`,
    ...carriers.map((carrier) => `<option value="${escapeHtml(carrier.id)}" ${selectedId === carrier.id ? "selected" : ""}>${escapeHtml(carrier.name)}</option>`),
    `<option value="__custom__" ${selectedId === "__custom__" ? "selected" : ""}>Інший / додати вручну</option>`,
  ].join("");
}

function shippingModeOptions(selectedMode) {
  return `<option value="" ${!selectedMode ? "selected" : ""}>Не вказано</option>` + Object.entries(shippingModeLabels)
    .map(([value, label]) => `<option value="${value}" ${selectedMode === value ? "selected" : ""}>${label}</option>`)
    .join("");
}

function applyShippingSelection(form, options = {}) {
  const carrierChoice = form.elements.shipping_carrier_choice?.value || form.elements.shipping_carrier_id?.value || "";
  const customCarrier = form.querySelector("[data-shipping-carrier-custom]");
  if (carrierChoice === "__custom__") {
    if (form.elements.shipping_carrier_id) form.elements.shipping_carrier_id.value = "";
    if (customCarrier) customCarrier.hidden = false;
    const customName = plainText(form.querySelector("[data-shipping-carrier-custom-input]")?.value);
    if (form.elements.tracking_carrier) form.elements.tracking_carrier.value = customName;
    if (form.querySelector("[data-shipping-rate-display]")) {
      form.querySelector("[data-shipping-rate-display]").value = "Внесіть перевізника вручну або додайте його в тарифах";
    }
    if (form.querySelector("[data-shipping-hint]")) {
      form.querySelector("[data-shipping-hint]").textContent = "Внесіть перевізника вручну або додайте його в тарифах";
    }
    form.querySelector("[data-shipping-carrier-custom-input]")?.focus();
    return;
  }
  if (form.elements.shipping_carrier_id) form.elements.shipping_carrier_id.value = carrierChoice;
  if (customCarrier) customCarrier.hidden = true;
  const carrierId = carrierChoice;
  const mode = form.elements.shipping_mode?.value || "";
  const rate = mode ? selectRate(carrierId, mode, form.elements.shipping_rate_id?.value || "") : null;
  const carrier = carrierById(carrierId);
  const display = form.querySelector("[data-shipping-rate-display]");
  const hint = form.querySelector("[data-shipping-hint]");
  const label = rate ? rateLabel(rate) : "Оберіть перевізника і тип доставки";

  if (display) display.value = label;
  if (hint) hint.textContent = label;
  if (form.elements.shipping_rate_id) form.elements.shipping_rate_id.value = rate?.id || "";
  if (form.elements.shipping_rate) form.elements.shipping_rate.value = rate?.rate || 0;
  if (form.elements.shipping_rate_currency) form.elements.shipping_rate_currency.value = rate?.currency || "";
  if (form.elements.shipping_rate_unit) form.elements.shipping_rate_unit.value = rate?.unit || "";
  if (form.elements.shipping_exchange_rate_uah) form.elements.shipping_exchange_rate_uah.value = rate?.exchange_rate_uah || 0;

  if (carrier && form.elements.tracking_carrier) {
    form.elements.tracking_carrier.value = carrier.name || "";
  } else if (form.elements.tracking_carrier) {
    form.elements.tracking_carrier.value = "";
  }
  if (carrier?.tracking_url_template && form.elements.tracking_url && !plainText(form.elements.tracking_url.value) && plainText(form.elements.tracking_number?.value)) {
    form.elements.tracking_url.value = carrier.tracking_url_template.replace("{tracking}", plainText(form.elements.tracking_number.value));
  }

  const cost = calculateDeliveryCost(rate, form.elements.shipping_weight_kg?.value, form.elements.shipping_volume_m3?.value);
  const costInput = form.querySelector("[data-delivery-cost]");
  if (rate && costInput && (options.overwriteCost || !numeric(costInput.value))) {
    costInput.value = cost || 0;
  }
}

function renderOrderEditor(order, preserveDraft = true) {
  const form = document.querySelector("[data-order-editor]");
  if (!form) return;
  const documentDraft = preserveDraft && orderDocumentsController?.orderId === order?.id ? orderDocumentsController.getDraft() : null;
  orderDocumentsController?.destroy?.();
  orderDocumentsController = null;
  const baseline = Object.fromEntries(JSON.parse(orderFormBaseline || "[]"));
  const draft = preserveDraft && form.elements.id?.value === order?.id && orderIsDirty()
    ? [...form.elements].filter((field) => field.name && !field.readOnly && String(field.type === "checkbox" ? (field.checked ? field.value : undefined) : field.value) !== String(baseline[field.name])).map((field) => ({ name: field.name, value: field.value, checked: field.checked, type: field.type })) : [];
  updateOrderDetailSubtitle(order);
  if (!order) {
    form.innerHTML = `<p class="muted">Оберіть замовлення в таблиці.</p>`;
    return;
  }

  const costs =
    Number(order.purchase_cost_uah || 0) +
    Number(order.delivery_cost_uah || 0) +
    Number(order.customs_cost_uah || 0) +
    Number(order.processing_cost_uah || 0) +
    Number(order.ad_cost_uah || 0) +
    Number(order.other_cost_uah || 0);
  const profit = Number(order.revenue_uah || 0) - costs;
  const matchedCarrier = carrierByName(order.tracking_carrier);
  const selectedCarrierId = order.shipping_carrier_id || matchedCarrier?.id || "";
  const selectedMode = order.shipping_mode || "";
  const selectedRate = selectedMode ? selectRate(selectedCarrierId, selectedMode, order.shipping_rate_id) : null;
  const currentRateLabel = selectedRate ? rateLabel(selectedRate) : "Оберіть перевізника і тип доставки";
  const selectedCarrier = carrierById(selectedCarrierId) || matchedCarrier || null;
  const customCarrierName = order.tracking_carrier && !matchedCarrier ? order.tracking_carrier : "";
  const autoTrackingAvailable = Number(selectedCarrier?.tracking_auto_enabled) === 1 || /meest|mist/i.test(`${order.tracking_carrier || ""} ${order.tracking_number || ""}`);
  const trackingStatus = order.tracking_status_text
    ? `${order.tracking_status_text}${order.tracking_status_location ? ` (${order.tracking_status_location})` : ""}`
    : "Статус перевізника ще не перевірявся";
  const orderNumber = order.order_number || "без номера";
  const customerNumber = order.customer_number || "без номера";
  const leadNumber = order.lead_number || "";
  const managerContact = order.manager_contact || (order.type === "byd" ? "@evline_tech" : "@evline_support");
  const customerContact = order.customer_phone || order.customer_email || order.customer_telegram;
  const customerName = plainText(order.customer_name);
  const carName = plainText(order.car);
  const primaryRequest = order.item_name || order.service_name || order.request_text || "";
  const serviceIds = [
    plainText(orderNumber) || "без номера",
    customerNumber && customerNumber !== "без номера" ? customerNumber : "",
    leadNumber || "",
  ].filter(Boolean).join(" · ");

  form.innerHTML = `
    <div class="order-editor__meta">
      <div class="order-editor__meta-head">
        <div class="order-editor__identity">
          ${customerName ? `<strong>${escapeHtml(customerName)}</strong>` : ""}
          ${customerContact ? contactLine(order) : ""}
          ${badge(order.status || "new", true)}
        </div>
        <div class="order-editor__tools">
          <button class="admin-btn admin-btn--small" type="button" data-repeat-order>${documentIcon('Copy')}Повторити замовлення</button>
          ${order.type === 'parts' ? `<button class="admin-btn admin-btn--small" type="button" data-order-documents="invoice">${documentIcon('FileText')}Рахунок</button><button class="admin-btn admin-btn--small" type="button" data-order-documents="agreement">${documentIcon('FileText')}Договір</button>` : ''}
          <button class="admin-btn admin-btn--small" type="button" data-order-tab="history">Історія</button>
        </div>
      </div>
      ${carName || order.vin ? `<p class="order-editor__vehicle">${escapeHtml(carName)} ${order.vin ? `<span class="orders-table__mono">${escapeHtml(order.vin)}</span>` : ""}</p>` : ""}
      <p class="order-editor__request">${escapeHtml(primaryRequest)}</p>
      <details class="order-editor__details">
        <summary>Додаткові дії</summary>
        <span>${escapeHtml(managerContact)} · ${escapeHtml(serviceIds)}</span>
        <div class="order-editor__actions">
          <button class="admin-btn admin-btn--small" type="button" data-notify-manager="${escapeHtml(order.id)}">Повторити повідомлення менеджеру</button>
          ${!["paid","partial"].includes(order.payment_status)&&!state.selectedSupplierPayments.some(p=>p.paid_amount>0||p.status==="paid")?`<button class="admin-btn admin-btn--subtle-danger" type="button" data-delete-order="${escapeHtml(order.id)}" data-delete-order-number="${escapeHtml(orderNumber)}" aria-label="Видалити заявку" title="Видалити заявку">Видалити заявку</button>`:""}
        </div>
      </details>
    </div>

    <input type="hidden" name="id" value="${escapeHtml(order.id)}">

    <div class="order-editor__tabs wide" role="tablist" aria-label="Розділи картки замовлення">
      <button class="order-editor__tab ${activeOrderEditorTab() === "main" ? "is-active" : ""}" type="button" data-order-tab="main" role="tab" aria-selected="${activeOrderEditorTab() === "main" ? "true" : "false"}">Заявка</button>
      <button class="order-editor__tab ${activeOrderEditorTab() === "market" ? "is-active" : ""}" type="button" data-order-tab="market" role="tab" aria-selected="${activeOrderEditorTab() === "market" ? "true" : "false"}">Ринок України</button>
      <button class="order-editor__tab ${activeOrderEditorTab() === "suppliers" ? "is-active" : ""}" type="button" data-order-tab="suppliers" role="tab" aria-selected="${activeOrderEditorTab() === "suppliers" ? "true" : "false"}">Постачальники</button>
      <button class="order-editor__tab ${activeOrderEditorTab() === "payment" ? "is-active" : ""}" type="button" data-order-tab="payment" role="tab" aria-selected="${activeOrderEditorTab() === "payment" ? "true" : "false"}">Оплата</button>
      <button class="order-editor__tab ${activeOrderEditorTab() === "delivery" ? "is-active" : ""}" type="button" data-order-tab="delivery" role="tab" aria-selected="${activeOrderEditorTab() === "delivery" ? "true" : "false"}">Доставка</button>
    </div>

    <section class="order-editor__pane wide ${activeOrderEditorTab() === "main" ? "is-active" : ""}" data-order-pane="main" ${activeOrderEditorTab() === "main" ? "" : "hidden"}>
      <section class="editor-band editor-band--workflow" aria-labelledby="order-workflow-heading">
      <h3 id="order-workflow-heading">Робота із замовленням</h3>
      <div class="order-editor__grid order-editor__grid--workflow">

    <label>
      Статус
      <select name="status" data-status-input>
        ${Object.entries(statusLabels).map(([value, label]) => `<option value="${value}" ${order.status === value ? "selected" : ""}>${label}</option>`).join("")}
      </select>
    </label>
    <div class="wide order-status-message" data-status-message hidden>
      <p class="muted">${order.telegram_chat_id || order.customer_telegram_chat_id ? `Одержувач: клієнт ${escapeHtml(order.customer_telegram || order.customer_name || "цього замовлення")} у Telegram.` : "Клієнт ще не підключив Telegram-статуси. Повідомлення не може бути доставлене без підключення."}</p>
    <label class="wide order-editor__notify">
      <input name="notify_customer" type="checkbox" value="1" checked>
      <span>Надіслати клієнту Telegram-повідомлення після збереження</span>
    </label>
    <label class="wide">
      Текст повідомлення клієнту
      <textarea name="customer_message" rows="5" data-message-preview>${escapeHtml(messagePreview(order, order.status || "new"))}</textarea>
    </label>
    <label class="wide">
      Коментар до зміни статусу
      <input name="status_comment" placeholder="коротка внутрішня нотатка для історії">
    </label>

    </div>
    <label>
      Тип
      <select name="type">
        ${Object.entries(typeLabels).map(([value, label]) => `<option value="${value}" ${order.type === value ? "selected" : ""}>${label}</option>`).join("")}
      </select>
    </label>
    <label>
      Наступна дія
      <input name="next_action_at" type="date" value="${escapeHtml(order.next_action_at ? String(order.next_action_at).slice(0, 10) : "")}">
    </label>
    <label>
      Менеджер напряму
      <input name="manager_contact" value="${escapeHtml(order.manager_contact || (order.type === "byd" ? "@evline_tech" : "@evline_support"))}">
    </label>
    <label class="wide">
      Коментар менеджера
      <textarea name="manager_notes" rows="2">${escapeHtml(order.manager_notes || "")}</textarea>
    </label>
      </div>
      </section>

      <section class="editor-band editor-band--customer" aria-labelledby="order-customer-heading">
      <h3 id="order-customer-heading">Клієнт</h3>
      <div class="order-editor__grid order-editor__grid--customer">
    <label>
      Ім'я клієнта
      <input name="customer_name" value="${escapeHtml(order.customer_name || "")}">
    </label>
    <label>
      Телефон
      <input name="customer_phone" value="${escapeHtml(order.customer_phone || "")}">
    </label>
    <label>
      Telegram клієнта
      <input name="customer_telegram" value="${escapeHtml(order.customer_telegram || "")}" placeholder="@username">
    </label>
    <details class="wide order-editor__details"><summary>Telegram-статуси клієнта${order.telegram_chat_id || order.customer_telegram_chat_id ? " · підключено" : " · не підключено"}</summary>
    <label>
      Telegram chat_id
      <input name="telegram_chat_id" value="${escapeHtml(order.telegram_chat_id || order.customer_telegram_chat_id || "")}" placeholder="з'явиться після прив'язки бота">
    </label>
    <div class="wide tg-connect ${order.telegram_chat_id || order.customer_telegram_chat_id ? "tg-connect--done" : (["paid","sourcing_china","china_warehouse","left_china","in_ukraine","ready_for_pickup"].includes(order.status) ? "tg-connect--due" : "")}">
      <strong>${order.telegram_chat_id || order.customer_telegram_chat_id ? "✅ Клієнт підключений до Telegram-статусів" : "⏳ Клієнт ще не підключений до Telegram-статусів"}</strong>
      ${order.telegram_chat_id || order.customer_telegram_chat_id ? "" : `
      <p class="muted">Після фіксації оплати надішліть клієнту це повідомлення у ваш чат із ним:</p>
      <textarea rows="4" readonly data-tg-invite-text>Дякуємо за оплату! Підключіть автоматичні статуси вашого замовлення EVLine: натисніть посилання і кнопку Start — бот надсилатиме оновлення на кожному етапі доставки.
https://t.me/evline_crm_bot?start=order_${escapeHtml(order.id)}</textarea>
      <div class="tg-connect__actions">
        <button type="button" class="ghost" data-copy-tg-invite>Скопіювати повідомлення</button>
        <button type="button" class="ghost" data-copy-tg-link>Скопіювати лише посилання</button>
      </div>`}
    </div>


    </details>

      </div>
      </section>
      <section class="editor-band editor-band--request" aria-labelledby="order-request-heading">
      <h3 id="order-request-heading">Авто та запит</h3>
      <div class="order-editor__grid">
    <label>
      Авто / модель
      <input name="car" value="${escapeHtml(order.car || "")}">
    </label>
    <label>
      VIN
      <input name="vin" value="${escapeHtml(order.vin || "")}">
    </label>
    <label>
      Запчастина
      <input name="item_name" value="${escapeHtml(order.item_name || "")}" placeholder="крило, бампер, скло...">
    </label>
    <label>
      Послуга
      <input name="service_name" value="${escapeHtml(order.service_name || "")}" placeholder="Програмування BYD">
    </label>
    <label class="wide">
      Запит клієнта
      <textarea name="request_text" rows="3">${escapeHtml(order.request_text || "")}</textarea>
    </label>

      </div>
      </section>
    </section>

    <section class="order-editor__pane wide ${activeOrderEditorTab() === "market" ? "is-active" : ""}" data-order-pane="market" ${activeOrderEditorTab() === "market" ? "" : "hidden"}>
      ${renderMarketResearch(order)}
    </section>

    <section class="order-editor__pane wide ${activeOrderEditorTab() === "suppliers" ? "is-active" : ""}" data-order-pane="suppliers" ${activeOrderEditorTab() === "suppliers" ? "" : "hidden"}>
      <div class="order-editor__grid">

    ${renderSupplierRequests(order)}

      </div>
    </section>

    <section class="order-editor__pane wide ${activeOrderEditorTab() === "delivery" ? "is-active" : ""}" data-order-pane="delivery" ${activeOrderEditorTab() === "delivery" ? "" : "hidden"}>
      <div class="order-editor__section">
        <strong>Попередній розрахунок</strong>
        <a class="admin-btn admin-btn--small" href="/admin/shipping-pricelist/" target="_blank" rel="noopener">Калькулятор: море / авіа</a>
      </div>
      <section class="editor-band editor-band--customer" aria-labelledby="order-tracking-heading">
      <h3 id="order-tracking-heading">Відстеження посилки</h3>
      <div class="order-editor__grid">

    <label>
      Перевізник
      <select name="shipping_carrier_choice" data-shipping-carrier>
        ${shippingCarrierOptions(customCarrierName ? "__custom__" : selectedCarrierId)}
      </select>
    </label>
    <label data-shipping-carrier-custom ${customCarrierName ? "" : "hidden"}>
      Інший перевізник
      <input name="tracking_carrier_custom" value="${escapeHtml(customCarrierName)}" placeholder="Назва перевізника" data-shipping-carrier-custom-input>
    </label>
    <input type="hidden" name="shipping_carrier_id" value="${escapeHtml(selectedCarrierId)}">
    <input type="hidden" name="tracking_carrier" value="${escapeHtml(order.tracking_carrier || selectedCarrier?.name || "")}">
    <label>
      Трек-номер
      <input name="tracking_number" value="${escapeHtml(order.tracking_number || "")}">
    </label>
    <label class="wide">
      Посилання на трекінг
      <input name="tracking_url" value="${escapeHtml(order.tracking_url || "")}">
    </label>
    <div class="tracking-sync-card wide ${order.tracking_sync_error ? "tracking-sync-card--error" : ""}">
      <div>
        <strong>${escapeHtml(trackingStatus)}</strong>
        <span>
          ${order.tracking_status_at ? `Статус від ${escapeHtml(shortDateTime(order.tracking_status_at))}` : "Після першої перевірки тут буде статус Meest"}
          ${order.tracking_last_checked_at ? ` · перевірено ${escapeHtml(shortDateTime(order.tracking_last_checked_at))}` : ""}
        </span>
        ${order.carrier_estimated_delivery_at ? `<span>Орієнтовна доставка: ${escapeHtml(shortDate(order.carrier_estimated_delivery_at))}</span>` : ""}
        ${order.tracking_sync_error ? `<span class="tracking-sync-card__error">${escapeHtml(order.tracking_sync_error)}</span>` : ""}
      </div>
      <button class="admin-btn" type="button" data-sync-tracking="${escapeHtml(order.id)}" ${autoTrackingAvailable && order.tracking_number ? "" : "disabled"}>
        Оновити трекінг
      </button>
    </div>

      </div>
      </section>
      <section class="editor-band editor-band--request" aria-label="Доставка з Китаю">
    <div class="order-editor__section order-editor__section--delivery wide">
      <div>
        <strong>Доставка з Китаю</strong>
        <span data-shipping-hint>${escapeHtml(currentRateLabel)}</span>
      </div>
      <button class="admin-btn" type="button" data-open-shipping-settings>Керувати тарифами</button>
    </div>
      <div class="order-editor__grid order-editor__grid--shipping">
    <input type="hidden" name="shipping_rate_id" value="${escapeHtml(order.shipping_rate_id || selectedRate?.id || "")}" data-shipping-rate-id>
    <input type="hidden" name="shipping_rate" value="${Number(order.shipping_rate || selectedRate?.rate || 0)}" data-shipping-rate>
    <input type="hidden" name="shipping_rate_currency" value="${escapeHtml(order.shipping_rate_currency || selectedRate?.currency || "")}" data-shipping-currency>
    <input type="hidden" name="shipping_rate_unit" value="${escapeHtml(order.shipping_rate_unit || selectedRate?.unit || "")}" data-shipping-unit>
    <input type="hidden" name="shipping_exchange_rate_uah" value="${Number(order.shipping_exchange_rate_uah || selectedRate?.exchange_rate_uah || 0)}" data-shipping-exchange>
    <label>
      Тип доставки
      <select name="shipping_mode" data-shipping-mode>
        ${shippingModeOptions(selectedMode)}
      </select>
    </label>
    <label>
      Вага, кг
      <input name="shipping_weight_kg" type="number" step="0.01" min="0" value="${Number(order.shipping_weight_kg || 0)}" data-shipping-weight>
    </label>
    <label>
      Об'єм, м3
      <input name="shipping_volume_m3" type="number" step="0.01" min="0" value="${Number(order.shipping_volume_m3 || 0)}" data-shipping-volume>
    </label>
    <label class="wide">
      Ставка для розрахунку
      <input value="${escapeHtml(currentRateLabel)}" readonly data-shipping-rate-display>
    </label>

      </div>
      </section>
    </section>

    <section class="order-editor__pane wide ${activeOrderEditorTab() === "payment" ? "is-active" : ""}" data-order-pane="payment" ${activeOrderEditorTab() === "payment" ? "" : "hidden"}>
      <div class="order-editor__grid">

    ${renderSupplierPayments(order)}
    <section class="bank-order-summary wide" data-bank-order-summary></section>
    <section class="sd-panel wide" data-supplier-documents></section>

    <section class="editor-band editor-band--finance wide" aria-label="Фінанси замовлення">
    <div class="order-editor__section wide">
      <strong>Фінанси замовлення · грн</strong>
      <span>${Number(order.revenue_uah) > 0 && Number(order.purchase_cost_uah) > 0 ? `Витрати внесено: ${money.format(costs)} · попередня маржа: ${money.format(profit)}` : "Маржа не розрахована: потрібні сума клієнту й закупівельна вартість у грн."}</span>
    </div>
      <div class="order-editor__grid order-editor__grid--finance">
    <label>Оплата від клієнта
      <select name="payment_status">${Object.entries(paymentLabels).map(([key, label]) => `<option value="${key}" ${key === (order.payment_status || "unknown") ? "selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>
    </label>
    <label>
      Сума клієнту, грн
      <input name="revenue_uah" type="number" step="0.01" min="0" value="${Number(order.revenue_uah || 0)}">
    </label>
    <label>
      Закупка, грн
      <input name="purchase_cost_uah" type="number" step="0.01" min="0" value="${Number(order.purchase_cost_uah || 0)}">
    </label>
    <label>
      Доставка, грн
      <input name="delivery_cost_uah" type="number" step="0.01" min="0" value="${Number(order.delivery_cost_uah || 0)}" data-delivery-cost>
    </label>
    <label>
      Мито / оформлення, грн
      <input name="customs_cost_uah" type="number" step="0.01" min="0" value="${Number(order.customs_cost_uah || 0)}">
    </label>
    <label>
      Обробка, грн
      <input name="processing_cost_uah" type="number" step="0.01" min="0" value="${Number(order.processing_cost_uah || 0)}">
    </label>
    <label>
      Інші витрати, грн
      <input name="other_cost_uah" type="number" step="0.01" min="0" value="${Number(order.other_cost_uah || 0)}">
    </label>

      </div>
    </section>
      </div>
    </section>



    <section class="order-editor__pane wide ${activeOrderEditorTab() === "history" ? "is-active" : ""}" data-order-pane="history" ${activeOrderEditorTab() === "history" ? "" : "hidden"}>
      <div class="order-editor__grid">

    <div class="order-editor__history wide">
      <strong>Історія доставки</strong>
      ${renderTrackingEvents()}
    </div>
    <div class="order-editor__history wide">
      <strong>Історія статусів</strong>
      ${renderEvents()}
    </div>
    <div class="order-editor__history wide">
      <strong>Telegram-повідомлення клієнту</strong>
      ${renderNotifications()}
    </div>

      </div>
    </section>

    <div class="wide order-save-bar" data-order-save-bar>
      <span data-save-state role="status"></span>
      <button class="admin-btn admin-btn--primary" type="submit">Зберегти зміни</button>
      <p data-order-save-error role="alert" hidden></p>
    </div>
  `;

  form.querySelector("[data-status-input]")?.addEventListener("change", (event) => {
    const preview = form.querySelector("[data-message-preview]");
    if (preview) preview.value = messagePreview(order, event.target.value);
    form.querySelector("[data-status-message]").hidden = event.target.value === (order.status || "new");
    updateOrderSaveState();
  });

  applyShippingSelection(form, { overwriteCost: !Number(order.delivery_cost_uah || 0) });
  mountBankOrderSummary(form.querySelector('[data-bank-order-summary]'),order.id,api,{
    beforeLink:()=>orderSaving || orderIsDirty()?'Спочатку збережіть зміни замовлення, потім підтвердьте прив’язку платежу.':'',
    onBusy:value=>{orderSaving=value;updateOrderSaveState();},
    onLinked:updated=>{
      bankNotifications.refresh();
      if(!updated || state.selectedOrder?.id!==updated.id)return;
      // Refresh only the persisted bank status. Do not discard other form edits.
      state.selectedOrder.payment_status=updated.payment_status;
      const listed=state.orders.find(o=>o.id===updated.id);if(listed){listed.payment_status=updated.payment_status;listed.has_bank_payment=updated.has_bank_payment;}
      form.elements.payment_status.value=updated.payment_status;
      orderFormBaseline=JSON.stringify(JSON.parse(orderFormBaseline).map(([name,value])=>[name,name==='payment_status'?updated.payment_status:value]));
      renderOrders();updateOrderSaveState();
    },
  });
  orderDocumentsController = mountSupplierDocuments(form.querySelector('[data-supplier-documents]'), {order,payments:state.selectedSupplierPayments,suppliers:supplierDirectory,getHeaders:headers,onCountChanged:setSupplierDocumentCount,onStateChanged:()=>queueMicrotask(updateOrderSaveState),draft:documentDraft});
  orderFormBaseline = orderFormSnapshot();
  for (const entry of draft) {
    const field = form.elements.namedItem(entry.name);
    if (field) { field.value = entry.value; if (entry.type === "checkbox") field.checked = entry.checked; }
  }
  form.querySelector("[data-status-message]").hidden = form.elements.status.value === (order.status || "new");
  updateOrderSaveState();
}

function notificationLabel(status) {
  return { pending: "У черзі", sent: "Надіслано", failed: "Помилка", skipped: "Пропущено", not_queued: "Не надсилалося" }[status] || status || "Не надсилалося";
}

function renderNotifications() {
  if (!state.selectedNotifications.length) {
    return `<p class="muted">Повідомлень ще немає. Вони з'являться після зміни статусу з увімкненим чекбоксом повідомлення.</p>`;
  }
  return `
    <ol class="event-list notification-list">
      ${state.selectedNotifications
        .map(
          (notification) => `
            <li>
              <strong class="notification-status notification-status--${safeClass(notification.status)}">${escapeHtml(notificationLabel(notification.status))}</strong>
              <span>${escapeHtml(shortDateTime(notification.created_at))} · ${textOrDash(notification.recipient_contact)} · спроб: ${Number(notification.attempts || 0)}</span>
              ${notification.error ? `<p>${escapeHtml(notification.error)}</p>` : ""}
              ${notification.status !== "sent" ? `<button class="admin-btn admin-btn--small" type="button" data-retry-notification="${escapeHtml(notification.id)}">Повторити відправку</button>` : ""}
            </li>
          `
        )
        .join("")}
    </ol>
  `;
}

function renderTrackingEvents() {
  if (!state.selectedTrackingEvents.length) {
    return `<p class="muted">Подій доставки ще немає. Натисніть “Оновити трекінг” після внесення трек-номера Meest.</p>`;
  }
  return `
    <ol class="event-list">
      ${state.selectedTrackingEvents
        .map(
          (event) => `
            <li>
              <strong>${escapeHtml(event.status_text || event.status_code || "Статус перевізника")}</strong>
              <span>${escapeHtml(shortDateTime(event.occurred_at))} · ${textOrDash([event.city, event.country].filter(Boolean).join(", "))} · ${textOrDash(event.tracking_number)}</span>
              ${event.status_description ? `<p>${escapeHtml(event.status_description.replace(/^\*/, ""))}</p>` : ""}
            </li>
          `
        )
        .join("")}
    </ol>
  `;
}

function renderEvents() {
  if (!state.selectedEvents.length) return `<p class="muted">Історія ще порожня.</p>`;
  return `
    <ol class="event-list">
      ${state.selectedEvents
        .map(
          (event) => `
            <li>
              <strong>${escapeHtml(statusLabels[event.status] || event.status)}</strong>
              <span>${escapeHtml(shortDateTime(event.created_at))} · ${textOrDash(event.actor)} · повідомлення: ${escapeHtml(notificationLabel(event.notification_status))}</span>
              ${event.comment ? `<p>${escapeHtml(event.comment)}</p>` : ""}
            </li>
          `
        )
        .join("")}
    </ol>
  `;
}

async function loadSummary() {
  const data = await api(`/api/admin/summary?range=${encodeURIComponent(state.range)}`);
  renderSummary(data);
}

function orderExportUrl() {
  return `/api/admin/orders?${orderQuery(readOrderFilters(document, state.range), { csv: true })}`;
}

const loadOrders = createOrderLoader({
  readFilters: () => readOrderFilters(document, state.range),
  fetchPage: (params) => api(`/api/admin/orders?${params}`),
  onUpdate: ({ orders, total, loading, error }) => {
    state.orders = orders;
    const count = document.querySelector("[data-orders-visible-count]");
    const period = document.querySelector("#range option:checked")?.textContent || state.range;
    if (count) count.textContent = error ? `Не вдалося завантажити замовлення: ${error.message}`
      : loading ? "Завантаження замовлень…"
      : `Знайдено: ${total}${orders.length < total ? ` · показано: ${orders.length}` : ""} · період: ${period}`;
    const pagination = document.querySelector("[data-orders-pagination]");
    if (pagination) pagination.hidden = total === null || orders.length >= total;
    const more = document.querySelector("[data-orders-more]");
    if (more) {
      more.disabled = loading;
      more.textContent = loading ? "Завантаження…" : `Показати ще ${Math.min(100, Math.max(0, total - orders.length))}`;
    }
    document.querySelector("[data-orders]")?.setAttribute("aria-busy", String(loading));
    const exportLink = document.querySelector("[data-export]");
    if (exportLink) exportLink.href = orderExportUrl();
    renderOrders();
    if (!orders.length && (loading || error)) {
      const cell = document.querySelector("[data-orders] td");
      if (cell) cell.textContent = loading ? "Завантаження…" : "Не вдалося завантажити список. Спробуйте оновити дані.";
    }
  },
});

function reloadFilteredOrders() {
  history.replaceState({...history.state,orderFilters:readOrderFilters(document,state.range)},'');
  clearTimeout(window.__searchTimer);
  loadOrders().catch((error) => { if (error.status === 401) setAuthVisible(true); });
}

async function loadContactEvents() {
  const params = new URLSearchParams({
    range: state.range,
    channel: document.querySelector("[data-contact-channel]")?.value || "all",
    intent_type: document.querySelector("[data-contact-intent]")?.value || "all",
    limit: "100",
  });
  const data = await api(`/api/admin/contact-events?${params}`);
  state.contacts = {
    totals: data.totals || {},
    channels: data.channels || [],
    pages: data.pages || [],
    events: data.events || [],
    migrationRequired: Boolean(data.migration_required),
  };
  renderContactEvents(data);
}

async function loadOrder(id) {
  const data = await api(`/api/admin/orders/${encodeURIComponent(id)}`);
  if(data.supplier_payments?.length)await loadCash(api);
  state.selectedOrder = data.order;
  state.selectedEvents = data.events || [];
  state.selectedNotifications = data.notifications || [];
  state.selectedTrackingEvents = data.tracking_events || [];
  state.selectedSupplierPayments = data.supplier_payments || [];
  state.selectedSupplierRequests = data.supplier_requests || [];
  renderOrderEditor(state.selectedOrder);
  if (activeOrderEditorTab() === "market") {
    loadMarketResearch(id, { refreshIfNeeded: true }).catch((error) => console.warn("market research", error));
  }
}

let chinaPage=0,chinaQuery='';
async function loadChinaPreorders(options = {}) {
  if (chinaPreordersLoading) return;
  if(options.silent && document.querySelector('[data-china-preorder-detail] select[data-edited]'))return;
  if(options.silent && document.querySelector('[data-china-preorder-detail] :is(textarea:focus,select:focus,button:disabled,details[open])'))return;
  if(options.silent && [...document.querySelectorAll('[data-china-preorder-detail] textarea,[data-china-preorder-detail] input[type=file]')].some(el=>el.value))return;
  chinaPreordersLoading = true;
  const params = new URLSearchParams({
    status: document.querySelector("[data-china-status]")?.value || "active",
    q: document.querySelector("[data-china-search]")?.value || "",
    limit: "120",
  });
  try {
    if(chinaQuery!==params.toString()){chinaPage=0;chinaQuery=params.toString()}
    params.set('groups','1');params.set('limit','30');params.set('offset',String(chinaPage*30));
    const [data] = await Promise.all([api(`/api/admin/supplier-requests?${params}`),loadCash(api)]);
    const pager=document.querySelector('.china-pages');
    pager.hidden=!chinaPage&&!data.more;
    pager.firstElementChild.disabled=!chinaPage;
    pager.lastElementChild.disabled=!data.more;
    state.chinaPreorders = data.preorders || [];
    renderChinaPreorders();
  } catch (error) {
    if (!options.silent) throw error;
    console.warn(error);
  } finally {
    chinaPreordersLoading = false;
  }
}

function stopChinaAutoRefresh() {
  if (!chinaAutoRefreshTimer) return;
  clearInterval(chinaAutoRefreshTimer);
  chinaAutoRefreshTimer = null;
}

function startChinaAutoRefresh() {
  if (chinaAutoRefreshTimer) return;
  chinaAutoRefreshTimer = setInterval(() => {
    if (state.activeTab !== "china" || document.hidden) return;
    loadChinaPreorders({ silent: true });
  }, 20000);
}

function syncFilterMenuButtons() {
  document.querySelectorAll("[data-filter-menu]").forEach((menu) => {
    const button = menu.querySelector("[data-filter-menu-button]");
    const panel = menu.querySelector("[data-filter-menu-panel]");
    const hasValue = Array.from(menu.querySelectorAll("input, select"))
      .some((field) => plainText(field.value) && field.value !== "all" && field.value !== "active");
    const isOpen = panel ? !panel.hidden : false;
    button?.classList.toggle("is-active", hasValue || isOpen);
    button?.setAttribute("aria-expanded", String(isOpen));
  });
}

function closeFilterMenus(except = null) {
  document.querySelectorAll("[data-filter-menu]").forEach((menu) => {
    if (except && menu === except) return;
    const panel = menu.querySelector("[data-filter-menu-panel]");
    if (panel) panel.hidden = true;
  });
  syncFilterMenuButtons();
}

async function openOrder(id, options = {}) {
  if (state.selectedOrder?.id !== id && !allowDiscardOrder()) return;
  if (state.selectedOrder?.id !== id) state.orderEditorTab = "main";
  await loadOrder(id);
  highlightSelectedOrder();
  setOrderDetailOpen(true);
  rememberView({order:id});
  if (options.scroll !== false) {
    document.querySelector("[data-order-editor]")?.scrollTo({ top: 0, behavior: "smooth" });
  }
}

async function deleteOrder(id, orderNumber = "це замовлення") {
  if (!confirm(`Видалити ${orderNumber}?\n\nБуде видалено замовлення, пов'язаний лід, документи клієнта й технічну історію. Дію не можна скасувати.`)) return false;
  await api(`/api/admin/orders/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (state.selectedOrder?.id === id) {
    state.selectedOrder = null;
    state.selectedEvents = [];
    state.selectedNotifications = [];
    state.selectedTrackingEvents = [];
    state.selectedSupplierPayments = [];
    state.selectedSupplierRequests = [];
    renderOrderEditor(null);
    closeOrderDetail();
  }
  await refresh();
  await refreshAuditLogIfOpen();
  alert("Заявку видалено.");
  return true;
}

async function deleteChinaPreorder(id, requestNumber = "запрос") {
  if (!confirm(`Удалить ${requestNumber}?\n\nБудет удалён запрос в Китай, предложения поставщика, чат, фото и связанные платежные записи по этому запросу. Заказ CRM останется на месте. Действие нельзя отменить.`)) return false;
  const result = await api(`/api/admin/supplier-requests/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (state.selectedChinaPreorderId === id) {
    setChinaPreorderPanelOpen(false);
  }
  state.chinaPreorders = (state.chinaPreorders || []).filter((bundle) => bundle.request?.id !== id);
  renderChinaPreorders();
  await loadChinaPreorders();
  await loadOrders();
  if (state.selectedOrder?.id && result.order_id === state.selectedOrder.id) {
    await loadOrder(state.selectedOrder.id);
  }
  await refreshAuditLogIfOpen();
  alert("Запит у Китай удалён.");
  return true;
}

function collectSupplierPaymentCreatePayload(form) {
  const value = (name) => form.querySelector(`[data-supplier-payment-input="${name}"]`)?.value || "";
  const supplierChoice = value("supplier_name");
  return {
    supplier_name: supplierChoice === "__custom__" ? value("supplier_name_custom") : supplierChoice,
    requested_amount: value("requested_amount"),
    requested_currency: value("requested_currency") || "CNY",
    notes: value("notes"),
  };
}

function collectSupplierPaymentUpdatePayload(card) {
  const value = (name) => card.querySelector(`[data-supplier-payment-field="${name}"]`)?.value || "";
  return {
    status: value("status") || "requested",
    paid_amount: value("paid_amount"),
    commission_amount: value("commission_amount"),
    paid_currency: value("paid_currency") || "CNY",
    notes: value("notes"),
  };
}

async function loadShipping() {
  const data = await api("/api/admin/shipping");
  state.shipping = {
    carriers: data.carriers || [],
    rates: data.rates || [],
    migrationRequired: Boolean(data.migration_required),
  };
  renderShippingDirectory();
}

async function loadGoogleAds() {
  try {
    const data = await api(`/api/admin/google-ads/conversions?range=${encodeURIComponent(state.range)}&limit=80`);
    state.googleAds = {
      conversions: data.conversions || [],
      summary: data.summary || {},
      byEventType: data.by_event_type || [],
      settings: data.settings || {},
      migrationRequired: Boolean(data.migration_required),
      apiReady: Boolean(data.api_ready),
      apiMissing: data.api_missing || [],
      apiVersion: data.api_version || "",
    };
  } catch (error) {
    state.googleAds = {
      conversions: [],
      summary: {},
      byEventType: [],
      settings: {},
      migrationRequired: /migration|google_ads_conversion_events_missing/i.test(error.message),
      apiReady: false,
      apiMissing: [],
      apiVersion: "",
      error: error.message,
    };
  }
  renderGoogleAds(state.googleAds);
}

async function loadGoogleAdsKeywords() {
  const level = document.querySelector("[data-google-ads-keywords-level]")?.value || "all";
  const params = new URLSearchParams({
    range: state.range,
    level,
    limit: "80",
  });
  try {
    const data = await api(`/api/admin/google-ads/keywords?${params}`);
    state.googleAdsKeywords = {
      keywords: data.keywords || [],
      summary: data.summary || {},
      migrationRequired: Boolean(data.migration_required),
      error: data.error || "",
    };
  } catch (error) {
    state.googleAdsKeywords = {
      keywords: [],
      summary: {},
      migrationRequired: /migration|google_ads_keyword_stats/i.test(error.message),
      error: error.message,
    };
  }
  renderGoogleAdsKeywords(state.googleAdsKeywords);
  renderCampaigns(state.campaignReport || []);
}

async function refresh() {
  if (state.activeTab === 'accounting' && accountingProvider && !accountingProviderView.canLeave()) {
    document.querySelector('#range').value = accountingPeriods.accounting();
    return;
  }
  const errorBox = document.querySelector("[data-admin-error]");
  if (errorBox) errorBox.hidden = true;
  try {
    const visibleRange = document.querySelector("#range")?.value || "30d";
    accountingPeriods.remember(state.activeTab, visibleRange);
    if (state.activeTab !== "accounting") state.range = visibleRange;
    const exportLink = document.querySelector("[data-export]");
    if (exportLink) exportLink.href = orderExportUrl();
    const googleAdsExport = document.querySelector("[data-google-ads-export]");
    if (googleAdsExport) googleAdsExport.href = `/api/admin/google-ads/conversions?format=csv&range=${encodeURIComponent(state.range)}`;
    const googleAdsKeywordsExport = document.querySelector("[data-google-ads-keywords-export]");
    const keywordLevel = document.querySelector("[data-google-ads-keywords-level]")?.value || "all";
    if (googleAdsKeywordsExport) {
      googleAdsKeywordsExport.href = `/api/admin/google-ads/keywords?format=csv&range=${encodeURIComponent(state.range)}&level=${encodeURIComponent(keywordLevel)}`;
    }
    await Promise.all([loadSummary(), loadOrders(), loadContactEvents(), loadChinaPreorders(), loadShipping(), loadGoogleAds(), loadGoogleAdsKeywords(), loadSupplierDirectory(),
      state.activeTab === "accounting" ? loadAccountingPanel({ force: true }) : Promise.resolve(),
      state.activeTab === 'bank-incoming' ? bankIncomingView.load() : Promise.resolve(),
      state.activeTab === 'accounting' && accountingPanel !== 'bank-sources' ? accountingBankSourcesView.probeAccess() : Promise.resolve(),
    ]);
    if (state.selectedOrder?.id) renderOrderEditor(state.selectedOrder);
    if (document.body.classList.contains("audit-log-open")) {
      await loadAuditLog();
    }
    setAuthVisible(false);
    const requestedPart=new URL(location.href).searchParams.get('part');
    if(requestedPart&&state.activeTab==='china')setChinaPreorderPanelOpen(true,requestedPart);
    const requestedOrder = new URL(location.href).searchParams.get("order");
    if (requestedOrder && /^[0-9a-f-]{36}$/i.test(requestedOrder)) {
      const url = new URL(location.href);

      const supplierDocumentsPanel=url.searchParams.get('panel')==='supplier-documents';
      url.searchParams.delete('panel');
      history.replaceState(history.state, "", url);
      await openOrder(requestedOrder);
      if (supplierDocumentsPanel) {
        setOrderEditorTab('payment');
        document.querySelector('[data-supplier-documents]')?.scrollIntoView({block:'start'});
      }
    }
  } catch (error) {
    if (error.status === 401) setAuthVisible(true);
    if (errorBox) { errorBox.textContent = `Не вдалося оновити дані: ${error.message}`; errorBox.hidden = false; }
  }
}

function shippingRatePayload(form, mode) {
  const field = (name) => form.elements.namedItem(name);
  const rawRate = plainText(field(`${mode}_rate`)?.value);
  const rate = numeric(rawRate);
  return {
    id: plainText(field(`${mode}_id`)?.value),
    mode,
    currency: plainText(field(`${mode}_currency`)?.value) || "USD",
    unit: plainText(field(`${mode}_unit`)?.value) || (mode === "sea" ? "m3" : "kg"),
    rate,
    min_charge: numeric(field(`${mode}_min_charge`)?.value),
    min_weight_kg: mode === "air" ? numeric(field("air_min_weight_kg")?.value) : 0,
    min_volume_m3: mode === "sea" ? numeric(field("sea_min_volume_m3")?.value) : 0,
    exchange_rate_uah: numeric(field(`${mode}_exchange_rate_uah`)?.value),
    estimated_days_min: numeric(field(`${mode}_estimated_days_min`)?.value),
    estimated_days_max: numeric(field(`${mode}_estimated_days_max`)?.value),
    active: rawRate ? 1 : 0,
  };
}

function shippingFormPayload(form) {
  const field = (name) => form.elements.namedItem(name);
  return {
    id: plainText(field("id").value),
    name: plainText(field("name").value),
    code: plainText(field("code").value),
    active: plainText(field("active").value),
    tracking_url_template: plainText(field("tracking_url_template").value),
    notes: plainText(field("notes").value),
    rates: [shippingRatePayload(form, "air"), shippingRatePayload(form, "sea")],
  };
}

function setManualOrderFormOpen(open) {
  const form = document.querySelector("[data-manual-order-form]");
  const button = document.querySelector("[data-manual-order-toggle]");
  if (!form) return;
  form.hidden = !open;
  if (button) button.textContent = open ? "Закрити форму" : "+ Додати заявку";
  if (open) {
    form.querySelector("input[name='customer_phone']")?.focus();
  }
}

function resetManualOrderForm() {
  document.querySelector('[data-manual-order-form]')?.reset();
  document.querySelector('[data-manual-order-title]').textContent = 'Нова заявка вручну';
  document.querySelector('[data-manual-order-source]').textContent = 'Для дзвінків, пошти, Viber та інших каналів поза сайтом.';
}

function repeatSelectedOrder() {
  if (!state.selectedOrder || orderSaving || orderDocumentsController?.isBusy()) return;
  if (orderIsDirty()) { alert('Спочатку збережіть зміни поточного замовлення.'); return; }
  const form = document.querySelector('[data-manual-order-form]');
  if (!form.hidden && manualOrderHasUsefulData(manualOrderPayload(form)) && !confirm('Замінити незбережену нову заявку копією цього замовлення?')) return;
  const order = state.selectedOrder, draft = repeatOrderDraft(order);
  if (!closeOrderDetail({ clearSelection: true })) return;
  resetManualOrderForm();
  for (const [key, value] of Object.entries(draft)) if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  document.querySelector('[data-manual-order-title]').textContent = 'Повторне замовлення';
  document.querySelector('[data-manual-order-source]').textContent = `На основі ${order.order_number || order.id}`;
  setManualOrderFormOpen(true);
  form.scrollIntoView({ block: 'start' });
  form.elements.item_name.focus();
}

function manualOrderPayload(form) {
  const payload = Object.fromEntries(new FormData(form));
  const channel = plainText(payload.medium) || "phone";
  const topic = plainText(payload.item_name);
  payload.source = "manual";
  payload.medium = channel;
  payload.campaign = `manual-${channel}`;
  payload.status = "new";
  payload.payment_status = "unknown";
  payload.manager_notes = plainText(payload.manager_notes);
  if (payload.type === "byd") {
    payload.service_name = topic;
    payload.item_name = "";
  }
  return payload;
}

function manualOrderHasUsefulData(payload) {
  return [
    payload.customer_name,
    payload.customer_phone,
    payload.customer_email,
    payload.customer_telegram,
    payload.car,
    payload.vin,
    payload.item_name,
    payload.service_name,
    payload.request_text,
  ].some((value) => plainText(value));
}

function readFileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Не удалось прочитать фото."));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Не вдалося відкрити фото."));
    image.src = dataUrl;
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

async function compressChinaPhoto(file) {
  if (!file) return "";
  if (!file.type.startsWith("image/")) throw new Error("Оберіть файл зображення.");

  const source = await readFileDataUrl(file);
  const image = await loadImage(source);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.82, 0.72, 0.62, 0.52]) {
    const blob = await canvasToBlob(canvas, quality);
    if (!blob) continue;
    const dataUrl = await readFileDataUrl(blob);
    if (dataUrl.length <= CHAT_IMAGE_MAX_DATA_URL) return dataUrl;
  }

  throw new Error("Фото завелике. Оберіть менше зображення.");
}

const CHAT_IMAGE_MAX_DATA_URL = 1_500_000;
const CHAT_ATTACHMENT_MAX_PDF_BYTES = 5 * 1024 * 1024;
const CHAT_ATTACHMENT_MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const CHAT_ATTACHMENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function normalizedAttachmentMime(file) {
  return String(file?.type || "").toLowerCase().replace("image/jpg", "image/jpeg");
}

function chatAttachmentName(file, mime) {
  const fallback = mime === "application/pdf" ? "document.pdf" : "attachment.jpg";
  return plainText(file?.name).slice(0, 120) || fallback;
}

async function compressChatImage(file) {
  const source = await readFileDataUrl(file);
  if (source.length <= CHAT_IMAGE_MAX_DATA_URL) return source;
  const image = await loadImage(source);
  const maxSide = 1400;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
    const blob = await canvasToBlob(canvas, quality);
    if (!blob) continue;
    const dataUrl = await readFileDataUrl(blob);
    if (dataUrl.length <= CHAT_IMAGE_MAX_DATA_URL) return dataUrl;
  }

  throw new Error("Файл завеликий. Оберіть менше зображення.");
}

async function prepareChatAttachment(input) {
  const file = input?.files?.[0];
  if (!file) return null;
  const mime = normalizedAttachmentMime(file);
  if (!CHAT_ATTACHMENT_TYPES.has(mime)) {
    throw new Error("Можно прикрепить PNG, JPG, WEBP или PDF.");
  }
  if (mime === "application/pdf") {
    if (file.size > CHAT_ATTACHMENT_MAX_PDF_BYTES) {
      throw new Error("PDF слишком большой. Максимум 5 МБ.");
    }
    return {
      attachment_name: chatAttachmentName(file, mime),
      attachment_mime: mime,
      attachment_data_url: await readFileDataUrl(file),
    };
  }
  if (file.size > CHAT_ATTACHMENT_MAX_IMAGE_BYTES) {
    throw new Error("Изображение слишком большое. Максимум 16 МБ.");
  }
  return {
    attachment_name: chatAttachmentName(file, mime),
    attachment_mime: "image/jpeg",
    attachment_data_url: await compressChatImage(file),
  };
}

async function appendChinaReplyAttachmentPayload(card, payload) {
  const input = card?.querySelector("[data-china-reply-file]");
  const attachment = await prepareChatAttachment(input);
  if (!attachment) return false;
  Object.assign(payload, attachment);
  return true;
}

function renderChinaPhotoPreview(form, dataUrl, fileName = "") {
  if (!form) return;
  const preview = form.querySelector("[data-china-photo-preview]");
  if (!preview) return;
  if (!dataUrl) {
    preview.hidden = true;
    preview.innerHTML = "";
    return;
  }
  preview.hidden = false;
  preview.innerHTML = `
    <img src="${escapeHtml(dataUrl)}" alt="Фото детали">
    <span>${escapeHtml(fileName || "Фото добавлено")}</span>
    <button class="admin-btn admin-btn--icon admin-btn--subtle-danger china-photo-remove" type="button" data-china-photo-remove aria-label="Удалить фото" title="Удалить фото">
      <span aria-hidden="true">🗑</span>
    </button>
  `;
}

function clearChinaPhoto(form) {
  if (!form) return;
  const input = form.querySelector("[data-china-photo-input]");
  const hidden = form.querySelector("[data-china-photo-data]");
  if (input) input.value = "";
  if (hidden) hidden.value = "";
  renderChinaPhotoPreview(form, "", "");
}

async function prepareChinaPhoto(form) {
  const input = form.querySelector("[data-china-photo-input]");
  const hidden = form.querySelector("[data-china-photo-data]");
  const file = input?.files?.[0];
  if (!hidden || !file) return hidden?.value || "";
  const dataUrl = await compressChinaPhoto(file);
  hidden.value = dataUrl;
  renderChinaPhotoPreview(form, dataUrl, file.name);
  return dataUrl;
}

function chinaPreorderPayload(form) {
  const payload = Object.fromEntries(new FormData(form));
  const supplierName = plainText(payload.supplier_name) === "__custom__"
    ? plainText(payload.supplier_name_custom)
    : plainText(payload.supplier_name);
  return {
    order_id: plainText(payload.order_id),
    supplier_name: supplierName,
    car: plainText(payload.car),
    car_year: plainText(payload.car_year).replace(/[^\d]/g, "").slice(0, 4),
    vin: plainText(payload.vin).toUpperCase(),
    item_name: plainText(payload.item_name),
    quantity: plainText(payload.quantity) || "1",
    image_url: plainText(payload.image_url),
    request_text: plainText(payload.request_text),
  };
}

async function createChinaPreorder(payload) {
  let orderId = payload.order_id;
  if (!orderId) {
    const orderResult = await api("/api/admin/orders", {
      method: "POST",
      body: JSON.stringify({
        type: "parts",
        status: "new",
        source: "manual",
        medium: "china-preorder",
        campaign: "manual-china-preorder",
        car: payload.car,
        vin: payload.vin,
        item_name: payload.item_name,
        request_text: payload.request_text,
        manager_notes: "Создано из мини-CRM Запити в Китай",
      }),
    });
    orderId = orderResult.order?.id || "";
  }
  if (!orderId) throw new Error("Не удалось определить заказ CRM для запроса.");

  return api(`/api/admin/orders/${encodeURIComponent(orderId)}/supplier-requests`, {
    method: "POST",
    body: JSON.stringify({
      supplier_name: payload.supplier_name,
      car: payload.car,
      car_year: payload.car_year,
      vin: payload.vin,
      item_name: payload.item_name,
      quantity: payload.quantity,
      image_url: payload.image_url,
      request_text: payload.request_text,
      item_name_cn:payload.item_name_cn,request_text_cn:payload.request_text_cn,
    }),
  });
}

function setChinaOrderContext(order = null) {
  state.chinaOrderContext = order?.id ? {
    orderId: order.id,
    orderNumber: order.order_number || order.id,
  } : null;
}

function setChinaListFilters({ status, q } = {}) {
  const statusSelect = document.querySelector("[data-china-status]");
  const searchInput = document.querySelector("[data-china-search]");
  if (statusSelect && status !== undefined) statusSelect.value = status;
  if (searchInput && q !== undefined) searchInput.value = q;
  syncFilterMenuButtons();
}

function fillChinaPreorderFormFromOrder(form, order) {
  if (!form || !order) return;
  const setValue = (name, value) => {
    const input = form.querySelector(`[name="${name}"]`);
    if (input) input.value = value || "";
  };

  setValue("order_id", order.id);
  const search = form.querySelector("[data-china-order-search]");
  if (search) search.value = chinaOrderLabel(order);
  setValue("car", order.car || "");
  setValue("car_year", order.car_year || "");
  setValue("vin", order.vin || "");
  setValue("item_name", order.item_name || order.service_name || "");

  const quantity = form.querySelector("[name='quantity']");
  if (quantity && !quantity.value) quantity.value = "1";
}

let chinaOrderSearchResults = [];
let chinaOrderSearchTimer;
let chinaOrderSearchVersion = 0;
function chinaOrderLabel(order) {
  return [order.order_number, order.customer_phone, order.item_name || order.service_name || order.car].filter(Boolean).join(" · ");
}
function renderChinaOrderOptions(rows = []) {
  chinaOrderSearchResults = rows;
  const list = document.querySelector("#china-order-options");
  if (list) list.innerHTML = rows.map((order) => `<option value="${escapeHtml(chinaOrderLabel(order))}"></option>`).join("");
}
document.querySelector("[data-china-order-search]")?.addEventListener("input", (event) => {
  const field = event.target;
  const form = field.form;
  const match = chinaOrderSearchResults.find((order) => chinaOrderLabel(order) === field.value);
  form.elements.order_id.value = match?.id || "";
  field.setCustomValidity(field.value && !match ? "Оберіть замовлення зі списку або очистіть поле." : "");
  clearTimeout(chinaOrderSearchTimer);
  const version = ++chinaOrderSearchVersion;
  if (match) { fillChinaPreorderFormFromOrder(form, match); setChinaOrderContext(match); return; }
  setChinaOrderContext(null);
  if (!field.value.trim()) { renderChinaOrderOptions(state.orders); return; }
  chinaOrderSearchTimer = setTimeout(async () => {
    try {
      const data = await api(`/api/admin/orders?range=all&limit=30&q=${encodeURIComponent(field.value)}`);
      if (version === chinaOrderSearchVersion) renderChinaOrderOptions(data.orders || []);
    } catch (error) { console.warn("order search", error); }
  }, 250);
});

function startChinaPreorderFromOrder(orderId) {
  const order = state.selectedOrder?.id === orderId ? state.selectedOrder : (state.orders || []).find((item) => item.id === orderId);
  if (!order) {
    alert("Замовлення не знайдено в поточному списку.");
    return;
  }

  if (!setActiveTab("china")) return;
  setChinaListFilters({ status: "active", q: "" });
  openChinaRequestPanel(order);
  loadChinaPreorders().catch((error) => alert(error.message));
}

function collectSupplierRequestCreatePayload(form) {
  const value = (name) => form.querySelector(`[data-supplier-request-input="${name}"]`)?.value || "";
  const supplierChoice = value("supplier_name");
  return {
    supplier_name: supplierChoice === "__custom__" ? value("supplier_name_custom") : supplierChoice,
    item_name: value("item_name"),
    car_year: value("car_year").replace(/[^\d]/g, "").slice(0, 4),
    quantity: value("quantity") || "1",
    image_url: value("image_url"),
    request_text: value("request_text"),
    manager_comment: value("manager_comment"),
  };
}

document.querySelector("[data-token-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const token = String(new FormData(form).get("token") || "").trim();
  if (!token) return;
  const submit = form.querySelector("button[type='submit']");
  if (submit) submit.disabled = true;
  try {
    const result = await api("/api/admin/session", { method: "POST", headers: { authorization: `Bearer ${token}` } });
    localStorage.setItem("evline_admin_token", token);
    setAdminUser(result.user.name);
    form.reset();
    setAuthVisible(false);
    await refresh();
  } catch (error) {
    alert(error.message);
  } finally {
    if (submit) submit.disabled = false;
  }
});

document.querySelector("[data-switch-user]")?.addEventListener("click", async () => {
  await Promise.race([
    accountingBankSourcesView.lock().catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 2000)),
  ]);
  accountingBankSourcesView.reset();
  localStorage.removeItem("evline_admin_token");
  sessionStorage.removeItem("crmDraft");history.replaceState(null,"","/admin/");
  state.shippingEvidence = null;
  shippingClassifier.clear();
  state.shippingPricelist = null;
  window.location.reload();
});

document.querySelector("[data-manual-order-toggle]")?.addEventListener("click", () => {
  const form = document.querySelector("[data-manual-order-form]");
  setManualOrderFormOpen(Boolean(form?.hidden));
});

document.querySelector("[data-market-lookup-open]")?.addEventListener("click", () => {
  openMarketLookup().catch((error) => {
    state.marketLookup.error = error.message;
    renderMarketLookup();
  });
});

document.querySelector("[data-manual-order-cancel]")?.addEventListener("click", () => {
  resetManualOrderForm();
  setManualOrderFormOpen(false);
});

document.querySelector("[data-manual-order-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector("button[type='submit']");
  const payload = manualOrderPayload(form);
  if (!manualOrderHasUsefulData(payload)) {
    alert("Заповніть хоча б контакт, авто, VIN або запит клієнта.");
    return;
  }
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.textContent = "Створюю...";
  try {
    const result = await api("/api/admin/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    resetManualOrderForm();
    setManualOrderFormOpen(false);
    await refresh();
    if (result.order?.id) await openOrder(result.order.id, { scroll: false });
  } catch (error) {
    alert(error.message);
  } finally {
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.textContent = "Створити заявку";
  }
});

document.querySelector("[data-refresh]")?.addEventListener("click", refresh);
document.querySelector("[data-refresh-china]")?.addEventListener("click", loadChinaPreorders);
document.querySelector("[data-china-request-open]")?.addEventListener("click", () => openChinaRequestPanel());
document.querySelector("[data-china-telegram-settings]")?.addEventListener("click", (event) => {
  closeFilterMenus();
  showChinaTelegramSettings(event.currentTarget);
});
document.querySelector("[data-audit-open]")?.addEventListener("click", async () => {
  closeFilterMenus();
  setAuditLogOpen(true);
  try {
    await loadAuditLog();
  } catch (error) {
    alert(error.message);
  }
});
document.querySelector("[data-audit-refresh]")?.addEventListener("click", () => {
  loadAuditLog().catch((error) => alert(error.message));
});
document.querySelectorAll("[data-admin-tab]").forEach((button) => {
  button.addEventListener("click", () => {
    if(setActiveTab(button.dataset.adminTab)!==false && state.activeTab!=='accounting')rememberView({});
    closeFilterMenus();toggleMore(false);
  });
});
document.querySelectorAll("[data-work-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll("[data-work-filter]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    reloadFilteredOrders();
  });
});
document.querySelectorAll("[data-order-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    selectOrderFilter(document, button);
    reloadFilteredOrders();
  });
});
document.querySelector("[data-shipped-only]")?.addEventListener("change", reloadFilteredOrders);
document.querySelector("[data-payment-source]")?.addEventListener("change", () => {
  syncPaymentSource(document);
  reloadFilteredOrders();
});
document.querySelector("[data-order-filters-reset]")?.addEventListener("click", () => {
  resetOrderFilters(document);
  reloadFilteredOrders();
});
document.querySelector("[data-orders-more]")?.addEventListener("click", () => {
  loadOrders({ append: true }).catch((error) => { if (error.status === 401) setAuthVisible(true); });
});
document.querySelector("[data-contact-channel]")?.addEventListener("change", loadContactEvents);
document.querySelector("[data-contact-intent]")?.addEventListener("change", loadContactEvents);

document.addEventListener("visibilitychange", () => {
  if(!document.hidden && state.activeTab==='bank-incoming' && adminToken())bankIncomingView.load();
  if (!document.hidden && state.activeTab === "china") {
    loadChinaPreorders({ silent: true });
  }
});

document.addEventListener("click", (event) => {
  const menuButton = event.target.closest("[data-filter-menu-button]");
  if (menuButton) {
    const menu = menuButton.closest("[data-filter-menu]");
    const panel = menu?.querySelector("[data-filter-menu-panel]");
    if (!menu || !panel) return;
    const shouldOpen = panel.hidden;
    closeFilterMenus(menu);
    panel.hidden = !shouldOpen;
    syncFilterMenuButtons();
    if (shouldOpen) panel.querySelector("input, select, button")?.focus();
    return;
  }
  if (!event.target.closest("[data-filter-menu]")) {
    closeFilterMenus();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  closeFilterMenus();
});

document.querySelector("[data-china-supplier]")?.addEventListener("change", (event) => {
  const custom = document.querySelector("[data-china-custom-supplier]");
  if (!custom) return;
  custom.hidden = event.currentTarget.value !== "__custom__";
  if (!custom.hidden) custom.querySelector("input")?.focus();
});

document.querySelector("[data-china-status]")?.addEventListener("change", loadChinaPreorders);
document.querySelector("[data-china-search]")?.addEventListener("input", () => {
  syncFilterMenuButtons();
  clearTimeout(window.__chinaSearchTimer);
  window.__chinaSearchTimer = setTimeout(loadChinaPreorders, 250);
});

document.addEventListener("change", (event) => {
  const input = event.target.closest("[data-china-reply-file]");
  if (!input) return;
  const label = input.closest(".china-file-button");
  const file = input.files?.[0];
  const name = label?.querySelector("[data-china-reply-file-name]");
  label?.classList.toggle("has-file", Boolean(file));
  if (label) label.title = file?.name || "Прикрепить файл";
  if (name) name.textContent = file?.name ? file.name.slice(0, 32) : "";
});

document.querySelector("[data-china-photo-input]")?.addEventListener("change", async (event) => {
  const form = event.currentTarget.closest("form");
  const hidden = form?.querySelector("[data-china-photo-data]");
  if (hidden) hidden.value = "";
  renderChinaPhotoPreview(form, "", "");
  const file = event.currentTarget.files?.[0];
  if (!file || !form) return;
  try {
    await prepareChinaPhoto(form);
  } catch (error) {
    event.currentTarget.value = "";
    if (hidden) hidden.value = "";
    renderChinaPhotoPreview(form, "", "");
    alert(error.message);
  }
});

document.querySelector("[data-china-preorder-form]")?.addEventListener("click", (event) => {
  const copyButton = event.target.closest("[data-copy-supplier-link]");
  if (copyButton) {
    const value = copyButton.dataset.copySupplierLink || "";
    navigator.clipboard?.writeText(value).then(() => {
      const original = copyButton.textContent;
      copyButton.textContent = "Скопировано";
      setTimeout(() => { copyButton.textContent = original; }, 1500);
    });
    return;
  }

  const removeButton = event.target.closest("[data-china-photo-remove]");
  if (!removeButton) return;
  clearChinaPhoto(removeButton.closest("form"));
});

document.querySelector("[data-china-preorder-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type='submit']");
  try {
    await prepareChinaPhoto(form);
  } catch (error) {
    alert(error.message);
    return;
  }
  const payload = chinaPreorderPayload(form);
  if (!plainText(payload.supplier_name)) {
    alert("Оберіть постачальника.");
    return;
  }
  if (!plainText(payload.item_name) && !plainText(payload.request_text)) {
    alert("Укажите деталь или текст запроса.");
    return;
  }
  hideChinaCreatedLink(form);
  button.disabled = true;
  button.textContent = "Создаю...";
  try {
    if(!await confirmSupplierPreview(payload))return;
    const result = await createChinaPreorder(payload);
    const contextOrder = state.chinaOrderContext?.orderId
      ? (result.order || (state.orders || []).find((item) => item.id === state.chinaOrderContext.orderId))
      : null;
    if (contextOrder) setChinaOrderContext(contextOrder);
    form.reset();
    clearChinaPhoto(form);
    const custom = document.querySelector("[data-china-custom-supplier]");
    if (custom) custom.hidden = true;
    if (contextOrder) fillChinaPreorderFormFromOrder(form, contextOrder);
    await Promise.all([loadChinaPreorders(), loadOrders(), loadSupplierDirectory()]);
    const link = result.supplier_request?.supplier_url || result.supplier_request?.supplier_link || "";
    if (link) {
      navigator.clipboard?.writeText(link).catch(() => null);
      showChinaCreatedLink(form, link);
    } else {
      alert("Запит у Китай создан.");
    }
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Запит у Китай";
  }
});
document.querySelector("[data-export]")?.addEventListener("click", async (event) => {
  event.preventDefault();
  try {
    const csv = await api(orderExportUrl(), {
      headers: { accept: "text/csv" },
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `evline-orders-${state.range}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert(error.message);
  }
});
document.querySelector("[data-google-ads-export]")?.addEventListener("click", async (event) => {
  event.preventDefault();
  try {
    const csv = await api(`/api/admin/google-ads/conversions?format=csv&range=${encodeURIComponent(state.range)}`, {
      headers: { accept: "text/csv" },
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `evline-google-ads-conversions-${state.range}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert(error.message);
  }
});

document.querySelector("[data-google-ads-keywords-export]")?.addEventListener("click", async (event) => {
  event.preventDefault();
  const level = document.querySelector("[data-google-ads-keywords-level]")?.value || "all";
  try {
    const csv = await api(`/api/admin/google-ads/keywords?format=csv&range=${encodeURIComponent(state.range)}&level=${encodeURIComponent(level)}`, {
      headers: { accept: "text/csv" },
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `evline-google-ads-keywords-${level}-${state.range}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    alert(error.message);
  }
});

document.querySelector("[data-google-ads-keywords-level]")?.addEventListener("change", async () => {
  const googleAdsKeywordsExport = document.querySelector("[data-google-ads-keywords-export]");
  const level = document.querySelector("[data-google-ads-keywords-level]")?.value || "all";
  if (googleAdsKeywordsExport) {
    googleAdsKeywordsExport.href = `/api/admin/google-ads/keywords?format=csv&range=${encodeURIComponent(state.range)}&level=${encodeURIComponent(level)}`;
  }
  await loadGoogleAdsKeywords();
});

document.querySelector("[data-google-ads-backfill]")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  button.textContent = "Готую...";
  try {
    const result = await api("/api/admin/google-ads/conversions", {
      method: "POST",
      body: JSON.stringify({ action: "backfill", range: state.range, limit: 500 }),
    });
    await loadGoogleAds();
    alert(`Підготовлено: ${result.queued || 0}. Перевірено замовлень: ${result.processed || 0}.`);
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
    button.textContent = "Підготувати з CRM";
  }
});

async function runGoogleAdsApiAction(action, button) {
  const defaultText = button.textContent;
  button.disabled = true;
  button.textContent = action === "validate" ? "Перевіряю..." : "Відправляю...";
  try {
    const result = await api("/api/admin/google-ads/conversions", {
      method: "POST",
      body: JSON.stringify({ action, limit: 100 }),
    });
    await loadGoogleAds();
    if (result.missing_config?.length) {
      alert(`Не вистачає налаштувань Google Ads: ${result.missing_config.map((item) => item.name).join(", ")}`);
      return;
    }
    const checked = result.validated || 0;
    const uploaded = result.uploaded || 0;
    const failed = result.failed || 0;
    alert(
      action === "validate"
        ? `Перевірка Google Ads API: валідно ${checked}, помилок ${failed}.`
        : `Відправка Google Ads: відправлено ${uploaded}, помилок ${failed}.`
    );
  } catch (error) {
    let message = error.message;
    try {
      const parsed = JSON.parse(message);
      if (parsed.missing_config?.length) {
        message = `Не вистачає налаштувань Google Ads: ${parsed.missing_config.map((item) => item.name).join(", ")}`;
      } else if (parsed.error) {
        message = parsed.error;
      }
    } catch {
      // Keep the original fetch error text.
    }
    alert(message);
  } finally {
    button.disabled = false;
    button.textContent = defaultText;
  }
}

document.querySelector("[data-google-ads-validate]")?.addEventListener("click", (event) => {
  runGoogleAdsApiAction("validate", event.currentTarget);
});

document.querySelector("[data-google-ads-upload]")?.addEventListener("click", (event) => {
  if (!confirm("Відправити готові конверсії у Google Ads?")) return;
  runGoogleAdsApiAction("upload", event.currentTarget);
});
document.querySelector("#range")?.addEventListener("change", refresh);
document.querySelector("#status-filter")?.addEventListener("change", reloadFilteredOrders);
document.querySelector("#type-filter")?.addEventListener("change", reloadFilteredOrders);
document.querySelector("#search")?.addEventListener("input", () => {
  syncFilterMenuButtons();
  clearTimeout(window.__searchTimer);
  window.__searchTimer = setTimeout(reloadFilteredOrders, 250);
});

document.querySelector("[data-orders]")?.addEventListener("click", async (event) => {
  const paymentButton=event.target.closest('[data-order-payment]');
  if(paymentButton){await orderPaymentPicker.toggle(paymentButton);return;}
  const deleteButton = event.target.closest("[data-delete-order]");
  if (deleteButton) {
    deleteButton.disabled = true;
    deleteButton.setAttribute("aria-busy", "true");
    try {
      const deleted = await deleteOrder(deleteButton.dataset.deleteOrder, deleteButton.dataset.deleteOrderNumber || "це замовлення");
      if (!deleted) {
        deleteButton.disabled = false;
        deleteButton.removeAttribute("aria-busy");
      }
    } catch (error) {
      alert(error.message);
      deleteButton.disabled = false;
      deleteButton.removeAttribute("aria-busy");
    }
    return;
  }

  const chinaButton = event.target.closest("[data-order-to-china]");
  if (chinaButton) {
    startChinaPreorderFromOrder(chinaButton.dataset.orderToChina);
    return;
  }

  const supplierDocumentsButton=event.target.closest('[data-order-supplier-documents]');
  if (supplierDocumentsButton) {
    openOrder(supplierDocumentsButton.dataset.orderSupplierDocuments).then(()=>{
      setOrderEditorTab('payment');
      document.querySelector('[data-supplier-documents]')?.scrollIntoView({block:'start'});
    }).catch(error=>alert(error.message));
    return;
  }
  const openButton = event.target.closest("[data-open-order]");
  if (openButton) {
    openOrder(openButton.dataset.openOrder).catch((error) => alert(error.message));
    return;
  }

  if (event.target.closest("a")) return;

  const row = event.target.closest("[data-order-id]");
  if (!row) return;
  openOrder(row.dataset.orderId).catch((error) => alert(error.message));
});

async function handleChinaPreorderClick(event) {
  const deleteButton = event.target.closest("[data-delete-china-preorder]");
  if (deleteButton) {
    deleteButton.disabled = true;
    deleteButton.setAttribute("aria-busy", "true");
    try {
      const deleted = await deleteChinaPreorder(
        deleteButton.dataset.deleteChinaPreorder || "",
        deleteButton.dataset.deleteChinaPreorderNumber || "запрос"
      );
      if (!deleted) {
        deleteButton.disabled = false;
        deleteButton.removeAttribute("aria-busy");
      }
    } catch (error) {
      alert(error.message);
      deleteButton.disabled = false;
      deleteButton.removeAttribute("aria-busy");
    }
    return;
  }

  const openPreorderButton = event.target.closest("[data-china-open-preorder]");
  if (openPreorderButton) {
    const requestId = openPreorderButton.dataset.chinaOpenPreorder || "";
    openPreorderButton.disabled = true;
    try {
      await loadChinaPreorders();
      markChinaSupplierActivitySeen(requestId);
      setChinaPreorderPanelOpen(true, requestId);
      rememberView({part:requestId});
      renderChinaPreorders();
    } catch (error) {
      alert(error.message);
    } finally {
      openPreorderButton.disabled = false;
    }
    return;
  }

  const openButton = event.target.closest("[data-open-order]");
  if (openButton) {
    setChinaPreorderPanelOpen(false);
    state.orderEditorTab = "suppliers";
    setActiveTab("orders");
    openOrder(openButton.dataset.openOrder).catch((error) => alert(error.message));
    return;
  }

  const copyButton = event.target.closest("[data-copy-supplier-link]");
  if (copyButton) {
    const value = copyButton.dataset.copySupplierLink || "";
    navigator.clipboard?.writeText(value).then(() => {
      const original = copyButton.textContent;
      copyButton.textContent = "Скопировано";
      setTimeout(() => { copyButton.textContent = original; }, 1500);
    });
    return;
  }

  const replyButton = event.target.closest("[data-china-reply]");
  if (replyButton) {
    const requestId = replyButton.dataset.chinaReply || "";
    const card = replyButton.closest("[data-china-preorder]");
    const textarea = card?.querySelector("[data-china-reply-text]");
    const fileInput = card?.querySelector("[data-china-reply-file]");
    const managerComment = plainText(textarea?.value);
    const hasAttachment = Boolean(fileInput?.files?.[0]);
    if (!managerComment && !hasAttachment) {
      alert("Добавьте сообщение или файл поставщику.");
      (textarea || fileInput)?.focus();
      return;
    }
    replyButton.disabled = true;
    replyButton.textContent = "Отправляю...";
    try {
      const payload = { manager_comment: managerComment };
      await appendChinaReplyAttachmentPayload(card, payload);
      const result = await api(`/api/admin/supplier-requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      if(textarea)textarea.value="";if(fileInput)fileInput.value="";
      state.chinaPreorders = result.preorders || state.chinaPreorders;
      renderChinaPreorders();
      renderChinaPreorderPanel();
      await loadOrders();
      await refreshAuditLogIfOpen();
    } catch (error) {
      alert(error.message);
      replyButton.disabled = false;
      replyButton.textContent = "Надіслати";
    }
    return;
  }

  const paymentButton = event.target.closest("[data-china-send-payment]");
  if (!paymentButton) return;
  const requestId = paymentButton.dataset.chinaSendPayment || "";
  const bundle = (state.chinaPreorders || []).find((item) => item.request?.id === requestId) || {};
  const chosen=paymentButton.closest("[data-china-preorder]")?.querySelector("[data-offer-for-payment]")?.value;
  const quote = bundle.quotes?.find(v=>v.id===chosen)||selectedSupplierQuote(bundle)||{};
  const request = bundle.request || {};
  const confirmText = [
    "Клієнт погодив ціну?",
    "",
    `Постачальник: ${request.supplier_name || "-"}`,
    chinaQuoteChatText(quote),
    `Разом: ${supplierAmount(quote.price_cny, "CNY")}`,
    "Після підтвердження запит на оплату надійде в Telegram.",
  ].join("\n");
  if (!confirm(confirmText)) return;
  paymentButton.disabled = true;
  paymentButton.textContent = "Отправляю...";
  try {
    const result = await api(`/api/admin/supplier-requests/${encodeURIComponent(requestId)}/send-payment`, {
      method: "POST",
      body: JSON.stringify({ quote_id: quote.id || "", client_approved: true }),
    });
    state.chinaPreorders = result.preorders || state.chinaPreorders;
    renderChinaPreorders();
    renderChinaPreorderPanel();
    await loadOrders();
    await refreshAuditLogIfOpen();
    alert("Запит на оплату надіслано в Telegram.");
  } catch (error) {
    alert(error.message);
    paymentButton.disabled = false;
    paymentButton.textContent = "Оплата постачальнику";
  }
}

document.querySelector("[data-china-preorders]")?.addEventListener("click", handleChinaPreorderClick);
document.querySelector("[data-china-preorder-panel]")?.addEventListener("click", handleChinaPreorderClick);

document.addEventListener("click", (event) => {
  if (event.target.closest('[data-repeat-order]')) { repeatSelectedOrder(); return; }
  if (!event.target.closest("[data-close-order]")) return;
  if(closeOrderDetail({clearSelection:true}))history.state?.detail?history.back():rememberView({},true);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-market-lookup-close]")) return;
  closeMarketLookup();
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-china-request-close]")) return;
  setChinaRequestPanelOpen(false);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-china-preorder-close]")) return;
  setChinaPreorderPanelOpen(false);
  history.state?.detail?history.back():rememberView({},true);
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-audit-close]")) return;
  setAuditLogOpen(false);
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (document.body.classList.contains("market-lookup-open")) {
    closeMarketLookup();
    return;
  }
  if (document.body.classList.contains("audit-log-open")) {
    setAuditLogOpen(false);
    return;
  }
  if (document.body.classList.contains("china-preorder-open")) {
    setChinaPreorderPanelOpen(false);
    return;
  }
  if (document.body.classList.contains("china-request-open")) {
    setChinaRequestPanelOpen(false);
    return;
  }
  if (document.body.classList.contains("order-detail-open")) {
    closeOrderDetail({ clearSelection: true });
  }
});

document.querySelector("[data-market-lookup-panel]")?.addEventListener("input", (event) => {
  const field = event.target;
  if (!field.matches("[data-market-lookup-form] input")) return;
  if (field.name === "car") state.marketLookup.draft.car = field.value;
  if (field.name === "vin") state.marketLookup.draft.vin = field.value;
  if (field.name === "query") state.marketLookup.draft.query = field.value;
  if (field.name === "part_number") state.marketLookup.draft.partNumber = field.value;
});

document.querySelector("[data-market-lookup-panel]")?.addEventListener("submit", async (event) => {
  if (!event.target.matches("[data-market-lookup-form]")) return;
  event.preventDefault();
  const formData = new FormData(event.target);
  state.marketLookup.draft = {
    car: plainText(formData.get("car")),
    vin: plainText(formData.get("vin")).toUpperCase(),
    query: plainText(formData.get("query")),
    partNumber: plainText(formData.get("part_number")),
  };
  if (!state.marketLookup.draft.query && !state.marketLookup.draft.partNumber) {
    state.marketLookup.error = "Вкажіть запчастину або артикул.";
    renderMarketLookup();
    return;
  }
  await runMarketLookup();
});

document.querySelector("[data-market-lookup-panel]")?.addEventListener("change", (event) => {
  if (!event.target.matches("[data-shipping-estimate-profile], [data-shipping-estimate-vehicle], [data-shipping-estimate-packing]")) return;
  const order = marketLookupOrder();
  const settings = state.shippingEstimateSettings[order.id] || { profile: "auto", vehicle: "auto", packing: "shared" };
  if (event.target.matches("[data-shipping-estimate-profile]")) settings.profile = event.target.value;
  if (event.target.matches("[data-shipping-estimate-vehicle]")) settings.vehicle = event.target.value;
  if (event.target.matches("[data-shipping-estimate-packing]")) settings.packing = event.target.value;
  state.shippingEstimateSettings[order.id] = settings;
  updateMarketLookupShippingRoot();
});

document.querySelector("[data-market-lookup-panel]")?.addEventListener("click", async (event) => {
  const historyButton = event.target.closest("[data-market-lookup-history]");
  if (historyButton) {
    await loadMarketLookup(historyButton.dataset.marketLookupHistory);
    return;
  }

  const filterButton = event.target.closest("[data-market-filter-group]");
  if (filterButton) {
    const group = filterButton.dataset.marketFilterGroup;
    if (group === "availability" || group === "partType") {
      state.marketResearchFilters[group] = filterButton.dataset.marketFilterValue || "all";
      renderMarketLookup();
    }
    return;
  }

  const copyButton = event.target.closest("[data-market-lookup-copy]");
  if (copyButton) {
    const summary = marketSummaryText(state.marketLookup.result);
    try {
      await navigator.clipboard.writeText(summary);
      copyButton.textContent = "Скопійовано";
      setTimeout(() => { copyButton.textContent = "Скопіювати орієнтир"; }, 1400);
    } catch {
      alert(summary);
    }
    return;
  }

  if (event.target.closest("[data-market-lookup-create-order]")) {
    const form = document.querySelector("[data-manual-order-form]");
    if (!form) return;
    resetManualOrderForm();
    if (form.elements.type) form.elements.type.value = "parts";
    if (form.elements.medium) form.elements.medium.value = "phone";
    if (form.elements.car) form.elements.car.value = state.marketLookup.draft.car;
    if (form.elements.vin) form.elements.vin.value = state.marketLookup.draft.vin;
    if (form.elements.item_name) form.elements.item_name.value = state.marketLookup.draft.query || state.marketLookup.draft.partNumber;
    setManualOrderFormOpen(true);
    closeMarketLookup();
    document.querySelector("[data-manual-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    form.elements.customer_phone?.focus({ preventScroll: true });
    return;
  }

  const attachButton = event.target.closest("[data-market-lookup-attach]");
  if (attachButton) {
    const lookupId = state.marketLookup.result?.run?.id;
    const orderId = document.querySelector("[data-market-lookup-order]")?.value || "";
    if (!lookupId || !orderId) {
      alert("Оберіть замовлення для прив'язки.");
      return;
    }
    attachButton.disabled = true;
    try {
      await api("/api/admin/market-search", {
        method: "POST",
        body: JSON.stringify({ action: "attach", lookup_id: lookupId, order_id: orderId }),
      });
      state.marketLookup.result.run.linked_order_id = orderId;
      const history = state.marketLookup.history.find((run) => run.id === lookupId);
      if (history) history.linked_order_id = orderId;
      closeMarketLookup();
      await openOrder(orderId, { scroll: false });
      setOrderEditorTab("market");
    } catch (error) {
      alert(error.message);
      attachButton.disabled = false;
    }
  }
});

document.querySelector("[data-order-editor]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (orderSaving || orderDocumentsController?.isBusy() || !orderIsDirty()) return;
  const saveOrderFields = orderFieldsAreDirty();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  if (!data.id) return;
  const original=Object.fromEntries(JSON.parse(orderFormBaseline||'[]'));
  if (data.status!==original.status && !confirm(`${statusLabels[original.status]||original.status} → ${statusLabels[data.status]||data.status}${form.elements.notify_customer?.checked?' · повідомити клієнта':''}?`))return;
  for(const name of Object.keys(data))if(name!=='id'&&name!=='notify_customer'&&original[name]===data[name])delete data[name];
  data.expected_updated_at=state.selectedOrder.updated_at;
  if (!form.querySelector("[name='notify_customer']")?.checked) data.notify_customer = "0";
  const errorBox = form.querySelector("[data-order-save-error]");
  errorBox.hidden = true;
  orderSaving = true;
  form.inert = true;
  updateOrderSaveState();
  try {
    // Saving only an attachment must not change prices, statuses or send customer messages.
    if (await orderDocumentsController?.savePending() === false) return;
    if (!saveOrderFields) return;
    const result = await api(`/api/admin/orders/${encodeURIComponent(data.id)}`, {
      method: "PATCH", body: JSON.stringify(data),
    });
    state.selectedOrder = result.order;
    state.selectedEvents = result.events || [];
    state.selectedNotifications = result.notifications || state.selectedNotifications;
    state.selectedTrackingEvents = result.tracking_events || state.selectedTrackingEvents;
    state.selectedSupplierPayments = result.supplier_payments || state.selectedSupplierPayments;
    state.selectedSupplierRequests = result.supplier_requests || state.selectedSupplierRequests;
    renderOrderEditor(result.order, false);
    await refresh();
  } catch (error) {
    const box = form.querySelector("[data-order-save-error]");
    box.textContent = `Не вдалося завершити збереження: ${error.message}`;
    box.hidden = false;
  } finally {
    orderSaving = false;
    form.inert = false;
    updateOrderSaveState();
  }
});

document.querySelector("[data-order-editor]")?.addEventListener("input", (event) => {
  queueMicrotask(updateOrderSaveState);
  if (state.selectedOrder?.id && event.target.matches("[data-market-query], [data-market-part-number], [data-market-car]")) {
    const draft = marketDraft(state.selectedOrder);
    if (event.target.matches("[data-market-car]")) draft.car = event.target.value;
    if (event.target.matches("[data-market-query]")) draft.query = event.target.value;
    if (event.target.matches("[data-market-part-number]")) draft.partNumber = event.target.value;
  }
  if (event.target.matches("[data-shipping-carrier-custom-input]")) {
    applyShippingSelection(event.currentTarget, { overwriteCost: false });
  }
  if (event.target.matches("[data-shipping-weight], [data-shipping-volume]")) {
    applyShippingSelection(event.currentTarget, { overwriteCost: true });
  }
});

document.querySelector("[data-order-editor]")?.addEventListener("change", (event) => {
  queueMicrotask(updateOrderSaveState);
  if (state.selectedOrder?.id && event.target.matches("[data-shipping-estimate-profile], [data-shipping-estimate-vehicle], [data-shipping-estimate-packing]")) {
    const settings = state.shippingEstimateSettings[state.selectedOrder.id] || { profile: "auto", vehicle: "auto", packing: "shared" };
    if (event.target.matches("[data-shipping-estimate-profile]")) settings.profile = event.target.value;
    if (event.target.matches("[data-shipping-estimate-vehicle]")) settings.vehicle = event.target.value;
    if (event.target.matches("[data-shipping-estimate-packing]")) settings.packing = event.target.value;
    state.shippingEstimateSettings[state.selectedOrder.id] = settings;
    updateShippingEstimateRoot(state.selectedOrder);
    return;
  }
  if (event.target.matches("[data-supplier-payment-supplier]")) {
    syncSupplierCustomField(event.currentTarget);
  }
  if (event.target.matches("[data-supplier-request-supplier]")) {
    syncSupplierRequestCustomField(event.currentTarget);
  }
  if (event.target.matches("[data-shipping-carrier], [data-shipping-mode], [name='tracking_number'], [data-shipping-carrier-custom-input]")) {
    applyShippingSelection(event.currentTarget, { overwriteCost: true });
  }
});

document.addEventListener("click", event => {
  const button = event.target.closest("[data-estimate-mode]");
  if (!button || !state.shippingPricelist) return;
  const lookup = button.closest("[data-market-lookup-panel]");
  const order = lookup ? marketLookupOrder() : state.selectedOrder;
  if (!order) return;
  (state.shippingEstimateSettings[order.id] ||= {profile:"auto",vehicle:"auto",packing:"shared"}).mode = button.dataset.estimateMode;
  if (lookup) updateMarketLookupShippingRoot();
  else updateShippingEstimateRoot(order);
});

document.querySelector("[data-order-editor]")?.addEventListener("click", async (event) => {
  const documentButton = event.target.closest("[data-order-documents]");
  if (documentButton) {
    if (orderSaving || orderDocumentsController?.isBusy()) return;
    if (orderIsDirty()) { alert("Спочатку збережіть зміни замовлення, щоб вони потрапили в документи."); return; }
    const mode = documentButton.dataset.orderDocuments === 'agreement' ? 'agreement' : 'invoice';
    if (state.selectedOrder?.id) location.href = `/admin/documents/?order=${encodeURIComponent(state.selectedOrder.id)}&mode=${mode}`;
    return;
  }
  if (event.target.closest("[data-open-supplier-payment]")) {
    setOrderEditorTab("payment");
    event.currentTarget.querySelector("[data-supplier-payment-supplier]")?.focus();
    return;
  }
  const supplierButton = event.target.closest("[data-order-to-china]");
  if (supplierButton) { startChinaPreorderFromOrder(supplierButton.dataset.orderToChina); return; }
  const tabButton = event.target.closest("[data-order-tab]");
  if (tabButton) {
    setOrderEditorTab(tabButton.dataset.orderTab);
    return;
  }

  const marketRefreshButton = event.target.closest("[data-market-refresh]");
  if (marketRefreshButton && state.selectedOrder?.id) {
    const draft = marketDraft(state.selectedOrder);
    marketRefreshButton.disabled = true;
    try {
      await refreshMarketResearch(state.selectedOrder.id, {
        query: draft.query,
        part_number: draft.partNumber,
        car: draft.car,
      });
    } catch (error) {
      alert(error.message);
    }
    return;
  }

  const marketFilter = event.target.closest("[data-market-filter-group]");
  if (marketFilter) {
    const group = marketFilter.dataset.marketFilterGroup;
    if (group === "availability" || group === "partType") {
      state.marketResearchFilters[group] = marketFilter.dataset.marketFilterValue || "all";
      updateMarketResearchRoot();
    }
    return;
  }

  const copyMarketSummaryButton = event.target.closest("[data-copy-market-summary]");
  if (copyMarketSummaryButton && state.selectedOrder?.id) {
    const summary = marketSummaryText(state.marketResearchByOrder[state.selectedOrder.id]);
    try {
      await navigator.clipboard.writeText(summary);
      const original = copyMarketSummaryButton.textContent;
      copyMarketSummaryButton.textContent = "Скопійовано";
      setTimeout(() => { copyMarketSummaryButton.textContent = original; }, 1400);
    } catch {
      alert(summary);
    }
    return;
  }

  const deleteButton = event.target.closest("[data-delete-order]");
  if (deleteButton) {
    deleteButton.disabled = true;
    deleteButton.setAttribute("aria-busy", "true");
    try {
      const deleted = await deleteOrder(deleteButton.dataset.deleteOrder, deleteButton.dataset.deleteOrderNumber || "це замовлення");
      if (!deleted) {
        deleteButton.disabled = false;
        deleteButton.removeAttribute("aria-busy");
      }
    } catch (error) {
      alert(error.message);
      deleteButton.disabled = false;
      deleteButton.removeAttribute("aria-busy");
    }
    return;
  }

  const notifyManagerButton = event.target.closest("[data-notify-manager]");
  if (notifyManagerButton) {
    notifyManagerButton.disabled = true;
    notifyManagerButton.textContent = "Надсилаю...";
    try {
      const result = await api(`/api/admin/orders/${encodeURIComponent(notifyManagerButton.dataset.notifyManager)}/notify-manager`, {
        method: "POST",
        body: "{}",
      });
      state.selectedEvents = result.events || state.selectedEvents;
      if (state.selectedOrder?.id) await loadOrder(state.selectedOrder.id);
      await loadOrders();
      await refreshAuditLogIfOpen();
      alert("Заявку надіслано менеджеру в Telegram.");
    } catch (error) {
      alert(error.message);
    } finally {
      notifyManagerButton.disabled = false;
      notifyManagerButton.textContent = "Надіслати менеджеру в Telegram";
    }
    return;
  }

  const copySupplierLinkButton = event.target.closest("[data-copy-supplier-link]");
  if (copySupplierLinkButton) {
    const value = copySupplierLinkButton.dataset.copySupplierLink || "";
    navigator.clipboard?.writeText(value).then(() => {
      const original = copySupplierLinkButton.textContent;
      copySupplierLinkButton.textContent = "Скопійовано";
      setTimeout(() => { copySupplierLinkButton.textContent = original; }, 1500);
    });
    return;
  }

  const createSupplierRequestButton = event.target.closest("[data-create-supplier-request]");
  if (createSupplierRequestButton) {
    const payload = collectSupplierRequestCreatePayload(event.currentTarget);
    if (!plainText(payload.supplier_name)) {
      alert("Оберіть постачальника.");
      return;
    }
    if (!plainText(payload.item_name) && !plainText(payload.request_text)) {
      alert("Вкажіть запчастину або опис запиту.");
      return;
    }
    createSupplierRequestButton.disabled = true;
    createSupplierRequestButton.textContent = "Створюю...";
    try {
      payload.car=state.selectedOrder?.car||"";
      payload.vin=state.selectedOrder?.vin||"";
      if(!await confirmSupplierPreview(payload)){createSupplierRequestButton.disabled=false;createSupplierRequestButton.textContent="Створити запит і посилання";return}
      const result = await api(`/api/admin/orders/${encodeURIComponent(createSupplierRequestButton.dataset.createSupplierRequest)}/supplier-requests`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.selectedOrder = result.order || state.selectedOrder;
      state.selectedSupplierRequests = result.supplier_requests || state.selectedSupplierRequests;
      await loadSupplierDirectory();
      state.orderEditorTab = "suppliers";
      renderOrderEditor(state.selectedOrder);
      await loadOrders();
      await refreshAuditLogIfOpen();
      const link = result.supplier_request?.supplier_url || result.supplier_request?.supplier_link || "";
      if (link) {
        navigator.clipboard?.writeText(link).catch(() => null);
        alert("Запит створено. Посилання для постачальника скопійовано.");
      } else {
        alert("Запит створено.");
      }
    } catch (error) {
      alert(error.message);
      createSupplierRequestButton.disabled = false;
      createSupplierRequestButton.textContent = "Створити запит і посилання";
    }
    return;
  }

  const selectSupplierQuoteButton = event.target.closest("[data-select-supplier-quote]");
  if (selectSupplierQuoteButton) {
    const quoteId = selectSupplierQuoteButton.dataset.selectSupplierQuote || "";
    const requestId = selectSupplierQuoteButton.dataset.supplierRequestId || "";
    const supplierRequest = (state.selectedSupplierRequests || []).find((bundle) => bundle.request?.id === requestId) || {};
    const quote = (supplierRequest.quotes || []).find((item) => item.id === quoteId) || {};
    const request = supplierRequest.request || {};
    const confirmText = [
      "Клієнт погодив ціну?",
      "",
      `Постачальник: ${request.supplier_name || "-"}`,
      `Сума: ${supplierAmount(quote.price_cny, "CNY")}`,
      "Після підтвердження запит на оплату піде в Telegram.",
    ].join("\n");
    if (!confirm(confirmText)) return;
    selectSupplierQuoteButton.disabled = true;
    selectSupplierQuoteButton.textContent = "Відправляю...";
    try {
      const result = await api(`/api/admin/supplier-quotes/${encodeURIComponent(selectSupplierQuoteButton.dataset.selectSupplierQuote)}/select`, {
        method: "POST",
        body: JSON.stringify({ client_approved: true }),
      });
      state.selectedOrder = result.order || state.selectedOrder;
      state.selectedSupplierRequests = result.supplier_requests || state.selectedSupplierRequests;
      state.selectedSupplierPayments = result.supplier_payments || state.selectedSupplierPayments;
      state.orderEditorTab = "suppliers";
      renderOrderEditor(state.selectedOrder);
      await loadOrders();
      await refreshAuditLogIfOpen();
      alert("Запит на оплату відправлено в Telegram.");
    } catch (error) {
      alert(error.message);
      selectSupplierQuoteButton.disabled = false;
      selectSupplierQuoteButton.textContent = "Відправити на оплату";
    }
    return;
  }

  const createSupplierPaymentButton = event.target.closest("[data-create-supplier-payment]");
  if (createSupplierPaymentButton) {
    const payload = collectSupplierPaymentCreatePayload(event.currentTarget);
    if (!plainText(payload.supplier_name)) {
      alert("Оберіть постачальника.");
      return;
    }
    if (!Number.isFinite(Number(payload.requested_amount)) || Number(payload.requested_amount) <= 0) {
      alert("Вкажіть суму оплати постачальнику.");
      return;
    }
    createSupplierPaymentButton.disabled = true;
    createSupplierPaymentButton.textContent = "Надсилаю в Telegram...";
    try {
      const result = await api(`/api/admin/orders/${encodeURIComponent(createSupplierPaymentButton.dataset.createSupplierPayment)}/supplier-payments`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      state.selectedOrder = result.order || state.selectedOrder;
      state.selectedSupplierPayments = result.supplier_payments || state.selectedSupplierPayments;
      await loadSupplierDirectory();
      renderOrderEditor(state.selectedOrder);
      await loadOrders();
      await refreshAuditLogIfOpen();
      if (result.supplier_payment?.migrated_from_chat_id && result.supplier_payment?.request_chat_id) {
        alert(`Запит на оплату надіслано в Telegram.\n\nTelegram змінив ID групи оплат. Оновіть TELEGRAM_PAYMENTS_CHAT_ID у Cloudflare на:\n${result.supplier_payment.request_chat_id}`);
      } else {
        alert("Запит на оплату надіслано в Telegram.");
      }
    } catch (error) {
      alert(error.message);
      createSupplierPaymentButton.disabled = false;
      createSupplierPaymentButton.textContent = "Надіслати запит на оплату в Telegram";
    }
    return;
  }

  const updateSupplierPaymentButton = event.target.closest("[data-update-supplier-payment]");
  if (updateSupplierPaymentButton) {
    const card = updateSupplierPaymentButton.closest("[data-supplier-payment-card]");
    if (!card) return;
    updateSupplierPaymentButton.disabled = true;
    updateSupplierPaymentButton.textContent = "Оновлюю...";
    try {
      const result = await api(`/api/admin/supplier-payments/${encodeURIComponent(updateSupplierPaymentButton.dataset.updateSupplierPayment)}`, {
        method: "PATCH",
        body: JSON.stringify(collectSupplierPaymentUpdatePayload(card)),
      });
      state.selectedOrder = result.order || state.selectedOrder;
      state.selectedSupplierPayments = result.supplier_payments || state.selectedSupplierPayments;
      renderOrderEditor(state.selectedOrder);
      await loadOrders();
      await refreshAuditLogIfOpen();
      alert("Оплату оновлено.");
    } catch (error) {
      alert(error.message);
      updateSupplierPaymentButton.disabled = false;
      updateSupplierPaymentButton.textContent = "Оновити оплату";
    }
    return;
  }

  const syncButton = event.target.closest("[data-sync-tracking]");
  if (syncButton) {
    syncButton.disabled = true;
    syncButton.textContent = "Перевіряю...";
    try {
      const result = await api(`/api/admin/tracking/${encodeURIComponent(syncButton.dataset.syncTracking)}`, {
        method: "POST",
        body: "{}",
      });
      if (!result.ok) throw new Error(result.error || "Не вдалося оновити трекінг");
      if (state.selectedOrder?.id) await loadOrder(state.selectedOrder.id);
      await loadOrders();
      await refreshAuditLogIfOpen();
      alert(result.status === "updated" ? "Трекінг оновлено." : "Нових статусів у перевізника немає.");
    } catch (error) {
      alert(error.message);
    } finally {
      syncButton.disabled = false;
      syncButton.textContent = "Оновити трекінг";
    }
    return;
  }

  const settingsButton = event.target.closest("[data-open-shipping-settings]");
  if (settingsButton) {
    setActiveTab("delivery");
    return;
  }
  const button = event.target.closest("[data-retry-notification]");
  if (!button) return;
  button.disabled = true;
  const notificationId = button.dataset.retryNotification;
  try {
    await api(`/api/admin/notifications/${encodeURIComponent(notificationId)}/retry`, {
      method: "POST",
      body: "{}",
    });
    if (state.selectedOrder?.id) await loadOrder(state.selectedOrder.id);
  } catch (error) {
    alert(error.message);
  } finally {
    button.disabled = false;
  }
});

document.querySelector("[data-new-shipping-carrier]")?.addEventListener("click", () => {
  fillShippingForm("");
});
document.querySelector("[data-close-shipping-form]")?.addEventListener("click", () => {
  document.querySelector("[data-shipping-form]").hidden = true;
});

document.querySelector("[data-shipping-list]")?.addEventListener("click", (event) => {
  const button = event.target.closest("[data-edit-shipping-carrier]");
  if (!button) return;
  fillShippingForm(button.dataset.editShippingCarrier);
});

document.querySelector("[data-shipping-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = shippingFormPayload(event.currentTarget);
  const method = payload.id && persistedCarrierById(payload.id) ? "PATCH" : "POST";
  const data = await api("/api/admin/shipping", {
    method,
    body: JSON.stringify(payload),
  });
  state.shipping = {
    carriers: data.carriers || [],
    rates: data.rates || [],
    migrationRequired: Boolean(data.migration_required),
  };
  renderShippingDirectory();
  fillShippingForm(payload.id || data.carriers?.[0]?.id || "");
  if (state.selectedOrder) renderOrderEditor(state.selectedOrder);
  await refreshAuditLogIfOpen();
});

document.querySelector("[data-cost-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  await api("/api/admin/costs", {
    method: "POST",
    body: JSON.stringify(data),
  });
  event.currentTarget.reset();
  await refresh();
});

let restoring=false;
function rememberView({order='',part=''},replace=false){
  if(restoring)return;
  const url=new URL(location.href);
  for(const [k,v] of Object.entries({tab:state.activeTab,order,part})) v?url.searchParams.set(k,v):url.searchParams.delete(k);
  if(url.href===location.href&&!replace)return;
  if(!replace)history.replaceState({...history.state,scroll:scrollY,orderFilters:readOrderFilters(document,state.range)},'');
  history[replace?'replaceState':'pushState']({crm:true,detail:!!(order||part)&&!replace,orderFilters:readOrderFilters(document,state.range)},'',url);
}
function restoreFilters(f){
  if(!f)return;
  document.querySelector('#search').value=f.q||'';
  document.querySelector('#status-filter').value=f.status||'all';
  document.querySelector('#type-filter').value=f.type||'all';
  document.querySelector('[data-payment-source]').value='payment_status' in f?'customer':'supplier';
  document.querySelector('[data-shipped-only]').checked=f.shipped_only==='1';
  document.querySelectorAll('[data-work-filter]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.workFilter===f.work)));
  syncPaymentSource(document);
  for(const [key,value] of [['payment',f.payment_status||f.supplier_payment_status],['shipping',f.shipping_mode]]){
    const el=[...document.querySelectorAll('[data-order-filter]')].find(b=>b.dataset.orderFilter===key&&b.value===value);
    if(el)selectOrderFilter(document,el);
  }
  updateFilterCount();
}
restoreFilters(history.state?.orderFilters);
setActiveTab(state.activeTab);
if(!location.hash&&!returnUrl.searchParams.has('order')&&!returnUrl.searchParams.has('part'))rememberView({},true);
window.addEventListener('popstate',async event=>{
  if(location.hash.startsWith('#accounting'))return;
  const params=new URLSearchParams(location.search);
  if(!params.has('tab'))return;
  if(!allowDiscardOrder()){history.forward();return}
  restoring=true;
  try{
    if(document.body.classList.contains('order-detail-open'))closeOrderDetail({clearSelection:true,force:true});
    setChinaPreorderPanelOpen(false);
    if(setActiveTab(params.get('tab'))===false)return;
    if(state.activeTab==='orders'&&event.state?.orderFilters){
      restoreFilters(event.state.orderFilters);
      await loadOrders();
    }
    if(params.get('order'))await openOrder(params.get('order'));
    if(params.get('part'))setChinaPreorderPanelOpen(true,params.get('part'));
    window.scrollTo(0,event.state?.scroll||0);
  }catch(err){alert(err.message)}finally{restoring=false}
});
function toggleMore(on){
  document.querySelector('.admin-tabs').classList.toggle('expanded',on);
  document.querySelector('.ux-more').setAttribute('aria-expanded',String(on));
}
document.querySelector('.ux-more').onclick=e=>toggleMore(e.currentTarget.getAttribute('aria-expanded')!=='true');
for(const name of ['summary','filters']){
  const btn=document.querySelector('.ux-'+name);
  btn.onclick=()=>btn.setAttribute('aria-expanded',String(btn.getAttribute('aria-expanded')!=='true'));
}
function updateFilterCount(){
  const count=document.querySelectorAll('[data-order-filter][aria-pressed=true]:not([value=all]),[data-shipped-only]:checked').length+
    [...document.querySelectorAll('[data-admin-view=orders] .filters select')].filter(x=>x.value&&x.value!=='all').length;
  const btn=document.querySelector('.ux-filters');
  btn.textContent='Фільтри'+(count?' · '+count:'')+(btn.getAttribute('aria-expanded')==='true'?' ▴':' ▾');
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-admin-view=orders]'))updateFilterCount();
  const pager=e.target.closest('[data-china-page]');
  if(pager&&!chinaPreordersLoading){chinaPage=Math.max(0,chinaPage+Number(pager.dataset.chinaPage));loadChinaPreorders().catch(err=>alert(err.message))}
});
document.addEventListener('change',event=>{
  if(event.target.closest('[data-china-preorder-detail] select'))event.target.dataset.edited='true';
  updateFilterCount();
});
updateFilterCount();
document.querySelector('[data-order-editor]')?.addEventListener('click',event=>{
  const button=event.target.closest('[data-sd-payment-open]');
  if (!button) return;
  const root=document.querySelector('[data-supplier-documents]');
  root?.dispatchEvent(new CustomEvent('sd:payment',{detail:button.dataset.sdPaymentOpen}));
});
setAuthVisible(!adminToken());
syncFilterMenuButtons();
if (adminToken()) refresh();

document.addEventListener("click", (event) => {
  const inviteButton = event.target.closest("[data-copy-tg-invite], [data-copy-tg-link]");
  if (!inviteButton) return;
  const wrap = inviteButton.closest(".tg-connect");
  const textarea = wrap?.querySelector("[data-tg-invite-text]");
  if (!textarea) return;
  const full = textarea.value;
  const link = (full.match(/https:\/\/t\.me\/\S+/) || [full])[0];
  const value = inviteButton.hasAttribute("data-copy-tg-invite") ? full : link;
  navigator.clipboard?.writeText(value).then(() => {
    const original = inviteButton.textContent;
    inviteButton.textContent = "Скопійовано ✓";
    setTimeout(() => { inviteButton.textContent = original; }, 1500);
  });
});

// Keep private recommendation caches isolated when another tab changes admin identity.
window.addEventListener('storage', event => {
  if (event.key !== 'evline_admin_token') return;
  state.shippingEvidence = null;
  shippingClassifier.clear();
  window.location.reload();
});

const hubEndpoint="/api/admin/supplier-hub";
const hubPost=payload=>api(hubEndpoint,{method:"POST",body:JSON.stringify(payload)});
const safe=escapeHtml;
function dialogShell(){
  const dialog=document.createElement("dialog");
  dialog.className="china-hub";
  document.body.append(dialog);
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  return dialog;
}
async function confirmSupplierPreview(payload){
  const d=dialogShell();
  d.innerHTML="<p>Готовлю перевод…</p>";
  d.showModal();
  let cn;
  try{cn=await hubPost({...payload,action:"preview",image_url:undefined})}
  catch(error){d.close();throw error}
  if(!d.open)return false;
  const fields=[["item_name","Деталь"],["request_text","Описание"],["manager_comment","Комментарий"]].filter(([key])=>plainText(payload[key]));
  d.innerHTML=`<h2>Что увидит поставщик</h2><b>${safe(payload.supplier_name)} · ${Number(payload.quantity||1)} шт.</b>
    <p>${safe([payload.car,payload.car_year,payload.vin].filter(Boolean).join(" · "))}</p>
    ${payload.image_url?supplierImageList([{image_url:payload.image_url}]):""}
    <form>${fields.map(([key,label])=>`<label>${label} · ${safe(payload[key])}<textarea required rows="2" name="${key}_cn">${safe(cn[key+"_cn"])}</textarea></label>`).join("")}
    <p data-warning></p><div><button type="button" class="admin-btn" data-cancel>Назад</button>
    <button type="submit" class="admin-btn admin-btn--primary">Передать в кабинет</button></div></form>`;
  return new Promise(resolve=>{
    d.onclose=()=>resolve(false);
    d.querySelector("[data-cancel]").onclick=()=>d.close();
    const form=d.querySelector("form");
    const check=()=>{
      const bad=[...form.querySelectorAll("textarea")].some(el=>/[а-яёіїєґ]/iu.test(el.value)||!el.value.trim());
      form.querySelector("[data-warning]").textContent=bad?"Перевод неполный. Проверьте китайский текст.":"Проверьте сторону, артикул и фото. Не передавайте контакты и цены клиента.";
      form.querySelector("[type=submit]").disabled=bad;
    };
    form.oninput=check;check();
    form.onsubmit=e=>{e.preventDefault();Object.assign(payload,Object.fromEntries(new FormData(form)));resolve(true);d.close()};
  });
}
async function hubBadge(){
  if(document.hidden||document.querySelector('[data-admin-view="china"]')?.hidden!==false)return;
  const data=await api(hubEndpoint);
  const count=data.suppliers.reduce((sum,s)=>sum+s.unread,0);
  document.querySelector("[data-hub-open]").textContent="Спільні чати"+(count?" · "+count:"");
  return data;
}
setInterval(()=>hubBadge().catch(()=>{}),30000);
document.querySelector("[data-hub-open]").onclick=async()=>{
  const d=dialogShell();
  d.innerHTML='<p>Загрузка…</p>';d.showModal();
  try{
    const {suppliers,counts}=await hubBadge();
    if(!d.open)return;
    d.innerHTML=`<div class="china-hub-head"><h2>Спільні чати</h2><button class="admin-btn" data-close>Закрыть</button></div>
      <select aria-label="Поставщик">${suppliers.map(s=>`<option value="${safe(s.id)}">${safe(s.display_name)} · продаж ${counts[s.id]||0} ${s.unread?" · новых "+s.unread:""}</option>`).join("")}</select>
      <div class="china-hub-head"><button type="button" class="pt-new" data-from-chat>+ Додати запит</button><button class="admin-btn" data-sales-open>История продаж</button><button class="admin-btn" data-link>Ссылка на кабинет</button><button class="admin-btn" data-rotate>Сменить ссылки</button></div>
      ${counts.unassigned?'<small>Без точной привязки · '+counts.unassigned+'. Не показаны партнёрам.</small>':""}
      <small data-cash-note></small><div data-log></div><form><textarea rows="2" placeholder="Сообщение на русском"></textarea>
      <div class="china-hub-head">${chinaReplyFileButton()}<button class="admin-btn admin-btn--primary" type="submit">Отправить</button></div></form>`;
    const select=d.querySelector("select"),log=d.querySelector("[data-log]"),form=d.querySelector("form");
    d.querySelector("[data-from-chat]").onclick=()=>{
      const supplier=suppliers.find(s=>s.id===select.value);
      if(!supplier)return;
      d.close();
      openChinaRequestPanel();
      const field=document.querySelector('[data-china-supplier]');
      if(!Array.from(field.options).some(o=>o.value===supplier.display_name))field.add(new Option(supplier.display_name,supplier.display_name));
      field.value=supplier.display_name;
      field.dispatchEvent(new Event('change',{bubbles:true}));
    };
    d.querySelector("[data-sales-open]").onclick=()=>previewSales(select.value);
    let link="",last="",older=false,version=0,seen="";
    d.querySelector("[data-close]").onclick=()=>d.close();
    async function refresh(before=0){
      if(!select.value||!d.open)return;
      const run=++version;
      const [room]=await Promise.all([api(hubEndpoint+"?id="+encodeURIComponent(select.value)+"&before="+before),loadCash(api)]);
      if(run!==version||!d.open)return;
      link=location.origin+room.link;
      const sig=select.value+":"+room.messages.at(-1)?.id+":"+room.seen+":"+rateKey();
      showCash(api);
      if(!before&&last===sig)return;
      if(!before)last=sig;
      const markup=room.messages.map(m=>`<article class="${m.sender==="manager"?"out":""}"><small>${m.sender==="manager"?"EVLine":safe(select.selectedOptions[0].text.split(" · ")[0])} · ${safe(shortDateTime(m.created_at))} ${m.sender==="manager"&&m.created_at<=room.seen?" · Прочитано":""}</small>
      <p>${/[一-鿿]/.test(m.ru)?"⚠ Перевод недоступен · ":""}${safe(chatPrices(m.ru,m.cn))}</p>
      ${m.cn&&m.ru!==m.cn?`<details><summary>中文</summary>${safe(m.cn)}</details>`:""}
      ${m.attachment?renderChinaChatAttachments([m.attachment]):""}
      ${m.sender==='supplier'?replyButton(chatPrices(m.ru||m.cn,m.cn)):''}</article>`).join("");
      log.querySelector("[data-older]")?.remove();
      const oldHeight=log.scrollHeight;
      log.innerHTML=(room.more?'<button class="admin-btn" data-older>Ранее</button>':"")+markup+(before?log.innerHTML:"");
      if(room.more)log.querySelector("[data-older]").onclick=()=>{older=true;refresh(room.messages[0].id).catch(e=>alert(e.message))};
      log.scrollTop=before?log.scrollHeight-oldHeight:log.scrollHeight;
      const stamp=room.messages.filter(m=>m.sender==="supplier").at(-1)?.created_at;
      if(!before&&stamp&&seen!==stamp){await hubPost({action:"read",id:select.value,seen:stamp});seen=stamp}
    }
    let previousId=select.value;
    const roomDrafts=new Map();
    select.onchange=()=>{
      const field=form.querySelector('textarea'),file=form.querySelector('input[type=file]');
      roomDrafts.set(previousId,{text:field.value,file:file?.files[0]});
      previousId=select.value;
      const saved=roomDrafts.get(previousId);
      form.reset();field.value=saved?.text||'';
      if(file){if(saved?.file){const dt=new DataTransfer();dt.items.add(saved.file);file.files=dt.files}
        file.dispatchEvent(new Event('change',{bubbles:true}))}
      last="";link="";log.innerHTML="";older=false;refresh().catch(e=>alert(e.message))};
    d.querySelector("[data-link]").onclick=async()=>{
      if(!link)return;
      try{await navigator.clipboard.writeText(link);alert("Ссылка на весь кабинет с историей скопирована")}catch{prompt("Ссылка на кабинет",link)}
    };
    d.querySelector("[data-rotate]").onclick=async()=>{
      if(!confirm("Все старые ссылки поставщика, включая отдельные заказы, перестанут работать. Продолжить?"))return;
      try{link="";await hubPost({id:select.value,action:"rotate"});await refresh();await loadChinaPreorders();renderChinaPreorderPanel();alert("Старые ссылки отозваны. Скопируйте новую ссылку.")}catch(e){alert(e.message)}
    };
    form.onsubmit=async e=>{
      e.preventDefault();select.disabled=true;form.querySelector("button").disabled=true;
      try{
        const payload={action:"message",id:select.value,message:form.querySelector("textarea").value};
        await appendChinaReplyAttachmentPayload(form,payload);
        await hubPost(payload);roomDrafts.delete(select.value);form.reset();form.querySelector("input[type=file]")?.dispatchEvent(new Event("change",{bubbles:true}));older=false;await refresh();
      }catch(err){alert(err.message)}finally{select.disabled=false;form.querySelector("button").disabled=false}
    };
    const timer=setInterval(()=>{if(older&&log.scrollHeight-log.clientHeight-log.scrollTop<30)older=false;if(!document.hidden&&!older)refresh().catch(()=>{})},12000);
    d.onclose=()=>{clearInterval(timer);hubBadge().catch(()=>{})};
    await refresh();
  }catch(error){d.close();alert(error.message)}
};
document.addEventListener("click",async e=>{
  const b=e.target.closest("[data-hub-action]");if(!b)return;
  const r=selectedChinaPreorderBundle()?.request;if(!r)return;
  const action=b.dataset.hubAction;
  const note=action==="sent"?"":prompt("Укажите дату и подтверждение фактического возврата или замены. Это не изменит бухгалтерские проводки.");
  if(action!=="sent"&&!note?.trim())return;
  b.disabled=true;
  try{await hubPost({id:r.supplier_id,thread:r.id,action,note});await loadChinaPreorders();renderChinaPreorderPanel()}
  catch(err){alert(err.message);b.disabled=false}
});

async function previewSales(id) {
  const d=dialogShell();
  d.innerHTML='<div class="china-hub-head"><h2></h2><button class="admin-btn" data-dismiss>Закрыть</button></div>'+
    '<p>历史订单 · История со стороны поставщика</p><div data-sales></div>'+
    '<div class="china-hub-head"><button class="admin-btn" data-prev>Назад</button><button class="admin-btn" data-next>Далее</button></div>';
  const log=d.querySelector("[data-sales]"), prev=d.querySelector("[data-prev]"),next=d.querySelector("[data-next]");
  let offset=0;
  d.querySelector("[data-dismiss]").onclick=()=>d.close();
  d.showModal();
  async function show(){
    prev.disabled=next.disabled=true;
    log.textContent="Загрузка…";
    try{
      const [page]=await Promise.all([api(hubEndpoint+"?"+new URLSearchParams({id,tab:"history",offset})),loadCash(api)]);
      d.querySelector("h2").textContent=page.supplier.display_name;
      log.innerHTML=page.requests.map(r=>{
        const date=(r.paid_at||r.recorded_at||"").slice(0,10);
        const title=r.item_name_cn||r.car||"配件";
        return `<article style="width:100%;max-width:100%">
          <div class="china-hub-head"><small>${safe(r.public_number)} · ${safe(date)}</small>
          <b>${safe(supplierAmount(r.paid_amount,r.paid_currency))}</b></div>
          <strong>${safe(title)} ${r.quantity?" × "+Number(r.quantity):""}</strong>
          ${r.car&&title!==r.car?"<p>"+safe(r.car)+"</p>":""}
          ${r.unit_cny!=null?"<p>单价 "+supplierAmount(r.unit_cny)+" · 运费 "+supplierAmount(r.freight_cny)+"</p>":""}
          ${r.item_name&&r.item_name!==title?"<small>"+safe(r.item_name)+"</small>":""}</article>`;
      }).join("")||"Нет оплаченных заказов";
      prev.disabled=!offset;next.disabled=!page.more;d.scrollTop=0;
    }catch(err){log.textContent=err.message}
  }
  next.onclick=()=>{offset+=30;show()};
  prev.onclick=()=>{offset=Math.max(0,offset-30);show()};
  await show();
}

document.addEventListener('click',async e=>{
 const btn=e.target.closest('[data-allocate],[data-archive-request],[data-wechat]');
 if(!btn||btn.disabled)return;
 btn.disabled=true;
 try{
   if(btn.hasAttribute('data-allocate')){
     if(orderIsDirty())throw Error('Спочатку збережіть зміни');
     const id=btn.closest('[data-supplier-payment-card]').dataset.supplierPaymentCard;
     const p=state.selectedSupplierPayments.find(x=>x.id===id);
     const checked=[...btn.closest('details').querySelectorAll('input:checked')];
     const total=checked.reduce((a,b)=>a+Math.round(Number(b.dataset.cost)*100),Math.round(p.requested_amount*100));
     if(!checked.length||total!==Math.round(p.paid_amount*100))throw Error('Сума вибраних рахунків має дорівнювати квитанції. Зараз '+supplierAmount(total/100,p.paid_currency));
     if(!confirm(`${p.supplier_name} · ${checked.length+1} рахунків · ${supplierAmount(total/100,p.paid_currency)}. Розподілити квитанцію?`))return;
     await api('/api/admin/supplier-payments/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({allocate_ids:checked.map(c=>c.value)})});
     if(state.selectedOrder?.id===p.order_id)await loadOrder(p.order_id);
     return;
   }
   const r=selectedChinaPreorderBundle()?.request;
   if(!r)return;
   if(btn.hasAttribute('data-wechat')){
     await navigator.clipboard.writeText(`您好！请在 EVLine 供应商平台查看询价单 ${r.public_number} 并回复，谢谢！`);
     btn.textContent='Скопійовано';return;
   }
   const reason=prompt('Скасувати '+r.public_number+'? Вкажіть причину. Переписка залишиться в архіві.');
   if(!reason?.trim())return;
   await api('/api/admin/supplier-requests/'+encodeURIComponent(r.id),{method:'PATCH',body:JSON.stringify({action:'archive',reason})});
   setChinaPreorderPanelOpen(false);await loadChinaPreorders();
 }catch(err){alert(err.message)}finally{btn.disabled=false}
});

// Supplier settlement fields only. Never modify the original amount or currency.
document.addEventListener('input',async event=>{
  const field=event.target.closest('[data-supplier-payment-input],[data-supplier-payment-field]');
  const box=field?.closest('[data-supplier-payment-create],.supplier-payment-card__edit');
  if(!box)return;
  await loadCash(api);
  const currency=box.querySelector('[data-supplier-payment-input="requested_currency"],[data-supplier-payment-field="paid_currency"]')?.value;
  for(const input of box.querySelectorAll('input[type=number]')){
    let hint=input.parentElement.querySelector('[data-cash-preview]');
    if(!hint){
      hint=document.createElement('small');
      hint.dataset.cashPreview='';
      input.after(hint);
    }
    hint.textContent=input.valueAsNumber>0?pair(input.valueAsNumber,currency):'';
  }
});
