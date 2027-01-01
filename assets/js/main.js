function ensureCoreNavItems() {
  document.querySelectorAll(".nav").forEach((nav) => {
    const links = Array.from(nav.querySelectorAll("a"));
    if (links.length < 2) return;

    const text = document.documentElement.lang.toLowerCase();
    const isRu = text.startsWith("ru") || window.location.pathname.startsWith("/ru/");
    const isEn = text.startsWith("en");
    const hasStoItem = links.some((link) => {
      const value = `${link.textContent || ""} ${link.getAttribute("href") || ""}`;
      return /spivpratsya-sto|sotrudnichestvo-sto|для сто|\/en\/workshops\//i.test(value);
    });

    if (!hasStoItem) {
      const item = document.createElement("a");
      item.href = isEn ? "/en/workshops/" : isRu ? "/ru/sotrudnichestvo-sto/" : "/spivpratsya-sto/";
      item.textContent = isEn ? "For workshops" : "Для СТО";
      links[1].after(item);
    }
  });
}

function ensureMetaTracking() {
  if (window.__EVLINE_META_TRACKING_LOADED__ || document.querySelector('script[data-evline-meta-tracking]')) return;
  const script = document.createElement("script");
  script.src = isEnglishPage() ? "/assets/js/meta-tracking.js?v=20261207-en" : "/assets/js/meta-tracking.js?v=20261110-compact-consent-1";
  script.async = false;
  script.dataset.evlineMetaTracking = "";
  document.head.append(script);
}

function ensureLeadNextSteps() {
  if (window.EVLineLeadNextSteps || document.querySelector('script[data-evline-lead-next-steps]')) return;
  const script = document.createElement("script");
  script.src = isEnglishPage() ? "/assets/js/lead-next-steps.js?v=20261207-en" : "/assets/js/lead-next-steps.js?v=20261110-next-steps-1";
  script.defer = true;
  script.dataset.evlineLeadNextSteps = "";
  document.head.append(script);
}

function ensureContactTracking() {
  if (window.__EVLINE_CONTACT_TRACKING_LOADED__ || document.querySelector('script[data-evline-contact-tracking]')) return;
  const script = document.createElement("script");
  script.src = "/assets/js/contact-tracking.js?v=20261110-next-steps-1";
  script.async = false;
  script.dataset.evlineContactTracking = "";
  document.head.append(script);
}

ensureMetaTracking();
ensureContactTracking();
ensureLeadNextSteps();

ensureCoreNavItems();

const navToggle = document.querySelector("[data-nav-toggle]");
const siteNav = document.querySelector("#site-nav");

if (navToggle && siteNav) {
  navToggle.addEventListener("click", () => {
    const isOpen = document.body.classList.toggle("nav-open");
    navToggle.setAttribute("aria-expanded", String(isOpen));
  });

  siteNav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      document.body.classList.remove("nav-open");
      navToggle.setAttribute("aria-expanded", "false");
    }
  });
}

document.querySelectorAll("[data-year]").forEach((node) => {
  node.textContent = new Date().getFullYear();
});

function closeLanguageSwitches(except) {
  document.querySelectorAll(".language-switch[open]").forEach((switcher) => {
    if (switcher !== except) switcher.removeAttribute("open");
  });
}

document.addEventListener("click", (event) => {
  const target = event.target;
  const currentSwitch = target instanceof Element ? target.closest(".language-switch") : null;
  closeLanguageSwitches(currentSwitch);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeLanguageSwitches();
});

function optionalTrackingStorage(name) {
  // Accessing the Storage property itself can throw when the browser blocks it.
  try { return window[name] || null; } catch { return null; }
}

function readTrackingStore(store, key) {
  try {
    return JSON.parse(store.getItem(key) || "{}") || {};
  } catch {
    return {};
  }
}

function writeTrackingStore(store, key, value) {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {}
}

function trackingData(form) {
  const params = new URLSearchParams(window.location.search);
  const now = new Date().toISOString();
  const storageKey = "evline_attribution_v1";
  const sessionKey = "evline_tracking";
  const ttlMs = 90 * 24 * 60 * 60 * 1000;
  const current = {
    utm_source: params.get("utm_source") || "",
    utm_medium: params.get("utm_medium") || "",
    utm_campaign: params.get("utm_campaign") || "",
    utm_term: params.get("utm_term") || "",
    utm_content: params.get("utm_content") || "",
    gclid: params.get("gclid") || "",
    gbraid: params.get("gbraid") || "",
    wbraid: params.get("wbraid") || "",
    fbclid: params.get("fbclid") || "",
    landing_page: window.location.href,
    referrer: document.referrer,
    page_url: window.location.href,
    submitted_at: now,
    visitor_id: readOrCreateTrackingId(optionalTrackingStorage("localStorage"), "evline_visitor_id_v1"),
    session_id: readOrCreateTrackingId(optionalTrackingStorage("sessionStorage"), "evline_session_id_v1"),
  };
  const hasFreshMetaClick = Boolean(params.get("fbclid"));
  const hasFreshGoogleClick = Boolean(params.get("gclid") || params.get("gbraid") || params.get("wbraid"));
  if (hasFreshMetaClick) {
    current.utm_source = current.utm_source || "meta";
    current.utm_medium = current.utm_medium || "paid_social";
    current.gclid = "";
    current.gbraid = "";
    current.wbraid = "";
  } else if (hasFreshGoogleClick) {
    current.fbclid = "";
  }
  const keys = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "gbraid", "wbraid", "fbclid"];
  let saved = readTrackingStore(optionalTrackingStorage("localStorage"), storageKey);
  if (saved.expires_at && Number(saved.expires_at) < Date.now()) {
    saved = {};
  }
  if (!Object.keys(saved).length) saved = readTrackingStore(optionalTrackingStorage("sessionStorage"), sessionKey);
  if (hasFreshMetaClick || hasFreshGoogleClick) {
    saved = {};
  }

  const hasTracking = keys.some((key) => current[key]);
  if (hasTracking) {
    saved = {
      ...saved,
      ...current,
      landing_page: saved.landing_page || current.landing_page,
      referrer: saved.referrer || current.referrer || "",
      tracking_captured_at: saved.tracking_captured_at || now,
      expires_at: Date.now() + ttlMs,
    };
    writeTrackingStore(optionalTrackingStorage("localStorage"), storageKey, saved);
    writeTrackingStore(optionalTrackingStorage("sessionStorage"), sessionKey, saved);
  }
  keys.forEach((key) => {
    if (!current[key] && saved[key]) current[key] = saved[key];
  });
  current.landing_page = saved.landing_page || current.landing_page;
  current.referrer = saved.referrer || current.referrer || "";
  current.tracking_captured_at = saved.tracking_captured_at || now;
  current.page_url = window.location.href;
  current.submitted_at = now;
  if (form) {
    current.form_id = form.id || form.getAttribute("name") || "";
    current.form_name = form.dataset.formName || form.getAttribute("aria-label") || form.id || "";
  }
  return current;
}

function readOrCreateTrackingId(store, key) {
  try {
    let value = store.getItem(key);
    if (!value) {
      value = window.crypto?.randomUUID?.() || `evl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      store.setItem(key, value);
    }
    return value;
  } catch {
    return `evl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

trackingData();

function leadEndpoint() {
  if (window.EVLINE_LEAD_ENDPOINT) return window.EVLINE_LEAD_ENDPOINT;
  if (window.location.hostname === "jv4043245.github.io") {
    return "https://evline.pages.dev/api/leads";
  }
  return "/api/leads";
}

function setFormMessage(form, message, isError = false) {
  let node = form.querySelector("[data-form-message]");
  if (!node) {
    node = document.createElement("div");
    node.dataset.formMessage = "";
    node.className = "form__note";
    (form.querySelector(".form__actions") || form).append(node);
  }
  node.textContent = message;
  node.setAttribute("role", "status");
  node.setAttribute("aria-live", "polite");
  const lightForm = form.matches("[data-light-form]") ||
    (form.matches(".brand-seo-form") && !form.closest(".byd-seo-page"));
  node.style.color = lightForm
    ? (isError ? "#b91c1c" : "#17633a")
    : (isError ? "#fecaca" : "rgba(255, 255, 255, 0.78)");
  return node;
}

const pendingLeadForms = new WeakSet();
const leadAttempts = new WeakMap();

// A timed-out request may already be saved. Never retry automatically; reuse
// the event ID for an explicit retry of unchanged fields in this page session.
function prepareLeadAttempt(form, payload) {
  const fingerprint = form ? JSON.stringify(Array.from(new FormData(form))) : "";
  const previous = form && leadAttempts.get(form);
  if (previous?.fingerprint === fingerprint) payload.meta_event_id = previous.eventId;
  payload = prepareMetaLeadPayload(payload);
  if (form) leadAttempts.set(form, { fingerprint, eventId: payload.meta_event_id });
  return payload;
}

async function requestLeadConfirmation(payload) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  let timer;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(leadEndpoint(), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true,
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (!response.ok) throw new Error("lead_not_confirmed");
        const result = await response.json();
        if (result?.ok !== true || typeof result.lead_id !== "string" || !result.lead_id.trim()) {
          throw new Error("lead_not_confirmed");
        }
        return result;
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("lead_confirmation_timeout"));
          controller?.abort();
        }, 15000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function formFeedbackCopy(form) {
  const language = (form.dataset.lang || document.documentElement.lang).toLowerCase();
  if (language.startsWith("en")) return {
    pending: "Sending…",
    saved: "We received your request. An EVLine adviser will contact you.",
    failed: "We could not confirm your request. Your details are still in the form. Contact us directly:",
    telegram: "Message us on Telegram",
    phone: "Call us",
  };
  if (language.startsWith("ru")) return {
    pending: "Отправляем...",
    saved: "Заявка сохранена. Менеджер EVLine свяжется с вами.",
    failed: "Не удалось подтвердить отправку заявки. Данные остались в форме. Свяжитесь с менеджером:",
    telegram: "Написать в Telegram",
    phone: "Позвонить",
  };
  if (language.startsWith("ro")) return {
    pending: "Se trimite...",
    saved: "Solicitarea a fost salvată. Un manager EVLine te va contacta.",
    failed: "Nu am putut confirma trimiterea solicitării. Datele au rămas în formular. Contactează managerul:",
    telegram: "Scrie pe Telegram",
    phone: "Sună",
  };
  return {
    pending: "Надсилаємо...",
    saved: "Заявку збережено. Менеджер EVLine зв’яжеться з вами.",
    failed: "Не вдалося підтвердити надсилання заявки. Дані залишилися у формі. Зв’яжіться з менеджером:",
    telegram: "Написати в Telegram",
    phone: "Зателефонувати",
  };
}

function showLeadSaved(form, type) {
  if (form.dataset.leadSuccess) return setFormMessage(form, form.dataset.leadSuccess);
  const node = setFormMessage(form, formFeedbackCopy(form).saved);
  const language = (form.dataset.lang || document.documentElement.lang || "").toLowerCase();
  if (language.startsWith("ro") || !window.EVLineLeadNextSteps) return node;
  try {
    const intent = form.dataset.leadIntent || type;
    window.EVLineLeadNextSteps.render(node, { lang: language, type: intent });
  } catch {}
  return node;
}

function showLeadFallback(form, message, type) {
  const copy = formFeedbackCopy(form);
  const node = setFormMessage(form, copy.failed, true);
  const telegram = document.createElement("a");
  telegram.href = `https://t.me/${telegramUsernameForType(type)}?text=${encodeURIComponent(message)}`;
  telegram.target = "_blank";
  telegram.rel = "noopener";
  telegram.textContent = copy.telegram;
  const phone = document.createElement("a");
  phone.href = type === "byd" ? "tel:+380630630304" : "tel:+380935251024";
  phone.textContent = copy.phone;
  for (const link of [telegram, phone]) {
    link.style.color = "inherit";
    link.style.textDecoration = "underline";
  }
  node.append(" ", telegram, " · ", phone);
}

function detectLeadType(payload = {}) {
  if (payload.type === "parts" || payload.type === "byd") return payload.type;
  const joined = [
    payload.type,
    payload.topic,
    payload.service,
    payload.form_type,
    window.location.pathname,
  ].join(" ").toLowerCase();
  return joined.includes("byd") || joined.includes("zeekr") || joined.includes("зикр") || joined.includes("зікр") || joined.includes("програм") || joined.includes("оновлен") || joined.includes("obnovlen")
    ? "byd"
    : "parts";
}

function telegramUsernameForType(type) {
  return type === "byd" ? "evline_tech" : "evline_support";
}

function openTelegramMessage(message, username = "evline_support", ctaText = "") {
  const text = String(message || "").trim();
  if (!text) return;
  const activeControl = document.activeElement?.matches?.("button, a, input[type='submit']")
    ? document.activeElement
    : null;
  const activeText = activeControl?.textContent || activeControl?.value || "";
  const contactEvent = {
    channel: "telegram",
    intent_type: username === "evline_tech" ? "byd" : "parts",
    destination: `@${username}`,
    cta_id: "programmatic-telegram",
    cta_text: String(ctaText || activeText || "Telegram").replace(/\s+/g, " ").trim().slice(0, 240),
  };
  if (window.EVLineContactTracking) {
    window.EVLineContactTracking.track(contactEvent);
  } else {
    window.__EVLINE_PENDING_CONTACT_EVENTS__ = window.__EVLINE_PENDING_CONTACT_EVENTS__ || [];
    window.__EVLINE_PENDING_CONTACT_EVENTS__.push(contactEvent);
  }
  try {
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  } catch {}
  // With noopener a successful open can also return null. Never infer delivery from it.
  try {
    window.open(`https://t.me/${username}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  } catch {}
}

function isRussianPage() {
  return document.documentElement.lang.toLowerCase().startsWith("ru");
}

function isEnglishPage() {
  return document.documentElement.lang.toLowerCase().startsWith("en");
}

function prepareMetaLeadPayload(payload) {
  if (window.EVLineMetaTracking) {
    return window.EVLineMetaTracking.prepareLeadPayload(payload);
  }
  if (!payload.meta_event_id) {
    payload.meta_event_id = `evline-lead-${window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`}`;
  }
  try {
    const consent = JSON.parse(optionalTrackingStorage("localStorage").getItem("evline_privacy_consent_v1") || "{}");
    payload.marketing_consent = consent.marketing === true ? 1 : 0;
    payload.marketing_consent_at = consent.decided_at || "";
    payload.consent_version = consent.version || "2026-07-30";
  } catch {
    payload.marketing_consent = 0;
    payload.consent_version = "2026-07-30";
  }
  return payload;
}

function trackMetaLead(payload) {
  if (window.EVLineMetaTracking) {
    window.EVLineMetaTracking.trackLead(payload);
    return;
  }
  window.__EVLINE_PENDING_META_LEADS__ = window.__EVLINE_PENDING_META_LEADS__ || [];
  window.__EVLINE_PENDING_META_LEADS__.push(payload);
}

async function sendLeadToCrm(payload, form) {
  payload = prepareLeadAttempt(form, payload);
  const eventPayload = {
    event: "evline_lead_submit",
    lead_type: payload.type || detectLeadType(payload),
    form_id: payload.form_id || "",
    form_name: payload.form_name || "",
    source: payload.utm_source || payload.source || "",
    medium: payload.utm_medium || payload.medium || "",
    campaign: payload.utm_campaign || payload.campaign || "",
    term: payload.utm_term || payload.term || "",
    has_gclid: Boolean(payload.gclid),
    has_gbraid: Boolean(payload.gbraid),
    has_wbraid: Boolean(payload.wbraid),
  };
  const result = await requestLeadConfirmation(payload);
  if (form) leadAttempts.delete(form);
  // Analytics failure must not hide a confirmed CRM save.
  try { if (window.dataLayer) window.dataLayer.push(eventPayload); } catch {}
  try { if (typeof window.gtag === "function") window.gtag("event", "generate_lead", eventPayload); } catch {}
  try { trackMetaLead(payload); } catch {}
  return result;
}

// Trust note under parts request forms: how payment works.
document.querySelectorAll("form[data-telegram-parts-form]").forEach((form) => {
  if (form.querySelector("[data-payment-note]")) return;
  const language = (form.dataset.lang || document.documentElement.lang || "").toLowerCase();
  if (language.startsWith("ro")) return;
  const note = document.createElement("p");
  note.dataset.paymentNote = "";
  note.textContent = language.startsWith("en")
    ? "Pay only to the sole proprietor's business account. We confirm the price in your invoice and agreement before payment."
    : language.startsWith("ru")
    ? "Оплата — только на счет ФОП. Цену фиксируем в счете и договоре до оплаты."
    : "Оплата — лише на рахунок ФОП. Ціну фіксуємо в рахунку та договорі до оплати.";
  note.style.cssText = "margin:4px 0 0;font-size:12.5px;line-height:1.4;opacity:.75;grid-column:1/-1";
  form.append(note);
});

document.querySelectorAll(".quote-hero").forEach((hero) => {
  const form = hero.querySelector("form[data-quote]");
  if (!form) return;
  const car = form.elements.car;
  const bar = document.querySelector("[data-parts-mobile-contactbar]");
  if (bar && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(([entry]) => {
      bar.classList.toggle("quote-bar-hidden", entry.isIntersecting);
    });
    observer.observe(hero);
  }
  const buttons = hero.querySelectorAll("[data-model]");
  function highlightModel() {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(car.value === button.dataset.model));
    }
  }
  for (const button of buttons) {
    button.addEventListener("click", () => {
      car.value = button.dataset.model;
      car.dispatchEvent(new Event("input", { bubbles: true }));
      form.elements.part.focus({ preventScroll: true });
    });
  }
  car.addEventListener("input", highlightModel);
  form.addEventListener("reset", () => queueMicrotask(highlightModel));
  window.addEventListener("pageshow", highlightModel);
});

document.querySelectorAll("[data-telegram-parts-form]").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (pendingLeadForms.has(form)) return;
    const submitText = event.submitter?.textContent || form.querySelector("button[type='submit']")?.textContent || "";
    const data = Object.fromEntries(new FormData(form));
    const car = String(data.car || "").trim();
    const vin = String(data.vin || "").trim().toUpperCase();
    const part = String(data.part || "").trim();
    const phone = String(data.phone || data.contact || data.tel || "").trim();
    const ru = isRussianPage();
    const type = "parts";

    const lines = isEnglishPage()
      ? ["Hello! I am looking for a part.", `Vehicle: ${car || "-"}`, `VIN: ${vin || "-"}`, `Part: ${part || "-"}`, `Phone: ${phone || "-"}`, "Please confirm the price and delivery time."]
      : ru
      ? [
          "Добрый день! Хочу подобрать запчасть.",
          `Модель авто: ${car || "-"}`,
          `VIN-код: ${vin || "-"}`,
          `Что нужно: ${part || "-"}`,
          `Телефон: ${phone || "-"}`,
          "Подскажите, пожалуйста, цену и срок доставки.",
        ]
      : [
          "Добрий день! Хочу підібрати запчастину.",
          `Модель авто: ${car || "-"}`,
          `VIN-код: ${vin || "-"}`,
          `Що потрібно: ${part || "-"}`,
          `Телефон: ${phone || "-"}`,
          "Підкажіть, будь ласка, ціну та строк доставки.",
        ];

    const payload = {
      ...data,
      car,
      vin,
      part,
      phone,
      type,
      message: part,
      ...trackingData(form),
    };

    const copy = formFeedbackCopy(form);
    const button = form.querySelector("button[type='submit']");
    const originalButtonText = button?.textContent || "";
    pendingLeadForms.add(form);
    form.setAttribute("aria-busy", "true");
    if (button) {
      button.disabled = true;
      button.textContent = copy.pending;
    }
    setFormMessage(form, copy.pending);

    sendLeadToCrm(payload, form)
      .then(() => {
        form.reset();
        showLeadSaved(form, type);
      })
      .catch(() => {
        showLeadFallback(form, lines.join("\n"), type);
      })
      .finally(() => {
        pendingLeadForms.delete(form);
        form.removeAttribute("aria-busy");
        if (button) {
          button.disabled = false;
          button.textContent = originalButtonText;
        }
        if (form.hasAttribute("data-quote")) {
          form.querySelector("[data-form-message]")?.scrollIntoView?.({ block: "nearest" });
        }
      });

    // On brand pages Telegram is a separate explicit action, including after a failed request.
    if (!form.hasAttribute("data-quote")) {
      openTelegramMessage(lines.join("\n"), telegramUsernameForType(type), submitText);
    }
  });
});

document.querySelectorAll("[data-byd-seo-form]").forEach((form) => {
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (pendingLeadForms.has(form)) return;
    const data = Object.fromEntries(new FormData(form));
    const car = String(data.car || "").trim();
    const vin = String(data.vin || "").trim().toUpperCase();
    const issue = String(data.issue || "").trim();
    const contact = String(data.contact || data.phone || "").trim();
    const topic = String(form.dataset.topic || data.topic || "Програмування BYD").trim();
    const ru = form.dataset.lang === "ru" || isRussianPage();
    const type = "byd";
    const button = form.querySelector("button[type='submit']");
    const originalButtonText = button?.textContent || "";
    const copy = formFeedbackCopy(form);

    const lines = isEnglishPage()
      ? ["Hello! I need help with my BYD.", `Service: ${topic}`, `Vehicle: ${car || "-"}`, `VIN: ${vin || "-"}`, `Issue: ${issue || "-"}`, `Phone: ${contact || "-"}`]
      : ru
      ? [
          "Добрый день! Нужна консультация по BYD.",
          `Тема: ${topic}`,
          `Модель: ${car || "-"}`,
          `VIN-код: ${vin || "-"}`,
          `Что беспокоит: ${issue || "-"}`,
          `Телефон: ${contact || "-"}`,
          "Подскажите, пожалуйста, что можно проверить и какая стоимость.",
        ]
      : [
          "Добрий день! Потрібна консультація по BYD.",
          `Тема: ${topic}`,
          `Модель: ${car || "-"}`,
          `VIN-код: ${vin || "-"}`,
          `Що турбує: ${issue || "-"}`,
          `Телефон: ${contact || "-"}`,
          "Підкажіть, будь ласка, що можна перевірити та яка вартість.",
        ];

    const payload = {
      ...data,
      type,
      topic,
      car,
      vin,
      phone: contact,
      contact,
      part: issue || topic,
      item_name: issue || topic,
      message: issue,
      ...trackingData(form),
    };
    if (!payload.form_name) {
      payload.form_name = `SEO-форма BYD: ${topic}`;
    }

    pendingLeadForms.add(form);
    form.setAttribute("aria-busy", "true");
    if (button) {
      button.disabled = true;
      button.textContent = copy.pending;
    }
    setFormMessage(form, copy.pending);

    sendLeadToCrm(payload, form)
      .then(() => {
        form.reset();
        showLeadSaved(form, type);
      })
      .catch(() => {
        showLeadFallback(form, lines.join("\n"), type);
      })
      .finally(() => {
        pendingLeadForms.delete(form);
        form.removeAttribute("aria-busy");
        if (button) {
          button.disabled = false;
          button.textContent = originalButtonText;
        }
      });

    openTelegramMessage(lines.join("\n"), telegramUsernameForType(type), originalButtonText);
  });
});

document.querySelectorAll("[data-lead-form], [data-telegram-form]").forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pendingLeadForms.has(form)) return;
    const button = form.querySelector("button[type='submit']");
    const originalButtonText = button?.textContent || "";
    const payload = {
      ...Object.fromEntries(new FormData(form)),
      ...trackingData(form),
    };
    payload.type = detectLeadType(payload);

    const ru = isRussianPage();
    const copy = formFeedbackCopy(form);

    pendingLeadForms.add(form);
    form.setAttribute("aria-busy", "true");
    if (button) {
      button.disabled = true;
      button.textContent = copy.pending;
    }
    setFormMessage(form, copy.pending);

    try {
      await sendLeadToCrm(payload, form);

      form.reset();
      showLeadSaved(form, payload.type);
    } catch (error) {
      const en = isEnglishPage();
      const topic = payload.topic || (en ? "EVLine request" : "Запит EVLine");
      const lines = en
        ? [`Request: ${topic}`, `Name: ${payload.name || "-"}`, `Phone: ${payload.phone || "-"}`, `Vehicle: ${payload.car || "-"}`, `VIN: ${payload.vin || "-"}`]
        : ru
        ? [
            `Запрос: ${topic}`,
            `Имя: ${payload.name || "-"}`,
            `Телефон: ${payload.phone || "-"}`,
            `Модель авто: ${payload.car || "-"}`,
            `VIN: ${payload.vin || "-"}`,
          ]
        : [
            `Запит: ${topic}`,
            `Ім'я: ${payload.name || "-"}`,
            `Телефон: ${payload.phone || "-"}`,
            `Модель авто: ${payload.car || "-"}`,
            `VIN: ${payload.vin || "-"}`,
          ];
      if (payload.part) lines.push(en ? `Part: ${payload.part}` : ru ? `Запчасть: ${payload.part}` : `Запчастина: ${payload.part}`);
      lines.push(en ? `Details: ${payload.message || "-"}` : ru ? `Что нужно: ${payload.message || "-"}` : `Що потрібно: ${payload.message || "-"}`);
      showLeadFallback(form, lines.join("\n"), payload.type);
      openTelegramMessage(lines.join("\n"), telegramUsernameForType(payload.type), originalButtonText);
    } finally {
      pendingLeadForms.delete(form);
      form.removeAttribute("aria-busy");
      if (button) {
        button.disabled = false;
        button.textContent = originalButtonText;
      }
    }
  });
});
