// Данные концепта EVLine 3.0. Порядок деталей у моделей взят из обезличенного среза обращений CRM на 10.12.2026.
// Детали: [ключ, uk, ru, варианты uk, варианты ru]
export const PARTS = [
  ["bumper", "Бампер", "Бампер", ["передній", "задній"], ["передний", "задний"]],
  ["headlight", "Фара", "Фара", ["ліва", "права", "обидві"], ["левая", "правая", "обе"]],
  ["door", "Двері", "Дверь", ["перед. ліві", "перед. праві", "задні ліві", "задні праві"], ["перед. левая", "перед. правая", "задняя левая", "задняя правая"]],
  ["fender", "Крило", "Крыло", ["ліве", "праве"], ["левое", "правое"]],
  ["taillight", "Задній ліхтар", "Задний фонарь", ["лівий", "правий", "центральний"], ["левый", "правый", "центральный"]],
  ["suspension", "Підвіска", "Подвеска", ["передня", "задня"], ["передняя", "задняя"]],
  ["glass", "Скло", "Стекло", ["лобове", "бокове", "заднє"], ["лобовое", "боковое", "заднее"]],
  ["mirror", "Дзеркало", "Зеркало", ["ліве", "праве"], ["левое", "правое"]],
  ["trunk", "Кришка багажника", "Крышка багажника", [], []],
  ["hood", "Капот", "Капот", [], []],
  ["sensor", "Датчик, камера", "Датчик, камера", [], []],
  ["unit", "Блок, електроніка", "Блок, электроника", [], []],
  ["steering", "Рульове", "Рулевое", [], []],
  ["brakes", "Гальма", "Тормоза", ["передні", "задні"], ["передние", "задние"]],
  ["wheel", "Диск", "Диск", [], []],
  ["cooling", "Радіатор, клімат", "Радиатор, климат", [], []],
  ["towbar", "Фаркоп", "Фаркоп", [], []],
];

const photo = name => `/assets/images/seo-photos/${name}.jpg`;

// [slug, марка, модель, фото именно этой модели или "", детали по обращениям, разговорные названия]
export const MODELS = [
  ["byd-song-plus", "BYD", "Song Plus", photo("byd"), "headlight bumper fender door trunk hood mirror unit", "сонг плюс бид бід"],
  ["byd-song-l", "BYD", "Song L", "/assets/images/stock/byd-song-l-model.png", "bumper headlight taillight door fender suspension", "сонг л бид"],
  ["byd-yuan-up", "BYD", "Yuan Up", "", "bumper trunk headlight taillight door suspension towbar", "юань ап бид"],
  ["byd-atto-3", "BYD", "Atto 3 / Yuan Plus", "", "bumper door suspension fender headlight unit", "атто 3 юань плюс бид"],
  ["byd-sea-lion-06", "BYD", "Sea Lion 06", "", "door bumper trunk sensor wheel", "силайон сеалион 06 sealion"],
  ["byd-sea-lion-07", "BYD", "Sea Lion 07", "/assets/images/stock/byd-sealion-07-model.png", "bumper headlight sensor unit", "силайон сеалион 07 sealion"],
  ["byd-tang", "BYD", "Tang", "", "suspension door steering", "танг бид"],
  ["byd-seagull", "BYD", "Seagull", "", "bumper glass suspension", "сигал сеагул бид"],
  ["byd-leopard-7", "BYD", "Leopard 7", "", "bumper headlight fender taillight cooling", "леопард 7 fangchengbao"],
  ["byd-leopard-3", "BYD", "Leopard 3", "", "suspension trunk glass steering", "леопард 3 fangchengbao"],
  ["byd-song-pro", "BYD", "Song Pro", "", "glass door trunk steering", "сонг про бид"],
  ["byd-dolphin", "BYD", "Dolphin", "", "steering hood", "долфин дельфин бид"],
  ["byd-han", "BYD", "Han", "", "bumper fender trunk suspension", "хан бид"],
  ["zeekr-001", "Zeekr", "001", photo("zeekr"), "bumper door sensor fender mirror headlight steering", "зикр зікр 001"],
  ["zeekr-7x", "Zeekr", "7X", "", "unit taillight towbar headlight hood suspension", "зикр зікр 7х"],
  ["zeekr-x", "Zeekr", "X", "", "trunk taillight bumper", "зикр зікр х"],
  ["zeekr-007", "Zeekr", "007", "", "headlight bumper suspension brakes", "зикр зікр 007"],
  ["zeekr-8x", "Zeekr", "8X", "", "wheel sensor", "зикр зікр 8х"],
  ["zeekr-9x", "Zeekr", "9X", "", "wheel taillight", "зикр зікр 9х"],
  ["xiaomi-su7", "Xiaomi", "SU7", photo("xiaomi"), "", "сяоми сяомі су7"],
  ["xiaomi-yu7", "Xiaomi", "YU7", "", "bumper fender taillight glass", "сяоми сяомі ю7"],
  ["avatr-11", "AVATR", "11", photo("avatr"), "bumper wheel sensor trunk glass suspension", "аватр 11"],
  ["avatr-07", "AVATR", "07", "", "glass door brakes", "аватр 07"],
  ["li-auto-l7", "Li Auto", "L7", "", "bumper glass brakes", "ли авто лисян л7 lixiang"],
  ["li-auto-l9", "Li Auto", "L9", photo("li-auto"), "", "ли авто лисян л9 lixiang"],
  ["denza-n7", "Denza", "N7", "/assets/images/stock/denza-n7-model.png", "suspension", "денза н7"],
  ["lynk-co-09", "Lynk & Co", "09", "", "taillight trunk door glass", "линк линк ко 09"],
  ["volkswagen-id-4", "Volkswagen", "ID.4", "", "bumper door headlight sensor", "фольксваген ид4 id4"],
  ["audi-q5-e-tron", "Audi", "Q5 e-tron", photo("audi-q5-etron"), "bumper fender headlight unit", "ауди ауді ку5 етрон"],
];

// Остальные марки: [марка, модель на фото, фото, разговорные названия]
export const BRANDS = [
  ["NIO", "ET5", "nio", "нио ніо"], ["XPENG", "P7", "xpeng", "экспенг хпенг"], ["AITO", "M7", "aito", "айто"],
  ["Leapmotor", "C11", "leapmotor", "липмотор"], ["Deepal", "S07", "deepal", "дипал"], ["Voyah", "Free", "voyah", "воя"],
  ["Geely", "Galaxy E8", "geely", "джили джілі"], ["Changan", "UNI-K", "changan", "чанган"], ["GAC Aion", "Aion Y", "gac-aion", "гак айон"],
  ["Hongqi", "E-HS9", "hongqi", "хончи хунци"], ["Omoda, Jaecoo, Chery", "Omoda C5", "omoda-jaecoo-chery", "омода джейку чери"],
  ["Tank, Wey, Ora", "Tank 300", "tank-wey-ora", "танк вей ора"], ["Polestar", "Polestar 2", "polestar", "полестар"],
  ["Smart", "#1", "smart", "смарт"], ["Volvo", "EX30", "volvo-ex30", "вольво"], ["MG", "MG4", "mg", "мг"],
];

// Ориентиры «под ключ» с действующей главной, USD
export const GUIDES = [
  ["zeekr-001", "headlight", 350, "Передня фара", "Передняя фара"],
  ["byd-song-plus", "bumper", 220, "Передній бампер", "Передний бампер"],
  ["li-auto-l7", "glass", 280, "Лобове скло", "Лобовое стекло"],
  ["byd-tang", "suspension", 120, "Амортизатор", "Амортизатор"],
];

export const STOCK_NAMES = {
  "UFEC-2905100": ["denza-n7", "suspension", "Передний амортизатор"],
  "TA70-2904200BF": ["denza-n7", "suspension", "Правый нижний рычаг передней подвески"],
  "6608238787": ["zeekr-9x", "taillight", "Центральный задний фонарь"],
};

// Фото реальных заказов: подпись описывает только то, что видно на снимке
export const PHOTOS = [
  ["gallery-5", "Пневмостійка в коробці", "Пневмостойка в коробке"],
  ["gallery-16", "Дзеркало з проводкою", "Зеркало с проводкой"],
  ["gallery-14", "Важіль підвіски", "Рычаг подвески"],
  ["gallery-6", "Замовлення на палеті", "Заказ на паллете"],
  ["gallery-4", "Камера, перевірка роз'єму", "Камера, проверка разъёма"],
  ["parts-gallery-01", "Приводний вал", "Приводной вал"],
  ["gallery-11", "Маркування на важелі", "Маркировка на рычаге"],
  ["parts-gallery-11", "Підсилювач бампера", "Усилитель бампера"],
  ["gallery-3", "Дзеркало в зборі", "Зеркало в сборе"],
  ["gallery-1", "Пневмостійка", "Пневмостойка"],
  ["gallery-7", "Корпус дзеркала", "Корпус зеркала"],
  ["gallery-12", "Лючок", "Лючок"],
];
