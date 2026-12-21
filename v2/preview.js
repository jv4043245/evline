"use strict";
const locales = ["uk", "ru", "en"];
const index = Math.max(0, locales.indexOf(new URLSearchParams(location.search).get("lang")));
const tr = (uk, ru, en) => [uk, ru, en][index];
const site = "https://evline.com.ua";
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const icon = name => `<svg aria-hidden="true" class="i"><use href="icons.svg#${name}"></use></svg>`;
const ext = (path, label) => `<a href="${site + path}" target="_blank" rel="noopener noreferrer">${label} ${icon("ArrowUpRight")}</a>`;
const logo = '<a class="logo" href="#top" aria-label="EVLine"><img src="/assets/logo.svg" width="128" height="52" alt="EVLine"></a>';
const telegram = '<a class="tg" href="https://t.me/evline_support" target="_blank" rel="noopener noreferrer">'+icon("Send")+' Telegram</a>';
const phone = '<a class="phone" href="tel:+380935251024" aria-label="+38 (093) 525-10-24">'+icon("Phone")+'<span>+38 (093) 525-10-24</span></a>';
const close = tr("Закрити", "Закрыть", "Close");
const quote = tr("Отримати ціну та строк", "Узнать цену и срок", "Get price and ETA");
const order = `<button class="primary" data-ask>${quote} ${icon("ArrowRight")}</button>`;
const program = tr("Програмування","Программирование","Programming");
const contacts = tr("Контакти","Контакты","Contacts");
const stock = tr("В наявності","В наличии","In stock");
const priceTitle = tr("Приклади цін","Примеры цен","Price examples");
const hours = tr("Пн–Пт, 10:00–18:00","Пн–Пт, 10:00–18:00","Mon–Fri, 10:00–18:00");
const names = [
  tr("Передня фара","Передняя фара","Headlight"),
  tr("Передній бампер","Передний бампер","Front bumper"),
  tr("Амортизатор","Амортизатор","Shock absorber"),
  tr("Лобове скло","Лобовое стекло","Windscreen"),
  tr("Колісний диск","Колёсный диск","Wheel rim")
];
const prices = [["Zeekr 001",350],["BYD Song Plus",220],["BYD Tang",120],["Li Auto L7",280]];
const brands = [["byd","BYD"],["zeekr","Zeekr"],["xiaomi","Xiaomi"],["lynk-co","Lynk & Co"],["li-auto","Li Auto"],["nio","NIO"],["xpeng","XPeng"],["avatr-wordmark","AVATR"]];
const steps = [
  [tr("Звіряємо сумісність","Проверяем совместимость","We check the fit"),
   tr("Надішліть модель і назву деталі. За VIN або фото маркування перевіримо кріплення, роз’єми та комплектацію.","Пришлите модель и название детали. По VIN или фото маркировки проверим крепления, разъёмы и комплектацию.","Tell us your model and the part you need. We check mounting points, connectors and trim using your VIN or a photo of the label."),16],
  [tr("Фіксуємо ціну","Фиксируем цену","We agree the price"),
   tr("Порівняємо варіанти й погодимо строк. До оплати зафіксуємо деталь і підсумкову суму в договорі та рахунку.","Сравним варианты и согласуем срок. До оплаты зафиксируем деталь и итоговую сумму в договоре и счёте.","We compare options and agree on timing. Your contract and invoice list the part and total cost before you pay."),1],
  [tr("Показуємо перед відправкою","Показываем до отправки","You see it before it ships"),
   tr("Надішлемо фото запчастини та пакування з Китаю. Після відправлення дамо трек-номер.","Пришлём фото запчасти и упаковки из Китая. После отправки дадим номер для отслеживания.","We send photos of the part and packaging from China, then share a tracking number once it ships."),15]
];
const questions = [
  [tr("Можна замовити без VIN?","Можно заказать без VIN?","Can I order without a VIN?"),tr("Так. Для початку достатньо моделі, року випуску й назви деталі або її фото. Якщо варіанти відрізняються, попросимо VIN до замовлення.","Да. Для начала достаточно модели, года выпуска и названия детали или её фото. Если есть разные варианты, попросим VIN до заказа.","Yes. Start with the model, year and part name or photo. If there are different versions, we’ll ask for the VIN before ordering.")],
  [tr("Скільки часу займає доставка?","Сколько времени занимает доставка?","How long does shipping take?"),tr("Авіа від 20 днів, морем близько 60 днів з моменту відправлення. На підбір та перевірку в Китаї зазвичай потрібно ще 1–4 дні.","Авиа от 20 дней, морем около 60 дней с момента отправки. На подбор и проверку в Китае обычно нужно ещё 1–4 дня.","Air freight takes at least 20 days and sea freight about 60 days from dispatch. Allow another 1–4 days for sourcing and inspection in China.")],
  [tr("Як відбувається оплата?","Как проходит оплата?","How do I pay?"),tr("Суму передоплати узгоджуємо до викупу. Оплата на рахунок ФОП. Ви отримуєте рахунок, договір зі специфікацією та квитанцію.","Предоплату согласуем до выкупа. Оплата на счёт ФОП. Вы получаете счёт, договор со спецификацией и квитанцию.","We agree on the advance payment before purchase. You pay a business bank account and receive an invoice, a contract with the part specification and a receipt.")],
  [tr("Що як запчастина не підійде?","Что если запчасть не подойдёт?","What if the part doesn’t fit?"),tr("Якщо ми помилилися під час підбору за VIN, вирішимо питання за наш рахунок. Умови гарантії на заводський брак повідомимо до оплати.","Если мы ошиблись при подборе по VIN, решим вопрос за наш счёт. Условия гарантии на заводской брак сообщим до оплаты.","If our VIN match was wrong, we’ll resolve it at our expense. We explain the warranty for manufacturing defects before you pay.")]
];
const title = tr("Запчастини для","Запчасти для","Car parts");
const title2 = tr('авто <em>з Китаю</em>', 'авто <em>из Китая</em>', '<em>from China</em>');
const demo = tr("Тестова форма. Дані не надсилаються.","Тестовая форма. Данные не отправляются.","Preview only. No data is sent.");
const upload = tr("Додати фото","Добавить фото","Attach photo");
const channels = [tr("Дзвінок","Звонок","Call"),"Telegram","Email"];
document.documentElement.lang = locales[index];
document.title = "EVLine | " + tr("Запчастини для авто з Китаю","Запчасти для авто из Китая","Car parts from China");
document.body.innerHTML = `
<header id="top"><div class="wrap bar">
  ${logo}
  <nav id="nav">
    <details><summary>${tr("Запчастини","Запчасти","Parts")} ${icon("ChevronDown")}</summary>
      <div class="drop">
        <button data-ask>${tr("Підібрати запчастину","Подобрать запчасть","Find a part")}</button>
        <a href="#prices">${priceTitle}</a>
        ${ext(tr("/zapchastyny-pislya-dtp/","/ru/zapchasti-posle-dtp/","/en/parts/collision-repair/"),tr("Ремонт після ДТП","Ремонт после ДТП","Collision repair"))}
        ${ext(index===2?"/en/in-stock/":"/v-nayavnosti/", stock)}
      </div>
    </details>
    <details><summary>${program} ${icon("ChevronDown")}</summary>
      <div class="drop">${ext(tr("/byd","/ru/byd","/en/byd/"),"BYD")}${ext(tr("/lynk-co-09/","/ru/lynk-co-09/","/en/lynk-co-09/"),"Lynk & Co 09")}</div>
    </details>
    ${ext(tr("/spivpratsya-sto/","/ru/sotrudnichestvo-sto/","/en/workshops/"),tr("Для СТО","Для СТО","Workshops"))}
    <a href="#contacts">${contacts}</a>
  </nav>
  <div class="tools">
    ${phone}
    <details class="lang"><summary aria-label="${tr("Мова","Язык","Language")}">${icon("Globe")} ${tr("UA","RU","EN")} ${icon("ChevronDown")}</summary>
      <div class="drop">${["Українська","Русский","English"].map((name,i)=>`<a href="?lang=${locales[i]}" lang="${locales[i]}">${name}${index===i?icon("Check"):""}</a>`).join("")}</div>
    </details>
    <button class="menu" aria-label="${tr("Меню","Меню","Menu")}" aria-expanded="false" aria-controls="nav">${icon("Menu")}</button>
  </div>
</div></header>
<main>
  <section class="hero">
    <div class="wrap headline">
      <div class="route">${tr("Китай","Китай","China")} ${icon("MoveRight")} ${tr("Україна","Украина","Ukraine")}</div>
      <h1>${title}<br>${title2}</h1>
      <p>${tr("Підберемо за VIN або фото. Порахуємо ціну з доставкою та розмитненням.","Подберём по VIN или фото. Рассчитаем цену с доставкой и растаможкой.","We match parts by VIN or photo and quote the full cost, including shipping and customs.")}</p>
      <div class="actions">${order} ${telegram}</div>
      <div class="time">${icon("Clock3")}${tr("Відповідаємо до 30 хв у робочий час","Отвечаем до 30 минут в рабочее время","We reply within 30 minutes during business hours")}</div>
    </div>
    <div class="car">
      <img src="zeekr.webp" width="2022" height="778" fetchpriority="high" alt="Zeekr 001">
      ${[0,1,4].map(i=>`<button class="point p${i}" data-ask data-part="${i}" data-car="Zeekr 001" aria-label="${names[i]} Zeekr 001">${icon("Plus")}<span>${names[i]}</span></button>`).join("")}
    </div>
  </section>
  <div class="brands"><div class="wrap brandlist">
    ${brands.map(([src,b])=>`<button data-ask data-car="${b}" title="${b}" class="b-${src}"><img src="/assets/brand-logos/${src}.svg" alt="${b}"></button>`).join("")}
  </div></div>
  <section class="prices wrap section" id="prices">
    <div class="section-title"><h2>${priceTitle}</h2><a href="#delivery">${icon("Truck")}${tr("З доставкою та розмитненням","С доставкой и растаможкой","Shipping and customs included")}</a></div>
    <div class="parts">
      ${prices.map(([car,value],i)=>`<button data-ask data-car="${car}" data-part="${i}" class="part">
        <span class="part-image"></span><span class="model">${car}</span><strong>${names[i]}</strong>
        <span class="value">${tr("від","от","from")} $${value} ${icon("ArrowUpRight")}</span>
      </button>`).join("")}
    </div>
    <p class="fine">${tr("Ціни орієнтовні. Точну суму підтвердимо після перевірки комплектації.","Цены ориентировочные. Точную сумму подтвердим после проверки комплектации.","Indicative prices. We confirm your quote after checking the vehicle specification.")}</p>
  </section>
  <section id="delivery" class="process"><div class="wrap section">
    <div class="section-title"><h2>${tr("Від підбору до доставки","От подбора до доставки","From sourcing to delivery")}</h2></div>
    <div class="story">
      <div class="steps">${steps.map(([label,text],i)=>`<button aria-pressed="${!i}" data-step="${i}"><span>0${i+1}</span><strong>${label}</strong>${icon('ChevronRight')}<span class="explain">${text}</span></button>`).join('')}</div>
      <figure><img id="evidence" src="/assets/gallery-16.jpg" loading="lazy" alt="${steps[0][0]}"><figcaption>${icon("Camera")} ${tr("Фото замовлень EVLine","Фото заказов EVLine","EVLine order photos")}</figcaption></figure>
    </div>
  </div></section>
  <section class="wrap section faq"><h2>${tr("Часті запитання","Частые вопросы","Common questions")}</h2>
    <div>${questions.map(([q,a])=>`<details><summary>${q}${icon("Plus")}</summary><p>${a}</p></details>`).join("")}</div>
  </section>
  <section class="last"><div class="wrap"><h2>${tr("Яку деталь шукаєте?","Какую деталь ищете?","Which part do you need?")}</h2><div class="actions">${order}${telegram}</div></div></section>
</main>
<footer id="contacts"><div class="wrap">
  ${logo}<div>${phone}<a href="mailto:evlineukraine@gmail.com">evlineukraine@gmail.com</a></div>
  <div><strong>${tr("Київ, Оболонська набережна, 1","Киев, Оболонская набережная, 1","1 Obolonska Embankment, Kyiv")}</strong><span>${hours}</span></div>
  <div>${ext(index===2?"/en/in-stock/":"/v-nayavnosti/",stock)}${ext(tr("/privacy/","/ru/privacy/","/en/privacy/"),tr("Конфіденційність","Конфиденциальность","Privacy"))}</div>
</div></footer>
<dialog aria-labelledby="heading">
  <div class="dialog-head"><h2 id="heading">${tr("Підбір запчастин","Подбор запчастей","Find a part")}</h2><button aria-label="${close}" class="close">${icon("X")}</button></div>
  <form method="dialog">
    <label>${tr("Марка та модель","Марка и модель","Make and model")}<input id="car" placeholder="Zeekr 001, 2024" required maxlength="100" pattern=".*\\S.*"></label>
    <label>${tr("Що шукаєте?","Что ищете?","Which part do you need?")}<input id="part" placeholder="${names[0]}" maxlength="240"></label>
    <div class="extras">
      <button type="button" id="show-vin" aria-expanded="false" aria-controls="vin">${icon("Plus")} VIN</button>
      <button type="button" class="upload">${icon("Paperclip")} ${upload}</button>
      <input hidden type="file" id="photo" accept="image/*">
    </div>
    <input hidden id="vin" maxlength="17" minlength="17" pattern="[a-hj-npr-zA-HJ-NPR-Z0-9]{17}" aria-label="VIN" placeholder="VIN · 17 ${tr("символів","символов","characters")}">
    <div class="selected" hidden><span></span><button type="button" aria-label="${tr("Видалити фото","Удалить фото","Remove photo")}">${icon("Trash2")}</button></div>
    <fieldset><legend>${tr("Як з вами зв’язатися?","Как с вами связаться?","How should we reply?")}</legend>
      <div>${channels.map((x,i)=>`<label><input type="radio" value="${i}" name="via" ${i===0?"checked":""}><span>${x}</span></label>`).join("")}</div>
    </fieldset>
    <input id="reply" required maxlength="110" aria-label="${channels[0]}" type="tel">
    <button type="submit" class="primary">${quote}${icon("ArrowRight")}</button>
    <small>${demo}</small>
  </form>
  <div class="complete" hidden>
    ${icon("CircleCheck")}<h3>${tr("Тест завершено","Тест завершён","Preview complete")}</h3>
    <p></p><p>${tr("Це демоверсія. Заявка не надіслана менеджеру.","Это демоверсия. Заявка не отправлена менеджеру.","This is a preview. No request was sent to the team.")}</p>
    <button class="primary">${tr("Готово","Готово","Done")}</button>
  </div>
</dialog>`;

const menu=$(".menu");
function toggleNav(open) {
  if(menu.getAttribute("aria-expanded")===String(open))return;
  $("#nav").classList.toggle("expanded",open);
  menu.setAttribute("aria-expanded",open);
  menu.innerHTML=icon(open?"X":"Menu");
}
function closeMenus(except) {
  all("header details").forEach(d=>{if(d!==except)d.open=false});
}
menu.onclick=()=>toggleNav(menu.getAttribute("aria-expanded")!=="true");
document.addEventListener("click",e=>{
  closeMenus(e.target.closest("header details"));
  if(e.composedPath().includes(menu))return;
  if(!e.target.closest("#nav") || e.target.closest("a, [data-ask]")) toggleNav(false);
  if(e.target.closest("header a")) closeMenus();
});
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){closeMenus(); toggleNav(false)}
});
all("[data-step]").forEach(btn=>btn.onclick=()=>{
  all("[data-step]").forEach(el=>el.setAttribute("aria-pressed",btn===el));
  const [label,,img]=steps[btn.dataset.step];
  $("#evidence").src="/assets/gallery-"+img+".jpg";
  $("#evidence").alt=label;
});

const dialog=$("dialog"), form=$("form"), photo=$("#photo"), part=$("#part"), reply=$("#reply");
const details=["","",""];
let channel=0;
function setChannel(n) {
  details[channel]=reply.value;
  channel=n;
  reply.type=["tel","text","email"][n];
  reply.placeholder=["+380 00 000 00 00","@username","name@example.com"][n];
  reply.setAttribute("aria-label",channels[n]);
  reply.autocomplete=["tel","off","email"][n];
  reply.value=details[n];
  reply.setCustomValidity("");
}
setChannel(0);
all("[name=via]").forEach(el=>el.onchange=()=>setChannel(Number(el.value)));
all("[data-ask]").forEach(btn=>btn.onclick=()=>{
  if(btn.dataset.car){
    $("#car").value=btn.dataset.car;
    part.value=names[btn.dataset.part]||"";
    part.setCustomValidity("");
  }
  dialog.showModal();
  dialog.scrollTop=0;
});
$(".close").onclick=()=>dialog.close();
dialog.onclick=e=>{
  if(e.target!==dialog)return;
  const box=dialog.getBoundingClientRect();
  if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();
};
$("#show-vin").onclick=e=>{
  const vin=$("#vin");
  vin.hidden=!vin.hidden;
  e.currentTarget.setAttribute("aria-expanded",!vin.hidden);
  if(!vin.hidden)vin.focus();
  else vin.value="";
};
$(".upload").onclick=()=>photo.click();
function reflectPhoto(){
  part.setCustomValidity("");
  $(".selected").hidden=!photo.files.length;
  $(".selected span").textContent=photo.files[0]?.name || "";
}
photo.onchange=reflectPhoto;
$(".selected button").onclick=()=>{photo.value="";reflectPhoto()};
part.oninput=()=>part.setCustomValidity("");
reply.oninput=()=>reply.setCustomValidity("");
form.onsubmit=e=>{
  e.preventDefault();
  if(!part.value.trim()&&!photo.files.length){
    part.setCustomValidity(tr("Вкажіть деталь або додайте фото","Укажите деталь или добавьте фото","Enter a part or attach a photo"));
  }
  const v=reply.value.trim();
  if((channel===0&&!/^\+?\d{7,15}$/.test(v.replace(/[\s()-]/g,"")))||
     (channel===1&&!/^@?[a-zA-Z0-9_]{5,32}$/.test(v))){
    reply.setCustomValidity(channel?tr("Вкажіть @username","Укажите @username","Enter @username"):tr("Перевірте номер телефону","Проверьте номер телефона","Check the phone number"));
  }
  if(!form.reportValidity())return;
  $(".complete p").textContent=[$("#car").value,part.value||photo.files[0]?.name,channels[channel]].join(" · ");
  form.hidden=true;
  $(".complete").hidden=false;
  $(".complete button").focus();
};
$(".complete button").onclick=()=>dialog.close();
dialog.onclose=()=>{
  if(!form.hidden)return;
  form.reset();$("#vin").hidden=true;$("#show-vin").setAttribute("aria-expanded","false");
  details.fill("");reply.value="";setChannel(0);reflectPhoto();
  $(".complete").hidden=true;form.hidden=false;
};
