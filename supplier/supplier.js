import {fixed,prepareCash,cashInfo,pair,usdPerYuan,chatPrices,rateKey} from './prices.js?v=2';
function loadRates(){
  return prepareCash(()=>supplierApi((page==='dashboard'?hubPath:itemPath())+'?cash=1'));
}
function rateNote(){
  const r=cashInfo();
  const note=r?(r.previous?L('上次汇率 · ','Последний доступный курс · ','Last available rate · '):'')+L('美元仅供参考','Доллары ориентировочно','Estimated USD')+' · '+r.cny.date+' '+r.cny.time+' · ¥1 ≈ $'+usdPerYuan().toFixed(4):
    L('暂时无法换算美元','Пересчёт временно недоступен','Conversion unavailable');
  return '<small class="cash-note">'+tx(note)+'</small>';
}
const root = document.querySelector("[data-app]");
const query = new URLSearchParams(location.search);
const pathParts = location.pathname.split("/").filter(Boolean);
const tokenFromPath = pathParts[0] === "supplier" && ["request", "dashboard"].includes(pathParts[1]) ? pathParts[2] || "" : "";
const token = document.body.dataset.token || query.get("token") || tokenFromPath || "";
const page = document.body.dataset.supplierPage || query.get("page") || (pathParts[1] === "dashboard" ? "dashboard" : "request");

let dashboardData = null;
let requestDataCache = null;



const SUPPLIER_LANG_KEY = "evline_supplier_lang_v1";
const supplierLanguages = {
  zh: { label: "中文", locale: "zh-CN", html: "zh-CN" },
  en: { label: "EN", locale: "en-US", html: "en" },
  ru: { label: "RU", locale: "ru-RU", html: "ru" },
};

const supplierI18n = {
  ru: {
    page: {
      requestTitle: "EVLine · Запрос",
      dashboardTitle: "EVLine · Кабинет поставщика",
      requestFallback: "Запрос по детали",
      supplierFallback: "Поставщик",
      dashboardRequestsTitle: "EVLine · Запросы поставщику",
    },
    status: {
      draft: "Черновик",
      sent: "Новый запрос",
      viewed: "Просмотрено",
      quoted: "Предложение отправлено",
      needs_info: "Нужно уточнение",
      no_stock: "Нет поставки",
      accepted: "Согласовано EVLine",
      purchased: "Оплачено",
      china_tracking: "Отправлено по Китаю",
      china_warehouse: "На складе в Китае",
      problem: "Проблема",
      closed: "Закрыто",
      canceled: "Отменено",
    },
    paymentLabel: {
      paid: "Оплачено",
      partial: "Частично оплачено",
      requested: "Ждёт оплаты",
      needs_review: "Скрин на проверке",
      canceled: "Отменено",
      fallback: "Оплата",
    },
    errors: {
      "price_cny is required": "Укажите цену.",
      "Supplier quote is required before payment": "Сначала поставщик должен отправить цену.",
      "Client approval is required before payment": "Перед оплатой менеджер должен подтвердить согласование с клиентом.",
      "Payment receipt is required before supplier tracking": "Трек можно внести только после подтверждения оплаты.",
      "Logistics status is available only after manager accepts a quote": "Трек можно внести только после того, как EVLine выберет предложение.",
      "Supplier request is closed": "Этот запрос уже закрыт.",
      "Supplier request not found": "Запрос не найден или ссылка устарела.",
      "Unsupported supplier status": "Этот статус сейчас недоступен.",
      "Supplier event limit reached": "Достигнут лимит обновлений по этому запросу.",
      "Tracking number is required": "Укажите трек-номер.",
      "Clarification text is required": "Напишите, что нужно уточнить.",
      "Message text is required": "Напишите сообщение.",
      "Supplier message is available only after quote": "Сообщение доступно после первого предложения.",
      "Delivery cost is not available for this supplier request": "Стоимость доставки сейчас недоступна.",
      "D1 migration 0015_supplier_delivery_cost.sql is required": "На сервере ещё не применена миграция доставки.",
      "CRM already has another tracking number": "В CRM уже указан другой трек-номер. Свяжитесь с EVLine.",
      "Supplier request does not belong to this order": "Запрос поставщику не относится к этому заказу.",
      "Supplier quote does not belong to this order": "Предложение поставщика не относится к этому заказу.",
      "Supplier quote does not belong to this supplier request": "Предложение не относится к этому запросу.",
      fallback: "Ошибка запроса",
    },
    ui: {
      send: "Отправить",
      sending: "Отправляем...",
      attachFile: "Прикрепить файл",
      noSupply: "Нет поставки",
      noSupplyTitle: "Отметить, что по позиции нет поставки",
      self: "Я",
      evline: "EVLine",
      logistics: "Логистика",
      requestData: "Данные запроса",
      dialog: "Диалог по заказу",
      quoteAnswer: "Ответ по запросу",
      payment: "Оплата",
      account: "Счёт",
      paid: "Оплачено",
      date: "Дата",
      receipts: "Скрины",
      receiptOpen: "посмотреть скрин",
      paymentConfirmed: "Оплата подтверждена",
      receiptAttached: "Скрин оплаты прикреплён",
      paymentMarkedNoReceipt: "Оплата отмечена, скрин пока не прикреплён.",
      paymentReceiptPending: "После оплаты здесь появится подтверждение.",
      price: "Цена, CNY",
      delivery: "Доставка, CNY",
      deliveryShort: "Доставка",
      days: "Срок поставки, дней",
      commentClarify: "Комментарий / уточнение",
      chinaShipping: "Отправка по Китаю",
      nextTrack: "Следующий шаг: внесите трек",
      trackAfterPayment: "Трек после оплаты",
      trackingNumber: "Трек-номер",
      save: "Сохранить",
      comment: "Комментарий",
      request: "Запрос",
      detail: "Деталь",
      back: "Назад",
      file: "Файл",
      language: "Язык",
    },
    data: {
      vin: "VIN",
      car: "Авто",
      year: "Год",
      detail: "Деталь",
      quantity: "Количество",
      description: "Описание",
      photoAlt: "Фото детали",
      noCar: "Авто не указано",
    },
    meta: {
      clarification: "Уточнение",
      quote: "Предложение",
      message: "Сообщение",
      needsInfo: "Нужно уточнение",
      reply: "Ответ",
      noSupply: "Нет поставки",
      problem: "Проблема",
      chinaTracking: "Отправлено, ждём доставку",
      chinaWarehouse: "На складе в Китае",
      tracking: "Трек: {value}",
      purchaseDays: "Срок поставки: {days} дн.",
    },
    placeholder: {
      price: "например 1200",
      delivery: "0",
      quoteComment: "цена, нюансы, условия или что нужно уточнить",
      message: "Написать сообщение по этому запросу",
      tracking: "номер отправки",
      chinaTracking: "номер отправки по Китаю",
      trackingComment: "служба, упаковка, детали",
    },
    paymentStatus: {
      paid: "оплачено EVLine",
      partial: "частично оплачено EVLine",
      receipt: "скрин оплаты прикреплён",
      pending: "ожидает оплаты EVLine",
      overpaid: "Оплачено больше счёта на +{amount} {currency}.",
      underpaid: "Оплачено меньше счёта на {amount} {currency}.",
    },
    dashboard: {
      needAnswer: "Нужно ответить",
      waitingPayment: "Ждёт оплату",
      needTrack: "Нужен трек",
      paid30: "Оплачено за 30 дней",
      work: "Работа",
      money: "Деньги",
      activeCount: "{count} активных",
      emptyWorkTitle: "Пока нет активных запросов",
      emptyWorkText: "Новые запросы EVLine появятся здесь.",
      paidOrders: "{count} оплаченных заказов",
      paidTotal: "Оплачено всего",
      waitingPaymentAmount: "Ждёт оплаты",
      ordersCount: "{count} заказов",
      noPaymentsTitle: "Оплат пока нет",
      noPaymentsText: "Когда EVLine оплатит заказ, он появится здесь.",
      sectionLabel: "Раздел кабинета",
      panelLabel: "Карточка запроса",
      receiptPresent: "скрин есть",
      requestEvline: "Запрос EVLine",
      track: "Трек",
    },
    empty: {
      supplierCabinet: "Кабинет поставщика",
      openSupplierLink: "Откройте ссылку на запрос, которую отправил менеджер EVLine.",
      openFailed: "Не удалось открыть ссылку",
    },
    validation: {
      fileReadFailed: "Не удалось прочитать файл.",
      imageOpenFailed: "Не удалось открыть изображение.",
      imageTooLargeCompress: "Файл слишком большой. Выберите изображение поменьше.",
      fileType: "Можно прикрепить PNG, JPG, WEBP или PDF.",
      pdfTooLarge: "PDF слишком большой. Максимум 5 МБ.",
      imageTooLarge: "Изображение слишком большое. Максимум 16 МБ.",
      quoteRequiredWithDelivery: "Укажите цену, доставку или комментарий.",
      quoteRequired: "Укажите цену или комментарий.",
      messageRequiredWithDelivery: "Напишите сообщение или укажите доставку.",
      messageRequired: "Напишите сообщение.",
      noSupplyConfirm: "Отметить, что по этой позиции нет поставки?",
    },
  },
  en: {
    page: {
      requestTitle: "EVLine · Request",
      dashboardTitle: "EVLine · Supplier dashboard",
      requestFallback: "Part request",
      supplierFallback: "Supplier",
      dashboardRequestsTitle: "EVLine · Supplier requests",
    },
    status: {
      draft: "Draft",
      sent: "New request",
      viewed: "Viewed",
      quoted: "Offer sent",
      needs_info: "Needs clarification",
      no_stock: "No supply",
      accepted: "Approved by EVLine",
      purchased: "Paid",
      china_tracking: "Shipped in China",
      china_warehouse: "At China warehouse",
      problem: "Issue",
      closed: "Closed",
      canceled: "Canceled",
    },
    paymentLabel: {
      paid: "Paid",
      partial: "Partially paid",
      requested: "Waiting for payment",
      needs_review: "Receipt under review",
      canceled: "Canceled",
      fallback: "Payment",
    },
    errors: {
      "price_cny is required": "Enter the price.",
      "Supplier quote is required before payment": "Please send a price first.",
      "Client approval is required before payment": "EVLine must approve the client agreement before payment.",
      "Payment receipt is required before supplier tracking": "Tracking can be added only after payment is confirmed.",
      "Logistics status is available only after manager accepts a quote": "Tracking is available only after EVLine selects the offer.",
      "Supplier request is closed": "This request is already closed.",
      "Supplier request not found": "Request not found or the link has expired.",
      "Unsupported supplier status": "This status is not available now.",
      "Supplier event limit reached": "The update limit for this request has been reached.",
      "Tracking number is required": "Enter the tracking number.",
      "Clarification text is required": "Write what needs clarification.",
      "Message text is required": "Write a message.",
      "Supplier message is available only after quote": "Messages are available after the first offer.",
      "Delivery cost is not available for this supplier request": "Delivery cost is not available now.",
      "D1 migration 0015_supplier_delivery_cost.sql is required": "The delivery migration has not been applied on the server yet.",
      "CRM already has another tracking number": "CRM already has another tracking number. Contact EVLine.",
      "Supplier request does not belong to this order": "The supplier request does not belong to this order.",
      "Supplier quote does not belong to this order": "The supplier offer does not belong to this order.",
      "Supplier quote does not belong to this supplier request": "The offer does not belong to this request.",
      fallback: "Request error",
    },
    ui: {
      send: "Send",
      sending: "Sending...",
      attachFile: "Attach file",
      noSupply: "No supply",
      noSupplyTitle: "Mark that this item cannot be supplied",
      self: "Me",
      evline: "EVLine",
      logistics: "Logistics",
      requestData: "Request details",
      dialog: "Order dialog",
      quoteAnswer: "Reply to request",
      payment: "Payment",
      account: "Invoice",
      paid: "Paid",
      date: "Date",
      receipts: "Receipts",
      receiptOpen: "view receipt",
      paymentConfirmed: "Payment confirmed",
      receiptAttached: "Payment receipt attached",
      paymentMarkedNoReceipt: "Payment is marked, receipt is not attached yet.",
      paymentReceiptPending: "Payment confirmation will appear here after payment.",
      price: "Price, CNY",
      delivery: "Delivery, CNY",
      deliveryShort: "Delivery",
      days: "Lead time, days",
      commentClarify: "Comment / clarification",
      chinaShipping: "Shipping in China",
      nextTrack: "Next step: enter tracking",
      trackAfterPayment: "Tracking after payment",
      trackingNumber: "Tracking number",
      save: "Save",
      comment: "Comment",
      request: "Request",
      detail: "Part",
      back: "Back",
      file: "File",
      language: "Language",
    },
    data: {
      vin: "VIN",
      car: "Car",
      year: "Year",
      detail: "Part",
      quantity: "Quantity",
      description: "Description",
      photoAlt: "Part photo",
      noCar: "Car not specified",
    },
    meta: {
      clarification: "Clarification",
      quote: "Offer",
      message: "Message",
      needsInfo: "Needs clarification",
      reply: "Reply",
      noSupply: "No supply",
      problem: "Issue",
      chinaTracking: "Shipped in China",
      chinaWarehouse: "At China warehouse",
      tracking: "Tracking: {value}",
      purchaseDays: "Lead time: {days} days",
    },
    placeholder: {
      price: "for example 1200",
      delivery: "0",
      quoteComment: "price, details, terms or what needs clarification",
      message: "Write a message about this request",
      tracking: "tracking number",
      chinaTracking: "domestic China tracking number",
      trackingComment: "carrier, packaging, details",
    },
    paymentStatus: {
      paid: "paid by EVLine",
      partial: "partially paid by EVLine",
      receipt: "payment receipt attached",
      pending: "waiting for EVLine payment",
      overpaid: "Paid above invoice by +{amount} {currency}.",
      underpaid: "Paid below invoice by {amount} {currency}.",
    },
    dashboard: {
      needAnswer: "Need reply",
      waitingPayment: "Waiting payment",
      needTrack: "Need tracking",
      paid30: "Paid in 30 days",
      work: "Work",
      money: "Money",
      activeCount: "{count} active",
      emptyWorkTitle: "No active requests yet",
      emptyWorkText: "New EVLine requests will appear here.",
      paidOrders: "{count} paid orders",
      paidTotal: "Paid total",
      waitingPaymentAmount: "Waiting payment",
      ordersCount: "{count} orders",
      noPaymentsTitle: "No payments yet",
      noPaymentsText: "When EVLine pays an order, it will appear here.",
      sectionLabel: "Dashboard section",
      panelLabel: "Request card",
      receiptPresent: "receipt attached",
      requestEvline: "EVLine request",
      track: "Tracking",
    },
    empty: {
      supplierCabinet: "Supplier dashboard",
      openSupplierLink: "Open the request link sent by the EVLine manager.",
      openFailed: "Could not open the link",
    },
    validation: {
      fileReadFailed: "Could not read the file.",
      imageOpenFailed: "Could not open the image.",
      imageTooLargeCompress: "The file is too large. Choose a smaller image.",
      fileType: "You can attach PNG, JPG, WEBP or PDF.",
      pdfTooLarge: "The PDF is too large. Maximum 5 MB.",
      imageTooLarge: "The image is too large. Maximum 16 MB.",
      quoteRequiredWithDelivery: "Enter price, delivery cost or comment.",
      quoteRequired: "Enter price or comment.",
      messageRequiredWithDelivery: "Write a message or enter delivery cost.",
      messageRequired: "Write a message.",
      noSupplyConfirm: "Mark that this item cannot be supplied?",
    },
  },
  zh: {
    page: {
      requestTitle: "EVLine · 询价",
      dashboardTitle: "EVLine · 供应商后台",
      requestFallback: "配件询价",
      supplierFallback: "供应商",
      dashboardRequestsTitle: "EVLine · 供应商询价",
    },
    status: {
      draft: "草稿",
      sent: "新询价",
      viewed: "已查看",
      quoted: "已报价",
      needs_info: "需要补充信息",
      no_stock: "无法供货",
      accepted: "EVLine 已确认",
      purchased: "已付款",
      china_tracking: "中国境内已发货",
      china_warehouse: "已到中国仓库",
      problem: "问题",
      closed: "已关闭",
      canceled: "已取消",
    },
    paymentLabel: {
      paid: "已付款",
      partial: "部分付款",
      requested: "等待付款",
      needs_review: "付款截图待确认",
      canceled: "已取消",
      fallback: "付款",
    },
    errors: {
      "price_cny is required": "请填写价格。",
      "Supplier quote is required before payment": "请先发送报价。",
      "Client approval is required before payment": "付款前需要 EVLine 确认客户已同意。",
      "Payment receipt is required before supplier tracking": "确认付款后才能填写运单号。",
      "Logistics status is available only after manager accepts a quote": "EVLine 选择报价后才能填写运单号。",
      "Supplier request is closed": "此询价已关闭。",
      "Supplier request not found": "未找到询价，或链接已失效。",
      "Unsupported supplier status": "当前不能使用此状态。",
      "Supplier event limit reached": "此询价的更新次数已达上限。",
      "Tracking number is required": "请填写运单号。",
      "Clarification text is required": "请填写需要补充的信息。",
      "Message text is required": "请填写消息内容。",
      "Supplier message is available only after quote": "首次报价后才能发送消息。",
      "Delivery cost is not available for this supplier request": "当前不能填写运费。",
      "D1 migration 0015_supplier_delivery_cost.sql is required": "服务器尚未应用运费迁移。",
      "CRM already has another tracking number": "CRM 中已有其他运单号，请联系 EVLine。",
      "Supplier request does not belong to this order": "此供应商询价不属于该订单。",
      "Supplier quote does not belong to this order": "此报价不属于该订单。",
      "Supplier quote does not belong to this supplier request": "此报价不属于该询价。",
      fallback: "请求错误",
    },
    ui: {
      send: "发送",
      sending: "发送中...",
      attachFile: "添加附件",
      noSupply: "无法供货",
      noSupplyTitle: "标记此配件无法供货",
      self: "我",
      evline: "EVLine",
      logistics: "物流",
      requestData: "询价信息",
      dialog: "订单沟通",
      quoteAnswer: "回复询价",
      payment: "付款",
      account: "账单",
      paid: "已付",
      date: "日期",
      receipts: "截图",
      receiptOpen: "查看截图",
      paymentConfirmed: "付款已确认",
      receiptAttached: "付款截图已上传",
      paymentMarkedNoReceipt: "已标记付款，截图暂未上传。",
      paymentReceiptPending: "付款后这里会显示确认信息。",
      price: "价格，CNY",
      delivery: "运费，CNY",
      deliveryShort: "运费",
      days: "备货周期，天",
      commentClarify: "备注 / 需要补充的信息",
      chinaShipping: "中国境内发货",
      nextTrack: "下一步：填写运单号",
      trackAfterPayment: "付款后填写运单号",
      trackingNumber: "运单号",
      save: "保存",
      comment: "备注",
      request: "询价",
      detail: "配件",
      back: "返回",
      file: "文件",
      language: "语言",
    },
    data: {
      vin: "VIN",
      car: "车型",
      year: "年份",
      detail: "配件",
      quantity: "数量",
      description: "说明",
      photoAlt: "配件照片",
      noCar: "未填写车型",
    },
    meta: {
      clarification: "补充信息",
      quote: "报价",
      message: "消息",
      needsInfo: "需要补充信息",
      reply: "回复",
      noSupply: "无法供货",
      problem: "问题",
      chinaTracking: "中国境内已发货",
      chinaWarehouse: "已到中国仓库",
      tracking: "运单号：{value}",
      purchaseDays: "备货周期：{days} 天",
    },
    placeholder: {
      price: "例如 1200",
      delivery: "0",
      quoteComment: "价格、细节、条件，或需要补充的信息",
      message: "输入此询价的消息",
      tracking: "运单号",
      chinaTracking: "中国境内运单号",
      trackingComment: "快递、包装、细节",
    },
    paymentStatus: {
      paid: "EVLine 已付款",
      partial: "EVLine 已部分付款",
      receipt: "付款截图已上传",
      pending: "等待 EVLine 付款",
      overpaid: "付款比账单多 +{amount} {currency}。",
      underpaid: "付款比账单少 {amount} {currency}。",
    },
    dashboard: {
      needAnswer: "待回复",
      waitingPayment: "待付款",
      needTrack: "待填运单号",
      paid30: "30 天已付款",
      work: "待办",
      money: "资金",
      activeCount: "{count} 个进行中",
      emptyWorkTitle: "暂无进行中的询价",
      emptyWorkText: "EVLine 的新询价会显示在这里。",
      paidOrders: "{count} 个已付款订单",
      paidTotal: "累计已付款",
      waitingPaymentAmount: "待付款",
      ordersCount: "{count} 个订单",
      noPaymentsTitle: "暂无付款",
      noPaymentsText: "EVLine 付款后，订单会显示在这里。",
      sectionLabel: "后台分区",
      panelLabel: "询价卡片",
      receiptPresent: "有截图",
      requestEvline: "EVLine 询价",
      track: "运单号",
    },
    empty: {
      supplierCabinet: "供应商后台",
      openSupplierLink: "请打开 EVLine 经理发送的询价链接。",
      openFailed: "无法打开链接",
    },
    validation: {
      fileReadFailed: "无法读取文件。",
      imageOpenFailed: "无法打开图片。",
      imageTooLargeCompress: "文件太大，请选择较小的图片。",
      fileType: "可以上传 PNG、JPG、WEBP 或 PDF。",
      pdfTooLarge: "PDF 文件太大，最大 5 MB。",
      imageTooLarge: "图片太大，最大 16 MB。",
      quoteRequiredWithDelivery: "请填写价格、运费或备注。",
      quoteRequired: "请填写价格或备注。",
      messageRequiredWithDelivery: "请填写消息或运费。",
      messageRequired: "请填写消息。",
      noSupplyConfirm: "确认标记此配件无法供货吗？",
    },
  },
};

function normalizeLanguage(value) {
  const lang = String(value || "").toLowerCase().slice(0, 2);
  return supplierLanguages[lang] ? lang : "";
}

let supplierLang = normalizeLanguage(query.get("lang"))
  || normalizeLanguage(localStorage.getItem(SUPPLIER_LANG_KEY))
  || "zh";

function supplierLocale() {
  return supplierLanguages[supplierLang]?.locale || supplierLanguages.zh.locale;
}

function t(key, replacements = {}) {
  const read = (lang) => key.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), supplierI18n[lang]);
  let value = read(supplierLang);
  if (value === undefined) value = read("ru");
  if (value === undefined) value = key;
  return String(value).replace(/\{(\w+)\}/g, (_, name) => replacements[name] ?? "");
}

function languageSwitcher() {
  return `
    <div class="supplier-language" role="group" aria-label="${escapeHtml(t("ui.language"))}">
      ${Object.entries(supplierLanguages).map(([lang, item]) => `
        <button type="button" class="${supplierLang === lang ? "is-active" : ""}" data-supplier-lang="${lang}" aria-pressed="${supplierLang === lang ? "true" : "false"}">
          ${escapeHtml(item.label)}
        </button>
      `).join("")}
    </div>
  `;
}

function syncLanguageMeta(titleKey) {
  document.documentElement.lang = supplierLanguages[supplierLang]?.html || "zh-CN";
  document.title = t(titleKey || (page === "dashboard" ? "page.dashboardTitle" : "page.requestTitle"));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function plainText(value) {
  return String(value ?? "").trim();
}

function shortDateTime(value) {
  if (!value) return "-";
  return new Date(value).toLocaleString(supplierLocale(), {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function dateMs(value) {
  const parsed = new Date(value || "").getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function sendIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="m22 2-7 20-4-9-9-4 20-7Z"></path>
      <path d="M22 2 11 13"></path>
    </svg>
  `;
}

function sendButton(extraClass = "") {
  return `
    <button class="supplier-button supplier-button--primary supplier-button--send ${escapeHtml(extraClass)}" type="submit" aria-label="${escapeHtml(t("ui.send"))}" title="${escapeHtml(t("ui.send"))}">
      ${sendIcon()}
      <span>${escapeHtml(t("ui.send"))}</span>
    </button>
  `;
}

function paperclipIcon() {
  return `
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>
    </svg>
  `;
}

function supplierFileButton() {
  return `
    <label class="supplier-file-button" aria-label="${escapeHtml(t("ui.attachFile"))}" title="${escapeHtml(t("ui.attachFile"))}">
      <input name="attachment" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-supplier-chat-file>
      ${paperclipIcon()} ${L("照片","Фото","Photo")}
      <span data-supplier-file-name></span>
    </label>
  `;
}

function noSupplyButton(extraClass = "") {
  return `<button class="supplier-button supplier-button--quiet-danger supplier-button--no-supply ${escapeHtml(extraClass)}" type="button" data-action="no_stock" aria-label="${escapeHtml(t("ui.noSupplyTitle"))}" title="${escapeHtml(t("ui.noSupply"))}">${escapeHtml(t("ui.noSupply"))}</button>`;
}

function canMarkNoSupply(data = {}) {
  const request = data.request || {};
  const hasQuote = (data.quotes || []).length > 0;
  const status = plainText(request.status || "sent");
  if (["sent", "viewed", "needs_info"].includes(status)) return true;
  return hasQuote && ["quoted", "accepted", "purchased", "problem"].includes(status);
}

function supplierErrorMessage(message) {
  const value = plainText(message);
  if(value==="Текст поставщику содержит контактные или внутренние данные"){
    return L("请删除联系方式或内部信息后重试。","Уберите контакты и внутренние данные из сообщения.","Remove contact or internal details and try again.");
  }
  return supplierI18n[supplierLang]?.errors?.[value] || (supplierLang==="zh" ? (/[一-鿿]/.test(value)?value:"操作失败，请稍后重试") : value || t("errors.fallback"));
}

async function supplierApi(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
  });
  const type = response.headers.get("content-type") || "";
  const body = type.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    throw new Error(supplierErrorMessage(typeof body === "string" ? body : body.error));
  }
  return body;
}

const CHAT_IMAGE_MAX_DATA_URL = 1_500_000;
const CHAT_ATTACHMENT_MAX_PDF_BYTES = 5 * 1024 * 1024;
const CHAT_ATTACHMENT_MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const CHAT_ATTACHMENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);

function readFileDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error(t("validation.fileReadFailed")));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(t("validation.imageOpenFailed")));
    image.src = dataUrl;
  });
}

function canvasToBlob(canvas, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality);
  });
}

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
  throw new Error(t("validation.imageTooLargeCompress"));
}

export async function prepareChatAttachment(input) {
  const file = input?.files?.[0];
  if (!file) return null;
  const mime = normalizedAttachmentMime(file);
  if (!CHAT_ATTACHMENT_TYPES.has(mime)) {
    throw new Error(t("validation.fileType"));
  }
  if (mime === "application/pdf") {
    if (file.size > CHAT_ATTACHMENT_MAX_PDF_BYTES) {
      throw new Error(t("validation.pdfTooLarge"));
    }
    return {
      attachment_name: chatAttachmentName(file, mime),
      attachment_mime: mime,
      attachment_data_url: await readFileDataUrl(file),
    };
  }
  if (file.size > CHAT_ATTACHMENT_MAX_IMAGE_BYTES) {
    throw new Error(t("validation.imageTooLarge"));
  }
  return {
    attachment_name: chatAttachmentName(file, mime),
    attachment_mime: "image/jpeg",
    attachment_data_url: await compressChatImage(file),
  };
}

async function appendChatAttachmentPayload(form, payload) {
  delete payload.attachment;
  const attachment = await prepareChatAttachment(form?.querySelector("[data-supplier-chat-file]"));
  if (!attachment) return false;
  Object.assign(payload, attachment);
  return true;
}

function statusBadge(status) {
  const safe = String(status || "sent").replace(/[^a-z0-9_-]/gi, "");
  return `<span class="supplier-status supplier-status--${safe}">${escapeHtml(t(`status.${status || "sent"}`) || status || t("status.sent"))}</span>`;
}

function requestImages(images = []) {
  if (!images.length) return "";
  return `
    <div class="supplier-images">
      ${images.map((image) => `
        <a href="${escapeHtml(image.image_url)}" target="_blank" rel="noopener">
          <img src="${escapeHtml(image.image_url)}" alt="${escapeHtml(t("data.photoAlt"))}" loading="lazy">
        </a>
      `).join("")}
    </div>
  `;
}

function chatAttachmentLabel(attachment = {}) {
  return plainText(attachment.name) || (attachment.kind === "pdf" ? "document.pdf" : t("ui.file"));
}

function chatAttachments(attachments = []) {
  const visible = attachments.filter((attachment) => plainText(attachment.url));
  if (!visible.length) return "";
  return `
    <div class="supplier-chat__attachments">
      ${visible.map((attachment) => {
        const label = chatAttachmentLabel(attachment);
        if (attachment.kind === "image" || String(attachment.mime || "").startsWith("image/")) {
          return `
            <a class="supplier-chat__attachment supplier-chat__attachment--image" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener" title="${escapeHtml(label)}">
              <img src="${escapeHtml(attachment.url)}" alt="${escapeHtml(label)}" loading="lazy">
            </a>
          `;
        }
        return `
          <a class="supplier-chat__attachment supplier-chat__attachment--file" href="${escapeHtml(attachment.url)}" target="_blank" rel="noopener">
            ${paperclipIcon()}
            <span>${escapeHtml(label)}</span>
          </a>
        `;
      }).join("")}
    </div>
  `;
}

function requestData(request = {}) {
  const description = localizedRequestText(request);
  const itemName = localizedItemName(request);
  return `<div class="supplier-data supplier-data--request">
    <strong>${tx([request.car,request.car_year].filter(Boolean).join(" · "))} ${tx(itemName)} × ${Number(request.quantity||1)}</strong>
    ${request.vin?`<div>VIN · ${tx(request.vin)} <button type="button" class="hub-back" data-vin>${L("复制","Копировать","Copy")}</button></div>`:""}
    ${description?`<p>${tx(chatPrices(description))}</p>`:""}
  </div>`;
}

function localizedItemName(request = {}) {
  if (supplierLang === "zh") return plainText(request.item_name_cn || request.item_name);
  if (supplierLang === "en") return plainText(request.item_name_en || request.item_name_cn || request.item_name_ru || request.item_name);
  return plainText(request.item_name_ru || request.item_name || request.item_name_cn);
}

function localizedRequestText(request = {}) {
  if (supplierLang === "zh") {
    return plainText(request.request_text_cn || request.manager_comment_cn || request.request_text || request.request_text_ru);
  }
  if (supplierLang === "en") {
    return plainText(request.request_text_en || request.request_text_cn || request.request_text_ru || request.request_text);
  }
  return plainText(request.request_text_ru || request.request_text || request.request_text_cn);
}

function localizedSupplierNote(request = {}) {
  if (supplierLang === "zh") return plainText(request.supplier_note_cn || request.supplier_note || request.supplier_note_ru);
  if (supplierLang === "en") return plainText(request.supplier_note_en || request.supplier_note_cn || request.supplier_note_ru || request.supplier_note);
  return plainText(request.supplier_note_ru || request.supplier_note || request.supplier_note_cn);
}

function paymentStatusText(payment = {}) {
  if (payment.status === "paid") return t("paymentStatus.paid");
  if (payment.status === "partial") return t("paymentStatus.partial");
  if (payment.receipt_present) return t("paymentStatus.receipt");
  return t("paymentStatus.pending");
}

function paymentDelta(payment = {}) {
  const requested = Number(payment.requested_amount || 0);
  const paid = Number(payment.paid_amount || 0);
  const requestedCurrency = payment.requested_currency || "CNY";
  const paidCurrency = payment.paid_currency || requestedCurrency;
  if (!requested || !paid || requestedCurrency !== paidCurrency) return { amount: 0, significant: false, currency: paidCurrency };
  const amount = Math.round((paid - requested) * 100) / 100;
  return {
    amount,
    currency: paidCurrency,
    significant: Math.abs(amount) > Math.max(5, requested * 0.05),
  };
}

function renderPayment(payment = {}, tokenValue = token) {
  if (!payment) return "";
  const paid = payment.status === "paid";
  const receiptAttached = Boolean(payment.receipt_url || payment.receipt_present);
  const receiptVersion = encodeURIComponent(payment.updated_at || payment.paid_at || "");
  const receiptUrl = `/api/supplier/request/${encodeURIComponent(tokenValue)}/payment-receipt${receiptVersion ? `?v=${receiptVersion}` : ""}`;
  const delta = paymentDelta(payment);
  const receiptCount = Number(payment.receipt_count || 0);
  return `
    <section class="supplier-card supplier-payment supplier-payment--compact">
      <div class="supplier-card__head">
        <h2>${escapeHtml(t("ui.payment"))}</h2>
        <span class="supplier-muted">${escapeHtml(paymentStatusText(payment))}</span>
      </div>
      <div class="supplier-data">
        <div><span>${escapeHtml(t("ui.account"))}</span><strong>${supplierAmount(payment.requested_amount,payment.requested_currency)}</strong></div>
        ${payment.paid_amount ? `<div><span>${escapeHtml(t("ui.paid"))}</span><strong>${supplierAmount(payment.paid_amount,payment.paid_currency || payment.requested_currency)}</strong></div>` : ""}
        ${payment.paid_at ? `<div><span>${escapeHtml(t("ui.date"))}</span><strong>${escapeHtml(shortDateTime(payment.paid_at))} ${L("当地时间","местн.","local")}</strong></div>` : ""}
        ${receiptCount > 1 ? `<div><span>${escapeHtml(t("ui.receipts"))}</span><strong>${receiptCount.toLocaleString(supplierLocale())}</strong></div>` : ""}
      </div>
      ${delta.amount ? `
        <p class="supplier-payment-note ${delta.significant ? "supplier-payment-note--warning" : ""}">
          ${delta.amount > 0
            ? t("paymentStatus.overpaid", { amount: supplierAmount(delta.amount,delta.currency), currency: "" })
            : t("paymentStatus.underpaid", { amount: supplierAmount(Math.abs(delta.amount),delta.currency), currency: "" })}
        </p>
      ` : ""}
      ${receiptAttached ? `
        <div class="supplier-receipt">
          <strong>${escapeHtml(paid ? t("ui.paymentConfirmed") : t("ui.receiptAttached"))}</strong>
          <a href="${escapeHtml(receiptUrl)}" target="_blank" rel="noopener">${escapeHtml(t("ui.receiptOpen"))}</a>
        </div>
      ` : `<p class="supplier-muted">${escapeHtml(paid ? t("ui.paymentMarkedNoReceipt") : t("ui.paymentReceiptPending"))}</p>`}
    </section>
  `;
}

function quoteChatText(quote = {}) {
  return [
    quote.unit_cny!=null ? [({original:L("原厂","Оригинал","Original"),aftermarket:L("副厂","Аналог","Aftermarket"),oem:"OEM",used:L("拆车件","Б/у","Used")})[quote.quote_type],
      quote.availability==="in_stock"?L("现货","В наличии","In stock"):L("需订货","Под заказ","On order"),quote.part_number,
      pair(quote.unit_cny)+" × "+quote.quantity+" + "+pair(quote.freight_cny)+" = "+pair(quote.price_cny)].filter(Boolean).join(" · ") :
    quote.price_cny ? pair(quote.price_cny) : "",
    quote.purchase_days ? t("meta.purchaseDays", { days: Number(quote.purchase_days).toLocaleString(supplierLocale()) }) : "",
    localizedQuoteComment(quote),
  ].filter(Boolean).join("\n");
}

function localizedQuoteComment(quote = {}) {
  if (supplierLang === "zh") return plainText(quote.comment_cn || quote.comment_translated || quote.comment_ru);
  if (supplierLang === "en") return plainText(quote.comment_en || quote.comment_translated || quote.comment_cn || quote.comment_ru);
  return plainText(quote.comment_ru || quote.comment_translated || quote.comment_cn);
}

function localizedEventComment(event = {}) {
  if (supplierLang === "zh") return plainText(event.comment_cn || event.comment_translated);
  if (supplierLang === "en") return plainText(event.comment_en || event.comment_translated || event.comment_cn);
  return plainText(event.comment_translated || event.comment_cn);
}

function isDuplicateQuoteEvent(event = {}, quotes = []) {
  const eventComment = localizedEventComment(event);
  return quotes.some((quote) => {
    const quoteComment = localizedQuoteComment(quote);
    const commentsMatch = eventComment === quoteComment;
    const timeGap = Math.abs(dateMs(event.created_at) - dateMs(quote.created_at));
    return commentsMatch && timeGap <= 2000;
  });
}

function supplierSelfTitle() {
  return t("ui.self");
}

function supplierChatMessages(data = {}) {
  const request = data.request || {};
  const events = data.tracking_events || [];
  const quotes = data.quotes || [];
  const messages = [];

  const supplierNote = localizedSupplierNote(request);
  const hasNoteEvent = events.some((event) => event.status === "sent" && localizedEventComment(event) === supplierNote);
  if (supplierNote && !hasNoteEvent) {
    messages.push({
      actor: "evline",
      title: t("ui.evline"),
      meta: t("meta.clarification"),
      text: supplierNote,
      created_at: request.updated_at || request.created_at,
      order: 1,
    });
  }

  for (const quote of quotes) {
    const textValue = quoteChatText(quote);
    if (!textValue) continue;
    messages.push({
      actor: "supplier",
      title: supplierSelfTitle(),
      meta: t("meta.quote"),
      text: textValue, other:supplierLang==="zh"?quote.comment_ru:quote.comment_cn,
      created_at: quote.created_at,
      order: 2,
    });
  }

  for (const event of events) {
    const status = plainText(event.status);
    const comment = localizedEventComment(event);
    const attachments = event.attachments || [];
    const hasAttachments = attachments.length > 0;
    if (status === "quoted") {
      if ((comment || hasAttachments) && (!comment || !isDuplicateQuoteEvent(event, quotes) || hasAttachments)) {
        messages.push({
          actor: "supplier",
          title: supplierSelfTitle(),
          meta: t("meta.message"),
          text: comment,
          attachments,
          created_at: event.created_at,
          order: 3,
        });
      }
      continue;
    }
    if (status === "needs_info" && (comment || hasAttachments)) {
      messages.push({
        actor: "supplier",
        title: supplierSelfTitle(),
        meta: t("meta.needsInfo"),
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 3,
      });
    } else if (status === "sent" && (comment || hasAttachments)) {
      messages.push({
        actor: "evline",
        title: t("ui.evline"),
        meta: t("meta.reply"),
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 4,
      });
    } else if (status === "no_stock") {
      messages.push({
        actor: "supplier",
        title: supplierSelfTitle(),
        meta: t("meta.noSupply"),
        text: comment || t("ui.noSupplyTitle"),
        attachments,
        created_at: event.created_at,
        order: 5,
      });
    } else if (status === "problem" && (comment || hasAttachments)) {
      messages.push({
        actor: "supplier",
        title: supplierSelfTitle(),
        meta: t("meta.problem"),
        text: comment,
        attachments,
        created_at: event.created_at,
        order: 6,
      });
    } else if (["china_tracking", "china_warehouse"].includes(status) && (comment || plainText(event.tracking_number) || hasAttachments)) {
      messages.push({
        actor: "system",
        title: t("ui.logistics"),
        meta: status === "china_tracking" ? t("meta.chinaTracking") : t("meta.chinaWarehouse"),
        text: [plainText(event.tracking_number) ? t("meta.tracking", { value: plainText(event.tracking_number) }) : "", comment].filter(Boolean).join("\n"),
        attachments,
        created_at: event.created_at,
        order: 7,
      });
    }
  }

  for(const m of messages){
    const event=events.find(e=>e.created_at===m.created_at);
    if(event&&event.comment_cn!==event.comment_translated)m.other=supplierLang==="ru"?event.comment_cn:event.comment_translated;
  }
  return messages.sort((a, b) => (dateMs(a.created_at) - dateMs(b.created_at)) || (a.order - b.order));
}

function renderSupplierChat(data = {}) {
  const messages = supplierChatMessages(data);
  if (!messages.length) return "";
  return `
    <h2>${escapeHtml(t("ui.dialog"))}</h2>
    <div class="supplier-chat">
      ${messages.map((message) => `
        <article class="supplier-chat__message supplier-chat__message--${escapeHtml(message.actor)}">
          <div class="supplier-chat__bubble">
            <div class="supplier-chat__meta">
              <strong>${escapeHtml(message.title)}</strong>
              <span>${escapeHtml(message.meta)} · ${escapeHtml(shortDateTime(message.created_at))}</span>
            </div>
            ${message.text ? `<p>${escapeHtml(chatPrices(message.text,message.other))}</p>` : ""}
            ${original(message.other)}
            ${message.actor==="supplier"&&message.created_at<=data.request.manager_seen?"<small>"+readLabel()+"</small>":""}
            ${chatAttachments(message.attachments || [])}
          </div>
        </article>
      `).join("")}
    </div>
  `;
}

function renderQuoteForm(data){
  const r=data.request;
  if(!["sent","viewed","quoted","needs_info"].includes(r.status)||data.quotes.length>=5||data.payment)return "";
  return `<details class="hub-offer"><summary>${data.quotes.length?L("添加报价","Добавить вариант","Add offer"):L("填写报价","Предложить цену","Quote")}</summary>
  <form class="supplier-form supplier-form--compact" data-answer-form>
  <div class="supplier-form__grid">
    <label>${L("配件类型","Тип детали","Part type")}<select name="quote_type" required>
      <option value="">—</option><option value="original">${L("原厂","Оригинал","Original")}</option><option value="oem">OEM</option>
      <option value="aftermarket">${L("副厂","Аналог","Aftermarket")}</option><option value="used">${L("拆车件","Б/у","Used")}</option></select></label>
    <label>${L("库存","Наличие","Stock")}<select name="availability" required><option value="">—</option>
      <option value="in_stock">${L("现货","В наличии","In stock")}</option><option value="order_needed">${L("需订货","Под заказ","On order")}</option></select></label>
    <label>${L("单价 (¥)","Цена за штуку (¥)","Unit price (¥)")}<input name="unit_cny" inputmode="decimal" type="number" min=".01" step=".01" required></label>
    <label>${L("国内运费 (¥)","Доставка по Китаю (¥)","Shipping (¥)")}<input name="delivery_cost_cny" inputmode="decimal" type="number" min="0" step=".01" required></label>
    <label>${t("ui.days")}<input name="purchase_days" type="number" min="0" step="1"></label>
    <label>${L("零件号","Артикул","Part number")}<input name="part_number" maxlength="80"></label>
    <output class="supplier-wide"></output>
  </div><button class="supplier-button supplier-button--primary" type="submit">${L("发送报价","Отправить цену","Send offer")}</button>
  </form></details>`;
}

function renderMessageForm(data = {}) {
  const request = data.request || {};
  if(["closed","canceled"].includes(request.status))return "";
  const showDeliveryField=false;
  return `
    <form class="supplier-message-form ${showDeliveryField ? "" : "supplier-message-form--no-delivery"}" data-message-form aria-label="${escapeHtml(t("meta.message"))}">
      <textarea name="comment_cn" rows="2" placeholder="${escapeHtml(t("placeholder.message"))}"></textarea>
      ${showDeliveryField ? `<label class="supplier-message-form__delivery">
        ${escapeHtml(t("ui.delivery"))}
        <input name="delivery_cost_cny" type="number" min="0" step="0.01" placeholder="${escapeHtml(t("placeholder.delivery"))}">
      </label>` : ""}
      <div class="supplier-message-form__actions">
        ${supplierFileButton()}
        ${sendButton("supplier-button--small")}
      </div>
    </form>
  `;
}

function supplierHasDeliveryCost(request = {}) {
  return request.delivery_cost_cny !== null && request.delivery_cost_cny !== undefined && String(request.delivery_cost_cny) !== "";
}

function formHasDeliveryCost(payload = {}) {
  return Object.prototype.hasOwnProperty.call(payload, "delivery_cost_cny") && plainText(payload.delivery_cost_cny);
}

function formPositiveNumber(value) {
  return Number(String(value || "").replace(",", ".")) > 0;
}

function latestLogisticsEvent(data = {}) {
  return (data.tracking_events || [])
    .filter((event) => ["china_tracking", "china_warehouse"].includes(plainText(event.status)) && plainText(event.tracking_number))
    .sort((a, b) => dateMs(b.created_at) - dateMs(a.created_at))[0] || null;
}

function renderPassportTrackingWidget(data = {}) {
  const request = data.request || {};
  const payment = data.payment || null;
  const trackingEvent = latestLogisticsEvent(data);
  const paid = payment?.status === "paid";
  const trackingSourceReady = ["accepted", "purchased", "china_tracking", "china_warehouse", "problem"].includes(request.status);
  const active = paid && trackingSourceReady;
  const relevant = Boolean(payment) || trackingSourceReady;
  if (!trackingEvent && !relevant) return "";
  if (trackingEvent) {
    return `
      <div class="supplier-passport-tracking supplier-passport-tracking--done">
        <span>${L("填写运单号","Ввести трек","Enter tracking number")}</span>
        <strong>${escapeHtml(trackingEvent.status === "china_warehouse" ? t("meta.chinaWarehouse") : t("meta.chinaTracking"))}</strong>
        <b>${escapeHtml(trackingEvent.tracking_number)}</b>
      </div>
    `;
  }
  return `
    <form class="supplier-passport-tracking ${active ? "supplier-passport-tracking--active" : "supplier-passport-tracking--disabled"}" data-tracking-form>
      <input name="status" type="hidden" value="china_tracking">
      <label>
        <span>${L("填写运单号","Ввести трек","Enter tracking number")}</span>
        <strong>${escapeHtml(active ? t("ui.nextTrack") : t("ui.trackAfterPayment"))}</strong>
        <input name="tracking_number" placeholder="${escapeHtml(t("placeholder.tracking"))}" ${active ? "required" : "disabled"}>
      </label>
      <button class="supplier-button supplier-button--primary supplier-button--small" type="submit" ${active ? "" : "disabled"}>${escapeHtml(t("ui.save"))}</button>
    </form>
  `;
}

function parcelPeers(){
  if(page!=='dashboard'||!current)return [];
  const rows=dashboardData?.requests||[], own=rows.find(r=>r.access_token===current);
  return rows.filter(r=>own?.parcel_group&&r.parcel_group===own.parcel_group&&r!==own&&
    r.payment_status==='paid'&&['purchased','accepted'].includes(r.status)&&r.access_token);
}
function renderBottomTrackingForm(data = {}) {
  const request = data.request || {};
  const payment = data.payment || null;
  const trackingEvent = latestLogisticsEvent(data);
  const paid = payment?.status === "paid";
  const active = paid && ["accepted", "purchased", "problem"].includes(request.status) && !trackingEvent;
  if (!active) return "";
  return `
    <section class="supplier-section supplier-section--tracking">
      <form class="supplier-form supplier-tracking-form supplier-tracking-form--compact" data-tracking-form>
        <div class="supplier-form__inline-head">
          <h2>${L("填写运单号","Ввести трек","Enter tracking number")}</h2>
          <button class="supplier-button supplier-button--primary supplier-button--small" type="submit">${escapeHtml(t("ui.save"))}</button>
        </div>
        <div class="supplier-tracking-form__grid">
          <input name="status" type="hidden" value="china_tracking">
          <label>
            ${escapeHtml(t("ui.trackingNumber"))}
            <input name="tracking_number" placeholder="${escapeHtml(t("placeholder.chinaTracking"))}" required>
          </label>
          <label>
            ${escapeHtml(t("ui.comment"))}
            <textarea name="comment_cn" rows="1" placeholder="${escapeHtml(t("placeholder.trackingComment"))}"></textarea>
          </label>
        </div>
        ${parcelPeers().length?`<details class="parcel"><summary>${L("同一包裹还有其他配件","В этой посылке есть ещё детали","More items in this parcel")}</summary>
          ${parcelPeers().map((r,i)=>`<label><input type="checkbox" data-parcel="${i}"> ${tx(r.public_number)} · ${tx(localizedItemName(r))} × ${Number(r.quantity)}</label>`).join("")}
        </details>`:""}
      </form>
    </section>
  `;
}

function renderRequestDetail(data = {}, tokenValue = token) {
  const request = data.request || {};
  return `
    ${renderBottomTrackingForm(data)}
    <section class="supplier-card supplier-card--request-passport">
      <div class="supplier-card__head supplier-card__head--request">
        <div class="supplier-card__title">
          <h2>${escapeHtml(t("ui.requestData"))}</h2>
          <span class="supplier-muted">${escapeHtml(shortDateTime(request.created_at))}</span>
        </div>
        <div class="supplier-passport-actions">
          ${request.status==="sent"&&!request.received_at?'<button class="supplier-button supplier-button--primary" data-received>'+L("确认收到","Получено","Received")+'</button>':""}
          ${canMarkNoSupply(data) ? `<details><summary>${L("更多","Ещё","More")}</summary>${noSupplyButton("supplier-button--passport-action")}</details>` : ""}
        </div>
      </div>
      ${requestImages(data.request_images || [])}
      ${requestData(request)}
      ${latestLogisticsEvent(data)?.tracking_number?"<p>"+tx(latestLogisticsEvent(data).tracking_number)+"</p>":""}
    </section>

    ${renderPayment(data.payment, tokenValue)}
    <section class="supplier-section supplier-section--dialog">
      ${renderQuoteForm(data)}
      <div data-thread>${renderSupplierChat(data)}</div>
    </section>

    ${renderMessageForm(data)}
  `;
}

function renderRequestPage(data) {
  requestDataCache = data;
  syncLanguageMeta("page.requestTitle");
  const request = data.request || {};
  const itemName = localizedItemName(request);
  root.innerHTML = `
    ${page==="dashboard"?hubTop(request.public_number,true):`
    <header class="supplier-topbar supplier-topbar--request">
      <div class="supplier-brand">
        <strong>${escapeHtml(t("page.requestTitle"))}</strong>
        <span>${escapeHtml(request.public_number || "")}</span>
      </div>
      <div class="supplier-topbar__aside">
        ${languageSwitcher()}
        <span class="supplier-kicker">${escapeHtml(request.supplier_name || t("page.supplierFallback"))}</span>
        ${statusBadge(request.status)}
      </div>
    </header>`}

    ${rateNote()}
    <section class="supplier-hero supplier-hero--compact">
      <h1>${escapeHtml(itemName || t("page.requestFallback"))}</h1>
    </section>

    <div data-request-token="${tx(current||token)}">${renderRequestDetail(data,current||token)}</div>
  `;
  restoreForms();
}

function supplierAmount(value, currency = "CNY") {
  return pair(value,escapeHtml(currency||'CNY'));
}

function L(zh,ru,en){return supplierLang==="zh"?zh:supplierLang==="ru"?ru:en}
const hubPath="/api/supplier/dashboard/"+encodeURIComponent(token);
let screen="work", searchTerm="", offset=0, current="", generation=0, roomData, priorSeen="", searchTimer;
const tx=escapeHtml;
const post=(path,body)=>supplierApi(path,{method:"POST",body:JSON.stringify(body)});
const itemPath=()=>"/api/supplier/request/"+encodeURIComponent(current||token);
const generalTitle=()=>L("日常沟通","Общий чат","General chat");
const readLabel=()=>L("已读","Прочитано","Read");
function original(value){
  return value?'<details class="hub-original"><summary>'+L("查看原文","Оригинал","Original")+'</summary>'+tx(value)+'</details>':"";
}
function hubTop(title,back=false){
  return '<header class="supplier-topbar">'+(back?'<button type="button" class="hub-back" data-back>‹ '+L("返回","Назад","Back")+'</button>':'')+
    '<strong>'+tx(title)+'</strong>'+languageSwitcher()+'</header>';
}
// Only public request numbers enter spreadsheet cells, never access links.
const openOrders=new Set(), sheets=new Map();
const orderKey=r=>r.parcel_group||r.public_number;
const editable=r=>['sent','viewed','needs_info'].includes(r.status)&&!r.line_total&&(!r.payment_status||r.payment_status==='canceled');
const choices=(items,selected)=>items.map(([key,title])=>`<option value="${key}" ${key===selected?'selected':''}>${title}</option>`).join('');
const types=()=>[['original',L('原厂','Оригинал','Original')],['oem','OEM'],['aftermarket',L('副厂','Аналог','Aftermarket')],['used',L('拆车件','Б/у','Used')]];
const stocks=()=>[['in_stock',L('现货','В наличии','In stock')],['order_needed',L('需订货','Под заказ','On order')]];
function groupCard(rows,key){
  const first=rows[0],active=rows.filter(editable);
  if(!sheets.has(key))sheets.set(key,{type:'',stock:'',freight:'',prices:new Map()});
  const sheet=sheets.get(key);
  const total=rows.reduce((sum,r)=>sum+Math.round((r.line_total||0)*100),0);
  const common=(list,k,label)=>`<select aria-label="${label}" data-common="${k}">${choices([['',label],...list],sheet[k])}</select>`;
  return `<details class="hub-card order-sheet" data-sheet="${tx(key)}" ${openOrders.has(key)?'open':''}>
    <summary><strong>${tx(first.car||key)} · ${rows.length} ${L('项','поз.','items')}</strong>
      <small>${tx(first.public_number)}${first.vin?' · VIN …'+tx(first.vin.slice(-6)):''}</small>
      <span>${active.length?L('待报价','Нужна цена','To quote')+' · '+active.length:L('查看明细','Состав заказа','Details')} ${total?' · '+pair(total/100):''} ⌄</span></summary>
    <form data-grid data-mode="${active.length&&sheet.table?'table':'cards'}">
    ${active.length?`<div class="quote-switch" role="group" aria-label="${L('报价方式','Вид заказа','Quote view')}">
      <button type="button" data-view="cards" aria-pressed="${!sheet.table}">${L('卡片','Карточки','Cards')}</button>
      <button type="button" data-view="table" aria-pressed="${!!sheet.table}"><svg aria-hidden="true" viewBox="0 0 18 18"><path d="M1 2h16v14H1zM1 7h16M1 11.5h16M6 7v9M12 7v9"/></svg>${L('表格','Таблица','Table')} · Excel</button>
    </div>
    <small class="view-hint" data-hint="cards">${L('配件多？切换到表格，像用 Excel 一样直接填写。','Много деталей? Заполните таблицу прямо здесь, как в Excel.','Many parts? Fill in the table here just like in Excel.')}</small>
    <small class="view-hint" data-hint="table">${L('填写绿色单价列，按回车键跳到下一行。可左右滑动。','Вводите цены в зелёный столбец. Enter — вниз. Листайте вбок.','Fill the green price column. Enter moves down. Swipe for more.')}</small>`:''}
    ${active.length?`<div class="grid-settings">${common(types(),'type',L('配件类型','Тип деталей','Type'))}${common(stocks(),'stock',L('库存','Наличие','Stock'))}</div>
    <details class="grid-excel"><summary>${L('下载 / 导入','Скачать / загрузить','Download / import')} .xlsx</summary>
      <small>${L('下载表格，填写 D 列单价，再导入核对。','Скачайте таблицу, заполните колонку D и загрузите для проверки.','Download, fill column D and import for review.')}</small>
      <button type="button" data-export-grid>↓ ${L('下载','Скачать','Download')}</button>
      <label>↑ ${L('导入','Загрузить','Import')}<input data-import-grid type="file" accept=".xlsx" hidden></label></details>
    <small>${L('可从 Excel 粘贴单价列。空白行不提交。','Вставьте столбец цен из Excel. Пустые строки не отправятся.','Paste unit prices from Excel. Blank rows are skipped.')}</small>`:''}
    <div data-lines>${quoteLines(rows,sheet,active.length&&sheet.table)}</div>
    ${active.length?`<label class="grid-line">${L('本次总运费 ¥','Доставка за эти позиции ¥','Freight for these items ¥')}<span><input data-freight inputmode="decimal" maxlength="10" placeholder="0" value="${tx(sheet.freight)}"><small data-equivalent></small></span></label>
      <small>${L('运费仅计入首个报价项。','Доставка учитывается один раз в первой заполненной строке.','Freight is included once in the first priced row.')}</small>
      <output aria-live="polite"></output><button type="submit" class="supplier-button supplier-button--primary">${L('提交报价','Отправить цены','Send prices')}</button>
      <div role="alert"></div>`:''}</form></details>`;
}
function quoteLines(rows,sheet,table){
  const typeLabel=L('类型','Тип','Type'),stockLabel=L('库存','Наличие','Stock');
  const body=rows.map((r,i)=>{
    const index=dashboardData.requests.indexOf(r),v=sheet.prices.get(r.public_number)||{};
    const name=tx(localizedItemName(r)),id=tx(r.public_number),qty=Number(r.quantity);
    const part=`<button type="button" data-part="${index}">${name}${table?'':' × '+qty} ›<small>${id}</small></button>`;
    const price=`<span><input aria-label="${id} CNY" placeholder="¥ / ${L('件','шт.','pc')}" inputmode="decimal" enterkeyhint="next" maxlength="10" data-unit value="${tx(v.unit||'')}"><small data-equivalent></small></span>`;
    const type=`<select aria-label="${id} ${typeLabel}" data-type>${choices([['',L('默认类型','Общий тип','Default type')],...types()],v.type)}</select>`;
    const stock=`<select aria-label="${id} ${stockLabel}" data-stock>${choices([['',L('默认库存','Общее наличие','Default stock')],...stocks()],v.stock)}</select>`;
    const locked=`${r.line_total?pair(r.line_total):''} ${statusBadge(r.status)}`;
    if(table)return `<tr data-line="${index}"><td>${i+1}</td><th scope="row">${part}</th><td>${qty}</td>
      ${editable(r)?`<td class="price-cell">${price}</td><td>${type}</td><td>${stock}</td><td data-subtotal></td>`:`<td>${r.line_total?'<small>'+L('总价','Итого','Total')+'</small><br>'+pair(r.line_total):'—'}</td><td colspan="3">${statusBadge(r.status)}</td>`}</tr>`;
    return `<div class="grid-line" data-line="${index}">${part}
      ${editable(r)?`${price}<details class="line-options"><summary>${v.type||v.stock?L('单独设置','Индивидуально','Custom'):L('修改类型或库存','Изменить тип или наличие','Override defaults')}</summary>
      ${type}${stock}</details>`:`<div>${locked}</div>`}</div>`;
  }).join('');
  if(!table)return body;
  const headings=['#',L('配件','Деталь','Part'),L('数量','Кол.','Qty'),L('单价 ¥','Цена ¥','Unit ¥'),typeLabel,stockLabel,L('小计','Сумма','Subtotal')];
  return `<div class="quote-scroll"><table class="quote-table"><thead><tr>${headings.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}
root.addEventListener('click',e=>{
  const button=e.target.closest('button[data-view]');
  if(!button||button.getAttribute('aria-pressed')==='true')return;
  const form=button.form, lines=form.querySelector('[data-lines]');
  const rows=[...lines.querySelectorAll('[data-line]')].map(el=>dashboardData.requests[+el.dataset.line]);
  const sheet=sheets.get(form.closest('[data-sheet]').dataset.sheet);
  readSheet(form);
  sheet.table=button.dataset.view==='table';
  form.dataset.mode=button.dataset.view;
  for(const b of form.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b===button));
  lines.innerHTML=quoteLines(rows,sheet,sheet.table);
  readSheet(form);
});
root.addEventListener('keydown',e=>{
  if(e.isComposing||!e.target.matches('.quote-table [data-unit]')||!['Enter','ArrowDown','ArrowUp'].includes(e.key))return;
  e.preventDefault();
  const inputs=[...e.target.form.querySelectorAll('[data-unit]')];
  const next=inputs[inputs.indexOf(e.target)+(e.key==='ArrowUp'||(e.key==='Enter'&&e.shiftKey)?-1:1)];
  if(next){next.focus();next.select()}
  else if(e.key==='Enter'&&!e.shiftKey)e.target.form.querySelector('[data-freight]').focus();
});
function groupedCards(data){
  const groups=new Map();
  for(const r of data.requests){
    const k=orderKey(r);if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(r);
  }
  if(!data.requests.length||screen!=='work'||[...groups.values()].every(g=>g.length===1))return listCards(data);
  const indices=new Map(data.requests.map((r,i)=>[r,i]));
  return [...groups].map(([key,rows])=>rows.length===1?listCards({requests:rows},indices):groupCard(rows,key)).join('');
}
function readSheet(form,changed){
  const sheet=sheets.get(form.closest('[data-sheet]').dataset.sheet);
  const items=[];
  for(const el of form.querySelectorAll('[data-common]'))sheet[el.dataset.common]=el.value;
  sheet.freight=form.querySelector('[data-freight]')?.value.trim().replace(',','.')||'';
  for(const input of form.querySelectorAll('[data-unit]')){
    const line=input.closest('[data-line]'),r=dashboardData.requests[+line.dataset.line];
    const entry={unit:input.value.trim().replace(',','.'),type:line.querySelector('[data-type]').value,stock:line.querySelector('[data-stock]').value};
    const subtotal=line.querySelector('[data-subtotal]');
    if(subtotal&&(!changed||changed===input||changed.matches('[data-common]')||line.contains(changed))){
      subtotal.textContent=Number(entry.unit)>0?pair(Math.round(Number(entry.unit)*100)*Number(r.quantity)/100):'—';
      for(const key of ['type','stock']){
        const select=line.querySelector('[data-'+key+']');
        const common=form.querySelector('[data-common="'+key+'"]');
        const label='↳ '+common.selectedOptions[0].textContent;
        if(select.options[0].textContent!==label)select.options[0].textContent=label;
        select.classList.toggle('custom',!!select.value);
      }
    }
    sheet.prices.set(r.public_number,entry);
    if(entry.unit)items.push({number:r.public_number,quantity:Number(r.quantity),unit:entry.unit,type:entry.type||sheet.type,stock:entry.stock||sheet.stock});
  }
  const freight=sheet.freight||'0',valid=v=>/^\d{1,7}(?:\.\d{1,2})?$/.test(v);
  for(const input of form.querySelectorAll('[data-unit],[data-freight]')){
    const value=input.value.trim().replace(',','.');
    if(changed&&changed!==input)continue;
    input.setAttribute('aria-invalid',String(!!value&&(!valid(value)||(input.hasAttribute('data-unit')&&Number(value)<=0))));
    input.nextElementSibling.textContent=valid(value)&&usdPerYuan()?'/ ≈$'+fixed(Number(value)*usdPerYuan()):'';
  }
  const ok=valid(freight)&&items.every(i=>valid(i.unit)&&Number(i.unit)>0);
  const total=items.reduce((sum,i)=>sum+Math.round(Number(i.unit)*100)*i.quantity,Math.round(Number(freight)*100))/100;
  const text=ok?items.length+' '+L('项','поз.','items')+' · '+pair(total):L('请检查单价和运费','Проверьте цены и доставку','Check prices and freight');
  form.querySelector('output').textContent=text;
  return {items,freight,ok,text};
}
root.addEventListener('toggle',e=>{
  if(!e.target.matches('[data-sheet]'))return;
  const key=e.target.dataset.sheet;
  if(e.target.open){
    openOrders.add(key);
    if(e.target.querySelector('[data-unit]'))readSheet(e.target.querySelector('form'));
  }else if(e.target.isConnected)openOrders.delete(key);
},true);
root.addEventListener('input',e=>{
  const form=e.target.closest('[data-grid]');
  if(form){readSheet(form,e.target);form.querySelector('[role=alert]').textContent=''}
});
root.addEventListener('paste',e=>{
  if(!e.target.matches('[data-unit]'))return;
  const text=e.clipboardData.getData('text/plain').trimEnd();
  if(!/[\r\n\t]/.test(text))return;
  e.preventDefault();
  const form=e.target.form,inputs=[...form.querySelectorAll('[data-unit]')];
  const cells=text.split(/\r?\n/).map(v=>v.trim().replace(',','.'));
  const start=inputs.indexOf(e.target);
  if(cells.length+start>inputs.length||cells.some(v=>v&&!/^\d{1,7}(?:\.\d{1,2})?$/.test(v))){
    form.querySelector('[role=alert]').textContent=L('请只粘贴一列单价并检查行数','Вставьте один столбец цен и проверьте число строк','Check the row count and paste one price column');return;
  }
  if(cells.some((v,i)=>inputs[start+i].value&&inputs[start+i].value!==v)&&
    !confirm(L('替换已填写的单价？','Заменить введённые цены?','Replace entered prices?')))return;
  cells.forEach((v,i)=>inputs[start+i].value=v);
  form.querySelector('[role=alert]').textContent='';
  readSheet(form);
});
async function spreadsheet(form,file){
  const warning=form.querySelector('[role=alert]');
  const items=[...form.querySelectorAll('[data-unit]')].map(input=>{
    const r=dashboardData.requests[Number(input.closest('[data-line]').dataset.line)];
    return {id:r.public_number,name:localizedItemName(r),qty:Number(r.quantity),unit:input.value.replace(',','.'),input};
  });
  form.inert=true;
  try{
    const excel=await import('./order-excel.js?v=2');
    if(!file){
      if(items.some(i=>i.unit&&!/^\d{1,7}(?:\.\d{1,2})?$/.test(i.unit)))throw Error();
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([excel.workbook(items,usdPerYuan(),cashInfo()?.cny.date)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      link.download='EVLine-'+items[0].id+'.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }else{
      if(file.size>2000000)throw Error();
      const prices=excel.readPrices(new Uint8Array(await file.arrayBuffer()),items);
      if(!form.isConnected)return;
      if(items.some(i=>i.unit&&i.unit!==prices.get(i.id))&&!confirm(L('替换已填写的单价？','Заменить введённые цены?','Replace entered prices?')))return;
      for(const item of items)item.input.value=prices.get(item.id);
      readSheet(form);
      form.querySelector('.grid-excel').open=false;
    }
    warning.textContent='';
  }catch{warning.textContent=L('请核对本订单的表格和 D 列单价，不使用公式。','Проверьте шаблон заказа и цены в D без формул.','Check order template and column D. No formulas.')}
  finally{form.inert=false}
}
root.addEventListener('click',e=>{
  const button=e.target.closest('[data-export-grid]');
  if(button)spreadsheet(button.form);
});
root.addEventListener('change',e=>{
  if(!e.target.matches('[data-import-grid]'))return;
  const file=e.target.files?.[0];e.target.value='';
  if(file)spreadsheet(e.target.form,file);
});
async function sendSheet(form){
  if(form.inert)return;
  const {items,freight,ok,text}=readSheet(form);
  const warning=form.querySelector('[role=alert]');
  if(!ok||!items.length||items.some(i=>!i.type||!i.stock)){
    warning.textContent=L('请填写单价，选择类型和库存','Укажите цены, тип и наличие','Enter prices, type and stock');return;
  }
  if(!confirm(L('提交报价？','Отправить цены?','Send prices?')+' '+text))return;
  form.inert=true;
  const key=form.closest('[data-sheet]').dataset.sheet;
  try{
    await post(hubPath,{action:'quoteOrder',items,freight});
    sheets.delete(key);
    if(form.isConnected){
      form.innerHTML='<strong>'+L('已提交','Отправлено','Sent')+' · '+text+'</strong>';
      await loadDashboard();
    }
  }catch{
    if(form.isConnected){form.inert=false;warning.textContent=L('未确认提交。请刷新并检查报价。','Проверьте отправку после обновления страницы','Refresh to verify whether the quote was received')}
  }
}

function listCards(data,indices){
  let previous;
  const headings={1:L("待报价","Нужна цена","To quote"),2:L("待发货","К отправке","To ship"),
    3:L("新消息","Новые сообщения","New messages"),4:L("其他订单","Другие заказы","Other orders")};
  return data.requests.map((r,i)=>{
    if(indices)i=indices.get(r);
    const group=r.priority<4?r.priority:r.last_reply>r.seen?3:4;
    const heading=screen==="work"&&group!==previous?'<h2 class="hub-group">'+headings[group]+'</h2>':"";
    previous=group;
    const sale=screen==="history", date=sale?r.paid_at||r.recorded_at:r.updated_at;
    const needTrack=r.payment_status==="paid"&&["accepted","purchased","problem"].includes(r.status);
    const unit=r.unit_cny!=null?pair(r.unit_cny)+L(" / 件"," / шт."," / pc"):"";
    const money=supplierAmount(r.paid_amount,r.paid_currency);
    const status=sale?'<b>'+(unit||money)+'</b>':needTrack?'<b class="track-tag">'+L("待填运单号","Нужен трек","Add tracking")+'</b>':statusBadge(r.status);
    if(sale&&!r.access_token)return `<details class="hub-card"><summary>
      <span><small>${tx(r.public_number)} · ${tx((date||"").slice(0,10))}</small><b>${money}</b></span>
      <strong>${tx(r.car||L("配件","Запчасти","Parts"))}</strong>
      <small>${tx(supplierLang==="zh"?(r.item_name_cn||L("查看详情","Детали","Details")):r.item_name||r.item_name_cn||"")}</small></summary>

      <p>${r.paid_at?L("付款日期","Дата оплаты","Paid on"):L("记录日期","Дата записи","Recorded")} · ${tx(date?.slice(0,10))}</p>
      <p>${L("实付总额","Оплачено всего","Paid total")} · ${money}</p></details>`;
    return heading+`<button class="hub-card" data-part="${i}">
      <span><small>${tx(r.public_number)} · ${tx((date||"").slice(0,10))}</small>${status}</span>
      <strong>${r.last_reply>r.seen?'<i class="dot"></i>':""}${tx(localizedItemName(r)||L("配件","Запчасти","Parts"))}${r.quantity?" × "+Number(r.quantity):""}</strong>
      ${!sale&&r.line_total?'<b>'+pair(r.line_total)+'</b>':''}
      <span><small>${tx([r.car,r.car_year,r.vin&&"VIN …"+r.vin.slice(-6),r.part_number].filter(Boolean).join(" · "))}</small> ›</span>
      ${sale&&unit?'<small>'+L("实付总额","Оплачено всего","Paid total")+' '+money+'</small>':""}
    </button>`;
  }).join("")||'<p class="supplier-muted">'+L("暂无订单","Заказов нет","No orders")+'</p>';
}
function renderDashboardPage(data){
  dashboardData=data;
  const tabs=["work","chats","history"];
  const labels=[L("待办","Задачи","Tasks"),L("消息","Чаты","Chats"),L("历史订单","История","History")];
  const icons=['M5 5h14v16H5z M9 3h6v4H9z M9 12h6M9 16h4','M3 4h18v13H9l-6 4z M7 9h10M7 13h6','M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v6l4 2'];
  const unread=data.unread||{};
  syncLanguageMeta("page.dashboardTitle");
  const markup=hubTop("EVLine · "+data.supplier.display_name)+`
    <h1 class="hub-title">${labels[tabs.indexOf(screen)]}</h1>
    ${screen==="chats"?'<button class="hub-card pinned" data-general><strong>'+(unread.general?'<i class="dot"></i>':'')+generalTitle()+' · EVLine</strong></button>':""}
    <input class="hub-search" type="search" value="${tx(searchTerm)}" placeholder="${L("配件、车型、订单号或 VIN","Деталь, авто, заказ или VIN","Part, car, order or VIN")}">
    <div data-hub-list>${screen==="chats"?"":rateNote()}${groupedCards(data)}</div>
    <div class="hub-pages">${offset?'<button data-page="-30">‹ '+L("上一页","Назад","Previous")+'</button>':""}
    ${data.more?'<button data-page="30">'+L("下一页","Далее","Next")+' ›</button>':""}</div>
    <nav class="hub-nav">${tabs.map((key,i)=>`<button data-tab="${key}" aria-current="${key===screen}">
    <svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${labels[i]}${i===1&&(unread.general||unread.parts)?'<i class="dot"></i>':""}</button>`).join("")}</nav>`;
  if(document.activeElement?.matches(".hub-search")&&root.querySelector("[data-hub-list]")){
    const next=document.createElement("template");
    next.innerHTML=markup;
    for(const selector of ["[data-hub-list]",".hub-pages"]){
      root.querySelector(selector).replaceWith(next.content.querySelector(selector));
    }
  }else root.innerHTML=markup;
}
function seen(path,stamp){
  if(!stamp||priorSeen===path+stamp||document.hidden)return;
  priorSeen=path+stamp;
  post(path,{action:"read",seen:stamp}).catch(()=>{priorSeen=""});
}
function roomMarkup(d){
  return (d.more?'<button class="hub-back" data-earlier>'+L("更早的消息","Ранее","Earlier")+'</button>':"")+
    d.messages.map(m=>`<article class="supplier-chat__message supplier-chat__message--${m.sender==="manager"?"evline":"supplier"}">
      <div class="supplier-chat__bubble"><div class="supplier-chat__meta">${m.sender==="manager"?"EVLine":supplierSelfTitle()} · ${tx(shortDateTime(m.created_at))}
      ${m.sender==="supplier"&&m.created_at<=d.seen?readLabel():""}</div>
      <p>${tx(chatPrices(supplierLang==="ru"?m.ru:m.cn,supplierLang==="ru"?m.cn:m.ru))}</p>${m.cn!==m.ru?original(supplierLang==="ru"?m.cn:m.ru):""}
      ${m.attachment?chatAttachments([m.attachment]):""}</div></article>`).join("");
}
async function general(earlier=false,poll=false){
  const gen=++generation;
  const [d]=await Promise.all([supplierApi(hubPath+"?tab=general"+(earlier?"&before="+roomData.messages[0].id:"")),loadRates()]);
  d.rateKey=rateKey();
  if(gen!==generation)return;
  if(earlier)d.messages.push(...roomData.messages);
  if(poll&&roomData){
    if(roomData.messages.at(-1)?.id===d.messages.at(-1)?.id&&roomData.seen===d.seen&&roomData.rateKey===d.rateKey)return;
    const older=roomData.messages.filter(m=>m.id<d.messages[0]?.id);
    if(older.length){d.messages.unshift(...older);d.more=roomData.more}
  }
  roomData=d;
  if(!root.querySelector("[data-room]"))root.innerHTML=hubTop(generalTitle(),true)+'<div class="supplier-chat" data-room></div>'+renderMessageForm({request:{status:"sent"}});
  if(!earlier&&!poll)restoreForms();
  root.querySelector("[data-room]").innerHTML=rateNote()+roomMarkup(d);
  if(!earlier&&!poll)window.scrollTo(0,document.body.scrollHeight);
  seen(hubPath,d.messages.filter(m=>m.sender==="manager").at(-1)?.created_at);
}
async function loadDashboard(poll=false){
  if(current==="general")return general(false,poll);
  if(current)return loadRequest(poll);
  const gen=++generation;
  const [d]=await Promise.all([supplierApi(hubPath+"?"+new URLSearchParams({tab:screen,q:searchTerm,offset})),loadRates()]);
  if(gen!==generation||poll&&document.activeElement?.matches(".hub-search"))return;
  d.rateKey=rateKey();
  if(poll&&JSON.stringify(d)===JSON.stringify(dashboardData))return;
  renderDashboardPage(d);
}
function fail(e){alert(supplierErrorMessage(e.message))}
// Keep drafts in this tab's memory only. Never write a supplier URL or
// attachment to shared browser storage. Restore each form independently.
const drafts=new Map();
const draftForms=["[data-message-form]","[data-answer-form]","[data-tracking-form]"];
function rememberForms(exclude=null){
  const draft={};
  for(const selector of draftForms){
    const form=root.querySelector(selector);
    if(!form||form===exclude)continue;
    const fields=[...form.elements].filter(e=>e.name&&e.type!=="hidden"&&e.type!=="file"&&e.value);
    const file=form.querySelector("[data-supplier-chat-file]");
    const attachment=file?.files?.length?file:null;
    if(fields.length||attachment)draft[selector]={
      values:Object.fromEntries(fields.map(e=>[e.name,e.value])),
      attachment,open:!!form.closest("details[open]")
    };
  }
  if(!root.querySelector(draftForms.join(",")))return;
  const key=current||token;
  if(history.state?.supplierPart && (current==='general'||requestDataCache?.request?.public_number===history.state.supplierPart)){
    const values=Object.fromEntries(Object.entries(draft).map(([name,obj])=>[name,{values:obj.values,open:obj.open}]));
    history.replaceState({...history.state,formValues:values},"");
  }
  if(Object.keys(draft).length)drafts.set(key,draft);
  else drafts.delete(key);
}
function restoreForms(){
  const draft=drafts.get(current||token)||history.state?.formValues;
  if(!draft)return;
  for(const [selector,entry] of Object.entries(draft)){
    const form=root.querySelector(selector);
    if(!form)continue;
    for(const [key,value] of Object.entries(entry.values)){
      const field=form.elements.namedItem(key);
      if(field)field.value=value;
    }
    if(entry.attachment){
      form.querySelector("[data-supplier-chat-file]")?.replaceWith(entry.attachment);
      entry.attachment.dispatchEvent(new Event("change",{bubbles:true}));
    }
    if(entry.open&&form.closest("details"))form.closest("details").open=true;
    form.elements.namedItem("unit_cny")?.dispatchEvent(new Event("input",{bubbles:true}));
  }
}
function navigate(target){
  rememberForms();
  composing=false;clearTimeout(searchTimer);current=target;roomData=null;requestDataCache=null;
  root.innerHTML=hubTop("EVLine",!!current)+'<p>…</p>';
  window.scrollTo(0,0);
  loadDashboard().catch(e=>{root.innerHTML=hubTop("EVLine",true)+'<p>'+tx(supplierErrorMessage(e.message))+'</p>'});
}
let composing=false;
root.addEventListener("compositionstart",e=>{
  if(history.state?.supplierPart)rememberForms();
  if(e.target.matches(".hub-search")){composing=true;generation++;clearTimeout(searchTimer)}
});
root.addEventListener("compositionend",e=>{
  if(history.state?.supplierPart)rememberForms();
  if(e.target.matches(".hub-search")){composing=false;searchChanged(e.target)}
});
function searchChanged(input){
  searchTerm=input.value;offset=0;clearTimeout(searchTimer);generation++;
  searchTimer=setTimeout(()=>loadDashboard().catch(fail),350);
}
root.addEventListener("input",e=>{
  if(history.state?.supplierPart)rememberForms();
  if(e.target.matches(".hub-search")&&!composing&&!e.isComposing)searchChanged(e.target);
  const f=e.target.closest("[data-answer-form]");
  if(f){
    const u=f.elements.unit_cny.value,ship=f.elements.delivery_cost_cny.value;
    f.querySelector("output").textContent=[u?pair(u)+" × "+requestDataCache.request.quantity:"",ship!==""?pair(ship):""].filter(Boolean).join(" + ")+(u&&ship!==""?" = "+pair(Number(u)*requestDataCache.request.quantity+Number(ship)):"");
  }
});
root.addEventListener("click",async e=>{
 const b=e.target.closest("button");if(!b)return;
 const d=b.dataset;
 try{
   if(d.vin!==undefined){
     const vin=requestDataCache.request.vin;
     try{
       await navigator.clipboard.writeText(vin);
       b.textContent=L("已复制","Скопировано","Copied");
     }catch{window.prompt("VIN",vin)}
   }else if(d.part!==undefined||d.general!==undefined){
     history.replaceState({screen,offset,searchTerm,y:scrollY},"");
     history.pushState({screen,offset,searchTerm,supplierPart:d.general!==undefined?"general":dashboardData.requests[Number(d.part)].public_number},"");
     navigate(d.general!==undefined?"general":dashboardData.requests[Number(d.part)].access_token);
   }else if(d.back!==undefined){if(history.state?.supplierPart)history.back();else navigate("")}
   else if(d.tab){screen=d.tab;searchTerm="";offset=0;history.replaceState({screen},"");navigate("")}
   else if(d.page){offset=Math.max(0,offset+Number(d.page));history.replaceState({screen,offset,searchTerm},"");navigate("")}
   else if(d.earlier!==undefined)await general(true);
   else if(d.received!==undefined){b.disabled=true;await post(itemPath(),{action:"received"});b.remove()}
 }catch(error){b.disabled=false;fail(error)}
});
async function restoreDashboard(){
  const state=history.state||{};
  screen=state.screen||"work";offset=state.offset||0;searchTerm=state.searchTerm||"";
  const part=state.supplierPart;
  if(part==="general")return navigate("general");
  if(current)rememberForms();
  current="";requestDataCache=null;
  await loadDashboard();
  if(history.state?.supplierPart!==part)return;
  const row=part&&dashboardData.requests.find(r=>r.public_number===part);
  if(row)navigate(row.access_token);
  else window.scrollTo(0,state.y||0);
}
window.addEventListener("popstate",()=>{if(page==="dashboard")restoreDashboard().catch(fail)});
window.addEventListener("beforeunload",e=>{
  if(root.querySelector('input[type=file]')?.files.length){e.preventDefault();e.returnValue=""}
});
function setButtonBusy(button, busy, text) {
  if (!button) return;
  if (busy) {
    button.dataset.originalText = button.textContent;
    button.disabled = true;
    button.textContent = text || t("ui.sending");
  } else {
    button.disabled = false;
    button.textContent = button.dataset.originalText || button.textContent;
  }
}

function supplierTokenForElement(element) {
  return element?.closest?.("[data-request-token]")?.dataset.requestToken || token;
}

function renderAfterSupplierMutation(data){
  generation++;
  renderRequestPage(data);
  window.scrollTo(0,document.body.scrollHeight);
}
async function loadRequest(poll=false){
  const gen=++generation;
  const [data]=await Promise.all([supplierApi(itemPath()),loadRates()]);
  if(gen!==generation)return;
  data.rateKey=rateKey();
  if(poll&&requestDataCache){
    if(JSON.stringify(data)===JSON.stringify(requestDataCache))return;
    const typing=root.querySelector("textarea:focus,input:focus,select:focus,details[open],button:disabled")||
      [...root.querySelectorAll("textarea,input:not([type=hidden])")].some(el=>el.value);
    if(typing){
      root.querySelector("[data-thread]").innerHTML=renderSupplierChat(data);
    }else {rememberForms();renderRequestPage(data);}
  }else renderRequestPage(data);
  seen(itemPath(),data.tracking_events.find(e=>e.status==="sent")?.created_at);
}
function pollHub(){
 if(composing||document.hidden||!token||root.querySelector("[data-sheet][open]")||root.querySelector("button[type=submit]:disabled"))return;
 (page==="dashboard"?loadDashboard(true):loadRequest(true)).catch(()=>null);
}
setInterval(pollHub,15000);
document.addEventListener("visibilitychange",pollHub);

root?.addEventListener("change", (event) => {
  const input = event.target.closest("[data-supplier-chat-file]");
  if (!input) return;
  const label = input.closest(".supplier-file-button");
  const file = input.files?.[0];
  const name = label?.querySelector("[data-supplier-file-name]");
  label?.classList.toggle("has-file", Boolean(file));
  if (label) label.title = file?.name || t("ui.attachFile");
  if (name) name.textContent = file?.name ? file.name.slice(0, 32) : "";
});

root?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  if(form.matches("[data-grid]"))return sendSheet(form);
  const button = form.querySelector("button[type='submit']");
  const requestToken = supplierTokenForElement(form);
  const destination=current;
  const thread=destination||token;
  function delivered(){
    if(root.contains(form)&&current===destination)rememberForms(form);
    else{const d=drafts.get(thread);if(d)for(const key of draftForms)if(form.matches(key))delete d[key]}
  }
  setButtonBusy(button, true);
  try {
    if (form.matches("[data-answer-form]")) {
      const payload = Object.fromEntries(new FormData(form));
      payload.action="quote";
      const data = await supplierApi(`/api/supplier/request/${encodeURIComponent(requestToken)}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      delivered();
      if(root.contains(form)&&current===destination)await renderAfterSupplierMutation(data);
      return;
    }
    if (form.matches("[data-tracking-form]")) {
      const payload = Object.fromEntries(new FormData(form));
      const peers=parcelPeers();
      const also=[...form.querySelectorAll('[data-parcel]:checked')].map(el=>peers[Number(el.dataset.parcel)]);
      if(also.length&&!confirm(L("确认合并发货？","Применить трек ко всем отмеченным деталям? ","Ship selected items together? ") + String(payload.tracking_number)+'\n'+also.map(r=>r.public_number+' · '+localizedItemName(r)).join('\n')))return;
      const data = await supplierApi(`/api/supplier/request/${encodeURIComponent(requestToken)}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      const failed=[];
      for(const r of also){
        try{
          await supplierApi('/api/supplier/request/'+encodeURIComponent(r.access_token),{
            method:'PATCH',body:JSON.stringify({status:'china_tracking',tracking_number:payload.tracking_number})
          });
          r.status='china_tracking';
        }catch{failed.push(r.public_number)}
      }
      if(failed.length)alert(L("以下配件未保存，请重试：","Не сохранились, повторите для ","Retry for ")+failed.join(', '));
      delivered();
      if(root.contains(form)&&current===destination)await renderAfterSupplierMutation(data);
      return;
    }
    if (form.matches("[data-message-form]")) {
      const payload = Object.fromEntries(new FormData(form));
      const hasComment = Boolean(plainText(payload.comment_cn));
      const hasDelivery = Boolean(formHasDeliveryCost(payload));
      const hasAttachment = Boolean(form.querySelector("[data-supplier-chat-file]")?.files?.[0]);
      if (!hasComment && !hasDelivery && !hasAttachment) {
        throw new Error(form.elements.namedItem("delivery_cost_cny") ? t("validation.messageRequiredWithDelivery") : t("validation.messageRequired"));
      }
      await appendChatAttachmentPayload(form, payload);
      if(!root.contains(form)||current!==destination)return;
      if(destination==="general"){
        await post(hubPath,{...payload,action:"message",message:payload.comment_cn});
        delivered();
        if(!root.contains(form)||current!==destination)return;
        form.reset();setButtonBusy(button,false);
        form.querySelector("[data-supplier-chat-file]")?.dispatchEvent(new Event("change",{bubbles:true}));
        await general();return;
      }
      payload.action = hasComment || hasAttachment ? "message" : "delivery_cost";
      const data = await supplierApi(`/api/supplier/request/${encodeURIComponent(requestToken)}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      delivered();
      if(root.contains(form)&&current===destination)await renderAfterSupplierMutation(data);
      return;
    }
  } catch (error) {
    alert(error.message);
    setButtonBusy(button, false);
  }
});

root?.addEventListener("click", async (event) => {
  const langButton = event.target.closest("[data-supplier-lang]");
  if (langButton) {
    rememberForms();
    supplierLang = normalizeLanguage(langButton.dataset.supplierLang) || supplierLang;
    localStorage.setItem(SUPPLIER_LANG_KEY, supplierLang);
    if (page === "dashboard") {
      if(current==="general")root.innerHTML="";
      loadDashboard().catch(fail);
    } else if (requestDataCache) {
      renderRequestPage(requestDataCache);
    } else {
      loadRequest().catch(() => null);
    }
    return;
  }

  const button = event.target.closest("[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  if (action !== "no_stock") return;
  if (!confirm(t("validation.noSupplyConfirm"))) return;
  setButtonBusy(button, true);
  try {
    const requestToken = supplierTokenForElement(button);
    const data = await supplierApi(`/api/supplier/request/${encodeURIComponent(requestToken)}`, {
      method: "POST",
      body: JSON.stringify({ action, comment_cn: "" }),
    });
    if(root.contains(button)){rememberForms();await renderAfterSupplierMutation(data)}
  } catch (error) {
    alert(error.message);
    setButtonBusy(button, false);
  }
});

if (!token && root) {
  syncLanguageMeta(page === "dashboard" ? "page.dashboardTitle" : "page.requestTitle");
  root.innerHTML = `
    <section class="supplier-empty">
      <strong>${escapeHtml(t("empty.supplierCabinet"))}</strong>
      <span class="supplier-muted">${escapeHtml(t("empty.openSupplierLink"))}</span>
    </section>
  `;
} else {
  (page === "dashboard" ? restoreDashboard() : loadRequest()).catch((error) => {
  if (!root) return;
  root.innerHTML = `
    <section class="supplier-empty">
      <strong>${escapeHtml(t("empty.openFailed"))}</strong>
      <span class="supplier-muted">${escapeHtml(error.message)}</span>
    </section>
  `;
  });
}
