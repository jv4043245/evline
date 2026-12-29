// Public service copy for the programming hub and its model pages.
// Each row contains [id, label, detail, displayed price, task id].
export function techCatalog(lang) {
  const index = ["uk", "ru", "en"].indexOf(lang);
  if (index < 0) throw new RangeError("Unknown catalog language: " + lang);
  const t = (...values) => values[index];
  const from = t("від", "от", "from");
  const pack = t("19 000 грн", "19 000 грн", "19,000 UAH");
  const tasks = {
    media: t("Мова, карти, застосунки", "Язык, карты, приложения", "Language, maps, apps"),
    update: t("Оновити ПЗ", "Обновить ПО", "Update software"),
    warning: t("Помилка на панелі", "Ошибка на панели", "Dashboard warning"),
    module: t("Після заміни блока", "После замены блока", "After module replacement")
  };
  const groups = [
    {
      key: "byd",
      name: "BYD",
      sub: t(
        "Безкоштовно перевіримо оновлення за VIN",
        "Бесплатно проверим обновления по VIN",
        "Free VIN check for available updates"
      ) + ". Denza, Yangwang, Fang Cheng Bao " + t("за запитом","по запросу","on request"),
      rate: t("Діагностика $50", "Диагностика $50", "Diagnostics $50"),
      opts: ["BYD", "Denza", "Yangwang", "Fang Cheng Bao"],
      title: t("Програмування BYD у Києві", "Программирование BYD в Киеве", "BYD programming in Kyiv"),
      description: t(
        "Оновлення не надходить? За VIN безкоштовно перевіримо, що доступно для вашого авто. Щоб з’ясувати, які версії вже встановлено та які є помилки, потрібна діагностика.",
        "Не приходит обновление? По VIN бесплатно проверим, что доступно для вашего авто. Чтобы узнать установленные версии и ошибки блоков, нужна диагностика.",
        "Missing a software update? We can check what’s available for your VIN free of charge. Checking installed versions and fault codes requires a diagnostic scan."
      ),
      proof: t(
        "Під час діагностики перевіряємо блоки через VDS. До оновлення узгоджуємо перелік робіт і ціну, після нього перевіряємо роботу систем.",
        "На диагностике проверяем блоки через VDS. До обновления согласуем работы и цену, после обновления проверяем работу систем.",
        "We use VDS to check the modules, agree on the work and price before updating, then test the affected systems."
      ),
      services: [
        ["vin", t("Перевірити оновлення", "Проверить обновления", "Check for updates"),
          t("Вкажіть VIN або додайте його фото. Встановлення оплачується окремо.",
            "Укажите VIN или приложите его фото. Установка оплачивается отдельно.",
            "Enter your VIN or attach a photo of it. Installation is charged separately."),
          t("Безкоштовно", "Бесплатно", "Free"), "update"],
        ["diag", t("Діагностика блоків", "Диагностика блоков", "Module diagnostics"),
          t("Зчитаємо помилки та перевіримо версії ПЗ.",
            "Проверим версии ПО и прочитаем коды ошибок.",
            "We’ll read fault codes and check installed software versions."),
          "$50", "warning"],
        ["install", t("Оновлення всіх блоків", "Обновление всех блоков", "Full module update"),
          t("Підберемо та встановимо доступні оновлення для вашої комплектації.",
            "Подберём и установим доступные обновления для вашей комплектации.",
            "We’ll select and install the updates available for your vehicle’s configuration."),
          from + " $250", "update"],
        ["code", t("Програмування", "Программирование", "Programming"),
          t("Перевіримо, які мови, регіони й функції підтримує ваша версія ПЗ.",
            "Проверим, какие языки, регионы и функции поддерживает ваша версия ПО.",
            "We’ll check which languages, regions and features your software supports."),
          from + " $150", "media"],
        ["cal", t("Калібрування й адаптація", "Калибровка и адаптация", "Calibration and adaptation"),
          t("Вкажіть, що замінили. Перевіримо, яке налаштування потрібне.",
            "Укажите, что заменили. Проверим, какая настройка нужна.",
            "Tell us what was replaced so we can check which adjustments are needed."),
          from + " $100", "module"]
      ]
    },
    {
      key: "lynk",
      name: "Lynk & Co 09",
      sub: t("Мова меню, навігація та застосунки", "Язык меню, навигация и приложения", "Menu language, navigation and apps"),
      rate: pack,
      opts: ["Lynk & Co 09"],
      title: t("Мультимедіа Lynk & Co 09 у Києві", "Мультимедиа Lynk & Co 09 в Киеве", "Lynk & Co 09 infotainment in Kyiv"),
      description: t(
        "Перекладемо меню з китайської та налаштуємо навігацію. Додайте фото версії ПЗ з налаштувань мультимедіа. До запису перевіримо, які функції доступні.",
        "Переведём меню с китайского и настроим навигацию. Приложите фото версии ПО из настроек мультимедиа. До записи проверим, какие функции доступны.",
        "We translate the Chinese menus and set up navigation. Send a photo of the software version in your infotainment settings so we can check supported features before booking."
      ),
      proof: t(
        "На сумісних версіях карта відображається на панелі приладів, а підказки поворотів — на штатній проєкції HUD.",
        "На совместимых версиях карта видна на приборной панели, а подсказки поворотов — на штатной проекции HUD.",
        "On compatible systems, the map appears on the instrument cluster and turn directions on the factory head-up display."
      ),
      services: [
        ["lynk", t("Повний пакет мультимедіа", "Полный пакет мультимедиа", "Full infotainment package"),
          t("Переклад меню, Waze, Google Maps, київський час і місцева погода.",
            "Перевод меню, Waze, Google Maps, киевское время и местная погода.",
            "Menu translation, Waze, Google Maps, Kyiv time and local weather."),
          pack, "media"]
      ]
    },
    {
      key: "zeekr",
      name: "Zeekr",
      sub: t("9X і 8X · Застосунки та зв’язок", "9X и 8X · Приложения и связь", "9X and 8X · Apps and connectivity"),
      rate: t("Ціна після перевірки", "Цена после проверки", "Price after compatibility check"),
      opts: ["Zeekr 9X", "Zeekr 8X"],
      title: t("Налаштування Zeekr 9X та 8X у Києві", "Настройка Zeekr 9X и 8X в Киеве", "Zeekr 9X and 8X setup in Kyiv"),
      description: t(
        "Виберіть модель і потрібні послуги. Можливості залежать від версії ПЗ та доступу до онлайн-сервісів. Узгодимо ціну до початку робіт.",
        "Выберите модель и нужные услуги. Возможности зависят от версии ПО и доступа к онлайн-сервисам. Согласуем цену до начала работ.",
        "Choose your model and services. Availability depends on the software version and access to online services. We’ll agree on the price before work starts."
      ),
      proof: t(
        "У відео EVLine показуємо карти й застосунки після налаштування. Для онлайн-функцій потрібен інтернет. Тариф SIM-картки узгоджуємо окремо.",
        "На видео EVLine — карты и приложения после настройки. Для онлайн-функций нужен интернет. Тариф SIM-карты согласуем отдельно.",
        "Our video shows maps and apps after setup. Online features require internet access. We agree on a SIM data plan separately."
      ),
      services: [
        ["apps", t("Магазин і застосунки", "Магазин и приложения", "App store and apps"),
          t("Вкажіть потрібні застосунки, наприклад Waze або Google Maps.",
            "Укажите нужные приложения, например Waze или Google Maps.",
            "List the apps you need, such as Waze or Google Maps."),
          "", "media"],
        ["sim", t("SIM та інтернет", "SIM и интернет", "SIM and internet"),
          t("Перевіримо варіанти підключення для вашого авто.",
            "Проверим варианты подключения для вашего автомобиля.",
            "We’ll check connectivity options for your vehicle."),
          "", "media"],
        ["online", t("Онлайн-сервіси", "Онлайн-сервисы", "Online services"),
          t("Напишіть, що хочете підключити. Паролі та коди доступу не потрібні.",
            "Напишите, что хотите подключить. Пароли и коды доступа не нужны.",
            "Tell us what you want to connect. Don’t send passwords or access codes."),
          "", "media"]
      ]
    }
  ];
  return {tasks, groups};
}
