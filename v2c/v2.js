"use strict";
// EVLine 2.0 — концепт Claude. Прототип: нічого не надсилає на сервер.
(() => {
  const ru = new URLSearchParams(location.search).get("lang") === "ru";
  const t = (uk, r) => (ru ? r : uk);
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const icon = (name) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;

  // --- Мова ---
  if (ru) {
    document.documentElement.lang = "ru";
    document.title = "EVLine 2.0 (концепт Claude) | Запчасти для авто из Китая";
    $$("[data-ru]").forEach((el) => { el.innerHTML = el.dataset.ru; });
    $$("[data-ru-href]").forEach((el) => { el.setAttribute("href", el.dataset.ruHref); });
    $$("[data-ru-placeholder]").forEach((el) => { el.placeholder = el.dataset.ruPlaceholder; });
    $$("[data-ru-alt]").forEach((el) => { el.alt = el.dataset.ruAlt; });
  }

  // --- Деталі на схемі ---
  const NAMES = {
    fb: ["Передній бампер", "Передний бампер"],
    rb: ["Задній бампер", "Задний бампер"],
    hood: ["Капот", "Капот"],
    trunk: ["Кришка багажника", "Крышка багажника"],
    roof: ["Дах / панорама", "Крыша / панорама"],
    windshield: ["Лобове скло", "Лобовое стекло"],
    "rear-glass": ["Заднє скло", "Заднее стекло"],
    "hl-r": ["Фара права", "Фара правая"],
    "hl-l": ["Фара ліва", "Фара левая"],
    "tl-r": ["Ліхтар задній правий", "Фонарь задний правый"],
    "tl-l": ["Ліхтар задній лівий", "Фонарь задний левый"],
    "ff-r": ["Крило переднє праве", "Крыло переднее правое"],
    "ff-l": ["Крило переднє ліве", "Крыло переднее левое"],
    "rf-r": ["Крило заднє праве", "Крыло заднее правое"],
    "rf-l": ["Крило заднє ліве", "Крыло заднее левое"],
    "fd-r": ["Двері передні праві", "Дверь передняя правая"],
    "fd-l": ["Двері передні ліві", "Дверь передняя левая"],
    "rd-r": ["Двері задні праві", "Дверь задняя правая"],
    "rd-l": ["Двері задні ліві", "Дверь задняя левая"],
    "mirror-r": ["Дзеркало праве", "Зеркало правое"],
    "mirror-l": ["Дзеркало ліве", "Зеркало левое"],
    wheel: ["Колісний диск", "Колёсный диск"],
    susp: ["Підвіска", "Подвеска"],
    sens: ["Датчики та камери", "Датчики и камеры"],
    elec: ["Електрика та блоки", "Электрика и блоки"],
    cool: ["Радіатори", "Радиаторы"],
    int: ["Салон", "Салон"],
    serv: ["Розхідники ТО", "Расходники ТО"],
  };
  const nameOf = (key) => NAMES[key][ru ? 1 : 0];

  const picked = []; // ключі у порядку вибору
  const zones = $$(".car .z");
  const cats = $$("#cats .chip");
  const marks = $("#marks");
  const pickedBox = $("#picked");
  const hint = $("#scheme-hint");
  const partInput = $("#f-part");
  const NS = "http://www.w3.org/2000/svg";

  zones.forEach((zone) => {
    const key = zone.dataset.z;
    zone.setAttribute("tabindex", "0");
    zone.setAttribute("role", "button");
    zone.setAttribute("aria-pressed", "false");
    zone.setAttribute("aria-label", nameOf(key));
    const box = zone.getBBox();
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "mark");
    g.dataset.for = key;
    g.setAttribute("transform", `translate(${box.x + box.width / 2} ${box.y + box.height / 2})`);
    g.innerHTML = '<circle r="8"/><path d="M-3.5 0h7M0-3.500v7"/>';
    marks.appendChild(g);
    zone.addEventListener("click", () => toggle(key));
    zone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(key); }
    });
  });
  cats.forEach((chip) => chip.addEventListener("click", () => toggle(chip.dataset.cat)));

  function toggle(key) {
    const at = picked.indexOf(key);
    if (at >= 0) picked.splice(at, 1); else picked.push(key);
    hint.textContent = picked.length
      ? t("обрано: ", "выбрано: ") + picked.length
      : t("можна кілька", "можно несколько");
    render();
  }

  function render() {
    zones.forEach((zone) => {
      const on = picked.includes(zone.dataset.z);
      zone.classList.toggle("sel", on);
      zone.setAttribute("aria-pressed", String(on));
    });
    $$(".mark", marks).forEach((m) => {
      const on = picked.includes(m.dataset.for);
      m.classList.toggle("sel", on);
      $("path", m).setAttribute("d", on ? "M-4 0l3 3 5-6" : "M-3.5 0h7M0-3.500v7");
    });
    cats.forEach((chip) => chip.classList.toggle("sel", picked.includes(chip.dataset.cat)));
    pickedBox.hidden = !picked.length;
    pickedBox.innerHTML = picked.map((key) =>
      `<button type="button" class="tag" data-key="${key}" aria-label="${t("Прибрати", "Убрать")}: ${nameOf(key)}">${nameOf(key)}${icon("x")}</button>`
    ).join("");
  }
  pickedBox.addEventListener("click", (e) => {
    const tag = e.target.closest(".tag");
    if (tag) toggle(tag.dataset.key);
  });

  const partsText = () => {
    const list = picked.map(nameOf);
    const extra = partInput.value.trim();
    if (extra) list.push(extra);
    return list.join(", ");
  };

  // --- Кроки ---
  const calc = $("#calc");
  const steps = $$(".step");
  const dots = $$("[data-dot]");
  function go(n, scroll = true) {
    steps.forEach((s) => { s.hidden = Number(s.dataset.step) !== n; });
    dots.forEach((d) => {
      const k = Number(d.dataset.dot);
      d.classList.toggle("on", k === n);
      d.classList.toggle("was", k < n);
    });
    if (scroll) {
      const top = calc.getBoundingClientRect().top + scrollY - 68;
      if (Math.abs(scrollY - top) > 40) scrollTo({ top, behavior: "smooth" });
    }
  }
  const car = $("#f-car");
  const phone = $("#f-phone");
  const vin = $("#f-vin");
  const err = $("#form-err");

  $("#to-step2").addEventListener("click", () => {
    $("#summary1").textContent = partsText() || t("Деталь уточнимо разом — змінити", "Деталь уточним вместе — изменить");
    go(2);
  });
  $("#to-step1").addEventListener("click", () => go(1));

  $$(".brands-pick .chip").forEach((chip) => chip.addEventListener("click", () => {
    $$(".brands-pick .chip").forEach((c) => c.classList.toggle("sel", c === chip));
    const brand = chip.dataset.brand;
    car.value = brand ? brand + " " : "";
    car.focus();
  }));

  $("#add-vin").addEventListener("click", (e) => {
    const wrap = $("#vin-wrap");
    wrap.hidden = !wrap.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!wrap.hidden));
    if (!wrap.hidden) vin.focus(); else vin.value = "";
  });
  const photo = $("#f-photo");
  $("#add-photo").addEventListener("click", () => photo.click());
  photo.addEventListener("change", () => {
    $("#photo-label").textContent = photo.files[0] ? photo.files[0].name : t("Фото деталі", "Фото детали");
  });

  [car, phone, vin].forEach((el) => el.addEventListener("input", () => { el.classList.remove("bad"); err.hidden = true; }));

  $("#quote").addEventListener("submit", (e) => {
    e.preventDefault();
    const fail = (el, msg) => { el.classList.add("bad"); err.textContent = msg; err.hidden = false; el.focus(); };
    if (!car.value.trim()) return fail(car, t("Вкажіть марку та модель авто", "Укажите марку и модель авто"));
    const digits = phone.value.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) return fail(phone, t("Перевірте номер телефону", "Проверьте номер телефона"));
    const v = vin.value.trim();
    if (v && !/^[A-HJ-NPR-Z0-9]{17}$/i.test(v)) return fail(vin, t("VIN має містити 17 символів", "VIN должен содержать 17 символов"));
    const via = $("input[name=via]:checked").value;
    const viaText = via === "call" ? t("передзвонимо", "перезвоним") : t("відповімо у ", "ответим в ") + via;
    $("#summary3").textContent = [car.value.trim(), partsText()].filter(Boolean).join(" · ") + " — " + viaText;
    // Тут у робочій версії: один POST у CRM, і лише після підтвердження — цей екран.
    go(3);
  });

  $("#restart").addEventListener("click", () => {
    $("#quote").reset();
    picked.length = 0;
    render();
    hint.textContent = t("можна кілька", "можно несколько");
    $("#vin-wrap").hidden = true;
    $("#photo-label").textContent = t("Фото деталі", "Фото детали");
    $$(".brands-pick .chip").forEach((c) => c.classList.remove("sel"));
    go(1);
  });

  // --- Приклади цін → форма ---
  $$(".price-row").forEach((row) => row.addEventListener("click", () => {
    partInput.value = ru ? row.dataset.partRu : row.dataset.partUk;
    car.value = row.dataset.car;
    $("#summary1").textContent = partsText();
    go(2);
    setTimeout(() => { car.focus(); car.select(); }, 450);
  }));

  // --- Меню ---
  const burger = $(".burger");
  const nav = $("#nav");
  const setNav = (open) => {
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.innerHTML = icon(open ? "x" : "menu");
  };
  burger.addEventListener("click", () => setNav(!nav.classList.contains("open")));
  document.addEventListener("click", (e) => {
    $$("details.dd[open]").forEach((d) => { if (!d.contains(e.target)) d.open = false; });
    if (!e.target.closest(".hdr") || e.target.closest(".nav a")) setNav(false);
  });

  // --- Нижня панель і месенджери ---
  const dock = $("#dock");
  const sheet = $("#sheet");
  const chatBtn = $("#dock-chat");
  const setSheet = (open) => { sheet.hidden = !open; chatBtn.setAttribute("aria-expanded", String(open)); };
  chatBtn.addEventListener("click", () => setSheet(true));
  sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("a")) setSheet(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    setSheet(false); setNav(false);
    $$("details.dd[open]").forEach((d) => { d.open = false; });
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => dock.classList.toggle("calc-on", entry.isIntersecting), { threshold: 0.2 }).observe(calc);
  }
})();
