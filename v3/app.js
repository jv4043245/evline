// EVLine 3.0, концепт. Форма ничего не отправляет: ни в CRM, ни в аналитику.
{
const $ = id => document.getElementById(id);
const nav = $("nav"), menu = document.querySelector(".menu");
menu.addEventListener("click", () => menu.setAttribute("aria-expanded", String(nav.classList.toggle("open"))));
nav.addEventListener("click", e => { if (e.target.closest("a")) { nav.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); } });

if ($("rest") && matchMedia("(max-width:640px)").matches) $("rest").open = false;

const kg = $("kg");
if (kg) {
  const from = $("calc").dataset.from;
  const show = () => {
    const w = +kg.value, bulk = w >= 30;
    $("kg-out").textContent = `${w} кг`;
    $("air").textContent = `${from} $${Math.round(w * (bulk ? 11.3 : 15.5))}`;
    $("sea").textContent = `${from} $${Math.round(w * (bulk ? 2.5 : 5.6))}`;
  };
  kg.addEventListener("input", show);
  show();
}

const KEY = "evline-v3-draft";
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const badge = n => { const b = $("dock-n"); if (b) { b.textContent = n; b.hidden = !n; } };

const form = $("ask");
if (!form) badge((load().parts || []).length);
else {
  const D = JSON.parse($("data").textContent), ru = D.lang === "ru", t = (uk, r) => (ru ? r : uk);
  const car = $("car"), list = $("car-list"), need = $("need"), phone = $("phone");
  const part = k => D.parts.find(p => p.k === k);
  const norm = s => s.toLowerCase().replace(/[^a-zа-яіїєґё0-9]+/g, " ").trim();
  const draft = load();
  // Черновик живёт до закрытия вкладки. Телефон и VIN в него не попадают.
  const state = { parts: (draft.parts || []).filter(p => part(p.k)), slug: form.dataset.car || draft.slug || "", all: false, photos: 0 };
  const find = slug => D.cars.find(c => c.s === slug);

  const say = (el, text, ok) => { el.textContent = text; el.hidden = !text; el.classList.toggle("ok", !!ok); };
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ parts: state.parts, slug: state.slug })); } catch { /* хранилище закрыто */ } };

  // VIN
  const YEARS = "JKLMNPRSTVWXY";
  const cleanVin = s => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  function readVin(raw) {
    const v = cleanVin(raw);
    if (v.length !== 17 || !/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return null;
    const val = c => (c >= "0" && c <= "9" ? +c : { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }[c]);
    const sum = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2].reduce((s, w, i) => s + w * val(v[i]), 0) % 11;
    const y = YEARS.indexOf(v[9]);
    return {
      v, china: v[0] === "L", valid: v[8] === (sum === 10 ? "X" : String(sum)),
      year: y >= 0 && 2018 + y <= new Date().getFullYear() + 1 ? 2018 + y : 0,
      brand: /^(LGX|LC0)/.test(v) ? "BYD" : /^(LSV|LFV)/.test(v) ? "Volkswagen" : "",
    };
  }
  function vinText(r) {
    if (r.china && !r.valid) return [t("Перевірте VIN: схоже, в одному із символів помилка.", "Проверьте VIN: похоже, в одном из символов ошибка."), false];
    const info = [r.brand, r.year ? t(`${r.year} рік`, `${r.year} год`) : ""].filter(Boolean).join(", ");
    return [t("VIN прийнято", "VIN принят") + (info ? `: ${info}` : "."), true];
  }

  // Машина
  let active = -1, shown = [];
  const close = () => { list.hidden = true; car.setAttribute("aria-expanded", "false"); car.removeAttribute("aria-activedescendant"); active = -1; };
  function mark(i) {
    active = i;
    [...list.children].forEach((li, n) => { li.setAttribute("aria-selected", String(n === i)); if (n === i) li.scrollIntoView({ block: "nearest" }); });
    if (i >= 0) car.setAttribute("aria-activedescendant", `car-${i}`);
  }
  function suggest() {
    const words = norm(car.value).split(" ").filter(Boolean);
    const exact = find(state.slug)?.n === car.value;
    shown = exact || !words.length ? D.cars.slice(0, 8) : D.cars.filter(c => { const hay = " " + norm(`${c.n} ${c.a}`); return words.every(w => hay.includes(" " + w)); }).slice(0, 8);
    list.replaceChildren(...shown.map((c, i) => { const li = document.createElement("li"); li.id = `car-${i}`; li.setAttribute("role", "option"); li.setAttribute("aria-selected", "false"); li.textContent = c.n; return li; }));
    active = -1; list.hidden = !shown.length; car.setAttribute("aria-expanded", String(!!shown.length));
  }
  function choose(c) { state.slug = c.s; car.value = c.n; say($("car-note"), ""); close(); save(); draw(); }
  car.addEventListener("focus", () => { if (!readVin(car.value)) suggest(); });
  car.addEventListener("input", () => {
    state.slug = "";
    const r = readVin(car.value), raw = cleanVin(car.value);
    if (r) { say($("car-note"), ...vinText(r)); close(); }
    else { say($("car-note"), /^L[A-Z0-9]{9,}$/.test(raw) && raw.length !== 17 ? t(`У VIN 17 символів, зараз ${raw.length}.`, `В VIN 17 символов, сейчас ${raw.length}.`) : ""); suggest(); }
    save(); draw();
  });
  car.addEventListener("keydown", e => {
    if (e.key === "Escape") return close();
    if (e.key === "Enter" && !list.hidden && active >= 0) { e.preventDefault(); return choose(shown[active]); }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    if (list.hidden) suggest();
    if (shown.length) mark((active + (e.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + shown.length) % shown.length);
  });
  car.addEventListener("blur", () => setTimeout(close, 120));
  list.addEventListener("mousedown", e => { e.preventDefault(); const i = [...list.children].indexOf(e.target.closest("li")); if (i >= 0) choose(shown[i]); });

  // Детали
  function add(k, o = null) {
    const had = state.parts.find(p => p.k === k);
    if (had) had.o = o ?? had.o; else state.parts.push({ k, o });
    save(); draw();
  }
  function drop(k) { state.parts = state.parts.filter(p => p.k !== k); save(); draw(); }
  const label = p => { const d = part(p.k); return d.n + (p.o != null && d.o[p.o] ? ` (${d.o[p.o]})` : ""); };
  const button = (text, on, fn, cls = "") => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.className = cls; if (on != null) b.setAttribute("aria-pressed", String(on)); b.addEventListener("click", fn); return b; };

  // Перерисовка сохраняет фокус: иначе клавиатура теряет место в списке.
  function draw() {
    const box = ["picked", "chips"].map($).find(b => b.contains(document.activeElement));
    const at = box ? [...box.querySelectorAll("button")].indexOf(document.activeElement) : -1;

    $("picked").replaceChildren(...state.parts.map(p => {
      const d = part(p.k), li = document.createElement("li"), b = document.createElement("b");
      b.textContent = d.n;
      const x = button("×", null, () => drop(p.k), "x");
      x.setAttribute("aria-label", t(`Прибрати: ${d.n}`, `Убрать: ${d.n}`));
      li.append(b, x);
      if (d.o.length) { const o = document.createElement("div"); o.className = "o"; o.append(...d.o.map((n, i) => button(n, p.o === i, () => add(p.k, i)))); li.append(o); }
      return li;
    }));

    const mine = find(state.slug)?.p || [];
    // Детали модели идут первыми, остальные в общем порядке
    const sorted = [...mine.map(part), ...D.parts.filter(p => !mine.includes(p.k))];
    const free = sorted.filter(p => !state.parts.some(s => s.k === p.k));
    const chips = (state.all ? free : free.slice(0, 7)).map(p => button(p.n, false, () => add(p.k)));
    if (!state.all && free.length > 7) chips.push(button(t("Усі деталі", "Все детали"), null, () => { state.all = true; draw(); }, "all"));
    $("chips").replaceChildren(...chips); $("chips").classList.toggle("open", state.all);

    document.querySelectorAll(".car .z").forEach(z => {
      const p = state.parts.find(s => s.k === z.dataset.part), n = z.dataset.opt;
      const opt = p?.k === "door" && p.o != null ? p.o - p.o % 2 : p?.o;
      z.classList.toggle("on", !!p && (n == null || opt == null || +n === opt));
    });

    const has = k => state.parts.some(p => p.k === k);
    const inStock = D.stock.filter(s => s.car === state.slug && has(s.part)), guide = D.guides.find(g => g.car === state.slug && has(g.part));
    const hint = $("hint");
    hint.replaceChildren(); hint.hidden = !inStock.length && !guide;
    if (inStock.length) {
      hint.append(t("Є в Києві: ", "Есть в Киеве: "));
      inStock.forEach((s, i) => { const a = document.createElement("a"); a.href = s.href; a.textContent = `${s.name}, ${s.price} грн`; hint.append(i ? "; " : "", a); });
    } else if (guide) hint.textContent = t(`Орієнтир: ${guide.n.toLowerCase()} від $${guide.usd} з доставкою і розмитненням.`, `Ориентир: ${guide.n.toLowerCase()} от $${guide.usd} с доставкой и растаможкой.`);
    badge(state.parts.length);

    if (at >= 0) { const all = box.querySelectorAll("button"); (all[Math.min(at, all.length - 1)] || need).focus({ preventScroll: true }); }
  }
  document.querySelectorAll(".car .z").forEach(z => z.addEventListener("click", () => {
    const o = z.dataset.opt == null ? null : +z.dataset.opt, had = state.parts.find(p => p.k === z.dataset.part);
    if (had && z.classList.contains("on") && (o == null || had.o === o || had.o - had.o % 2 === o)) drop(had.k); else add(z.dataset.part, o);
  }));
  document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => {
    const c = find(b.dataset.for);
    if (c && !car.value.trim()) choose(c); // указанную клиентом машину не заменяем
    add(b.dataset.add, b.dataset.opt == null ? null : +b.dataset.opt);
    if (!$("done").hidden) back();
    form.scrollIntoView({ block: "start" });
    phone.focus({ preventScroll: true });
  }));
  $("photo").addEventListener("change", e => {
    state.photos = e.target.files.length;
    say($("photo-note"), state.photos ? t(`Додано фото: ${state.photos}`, `Добавлено фото: ${state.photos}`) : "", true);
  });

  // Рабочее время по Киеву: Пн–Пт, 10–18
  {
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Europe/Kyiv" })), d = now.getDay(), h = now.getHours(), work = d > 0 && d < 6;
    const day = work && h < 10 ? t("сьогодні", "сегодня") : d === 5 || d === 6 ? t("у понеділок", "в понедельник") : t("завтра", "завтра");
    $("live").textContent = work && h >= 10 && h < 18 ? t("Зараз працюємо, відповімо за 30 хвилин.", "Сейчас работаем, ответим за 30 минут.") : t(`Зараз не працюємо. Відповімо ${day} після 10:00.`, `Сейчас не работаем. Ответим ${day} после 10:00.`);
  }

  // Готовая заявка
  let vin = "";
  function slip() {
    const parts = [...state.parts.map(label), need.value.trim()].filter(Boolean).join(", ");
    const own = readVin(car.value);
    const rows = [["Машина", own ? [own.brand, own.year || ""].filter(Boolean).join(", ") : car.value.trim()], ["VIN", vin], [t("Деталі", "Детали"), parts || t("уточнимо з вами", "уточним у вас")], ["Фото", state.photos || ""], ["Телефон", phone.value.trim()]].filter(r => r[1]);
    $("slip").replaceChildren(...rows.flatMap(([a, b]) => { const dt = document.createElement("dt"), dd = document.createElement("dd"); dt.textContent = a; dd.textContent = b; return [dt, dd]; }));
    $("more").hidden = !!vin;
  }
  function back() { $("done").hidden = true; $("fill").hidden = false; }
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!$("done").hidden) return;
    const ok = phone.value.replace(/\D/g, "").length >= 9;
    $("phone-err").hidden = ok; phone.setAttribute("aria-invalid", String(!ok));
    if (!ok) { $("phone-err").textContent = t("Вкажіть номер повністю, щоб ми могли відповісти.", "Укажите номер полностью, чтобы мы могли ответить."); phone.setAttribute("aria-describedby", "phone-err"); return phone.focus(); }
    vin = readVin(car.value)?.v || "";
    slip();
    $("fill").hidden = true; $("done").hidden = false;
    $("done").focus({ preventScroll: true });
    form.scrollIntoView({ block: "start" });
  });
  phone.addEventListener("input", () => { $("phone-err").hidden = true; phone.removeAttribute("aria-invalid"); });
  $("back").addEventListener("click", () => { back(); need.focus(); });
  const addVin = () => {
    const r = readVin($("vin").value);
    if (!r) return say($("vin-note"), t("У VIN 17 символів, без літер I, O та Q.", "В VIN 17 символов, без букв I, O и Q."));
    const [text, ok] = vinText(r);
    if (!ok && $("vin").dataset.warned !== r.v) { $("vin").dataset.warned = r.v; return say($("vin-note"), text + t(" Якщо все правильно, натисніть ще раз.", " Если всё верно, нажмите ещё раз.")); }
    vin = r.v; slip(); $("done").focus({ preventScroll: true });
  };
  $("vin-add").addEventListener("click", addVin);
  $("vin").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addVin(); } });
  $("way").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    [...$("way").children].forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    const call = b === $("way").lastElementChild;
    say($("way-note"), call ? t("Зателефонуємо на вказаний номер.", "Позвоним на указанный номер.") : t(`Напишемо у ${b.textContent} на вказаний номер.`, `Напишем в ${b.textContent} на указанный номер.`), true);
  });

  if (!car.value && find(state.slug)) car.value = find(state.slug).n;
  draw();

  const dock = $("dock");
  new IntersectionObserver(([en]) => dock.classList.toggle("off", en.isIntersecting), { rootMargin: "-64px 0px -10px" }).observe(form.querySelector(".go"));
  // Кнопка снизу ведёт к первому незаполненному полю
  $("dock-go").addEventListener("click", e => {
    e.preventDefault();
    if (!$("done").hidden) return form.scrollIntoView({ block: "start" });
    const next = !car.value ? car : !state.parts.length && !need.value ? need : phone;
    form.scrollIntoView({ block: "start" }); next.focus({ preventScroll: true });
  });
}
}
