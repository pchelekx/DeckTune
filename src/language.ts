export type Choice="auto"|"ru"|"en";
export function readChoice():Choice{
  try {
    const v=localStorage.getItem("decktune.language");
    if(v==="ru"||v==="en") return v;
  }catch{}
  return "auto";
}
export function normalize(value:string){
  return /^(ru([_-].*)?|russian|русский)$/i.test(value.trim())?"ru":"en";
}
export function fallback(){
  return normalize(globalThis.document?.documentElement?.lang || globalThis.navigator?.language || "en");
}
export async function steamLanguage(){
  try{
    const lang=await SteamClient.Settings.GetCurrentLanguage();
    if(lang) return normalize(lang);
  }catch{}
  return fallback();
}

const english:Record<string,string>={
"Обновления":"Updates","Проверить обновления":"Check for updates","Проверяем…":"Checking…",
"Доступна версия":"Update available","Новых версий нет":"No updates available",
"Не удалось проверить обновления":"Could not check for updates","Скачать ZIP":"Download ZIP",
"Открыть релизы":"View releases","Установите ZIP через Developer в Decky без распаковки.":"Install the unopened ZIP under Developer in Decky.",
"Проверка вручную через GitHub. Видно ваш IP, App ID не передаётся.":"Manual check via GitHub. GitHub sees your IP. No game ID is sent.",
"Слишком большой ответ":"Response too large","Вручную":"Manual","При открытии":"On panel open","При запуске игры":"On game launch",
"Выбранные сайты получают ваш IP и App ID. По умолчанию поиск запускается кнопкой.":"Selected sites receive your IP and App ID. Searches are manual by default.",
"Поиск":"Search","Разрешить Jina":"Allow Jina","Запретить Jina":"Disable Jina","Найти настройки":"Find profiles",
"Включите источник в настройках.":"Enable a source in Settings.","При поиске ваш IP и App ID увидят":"Search shares your IP and App ID with",
"Настройки":"Settings","Язык":"Language","Как в Steam":"Match Steam","Уведомления":"Notifications",
"По умолчанию":"Default sort","Назад":"Back","Не удалось сохранить выбор":"Could not save your preference",
"Ошибка DeckTune":"DeckTune error","Есть настройки для этой игры":"Profiles available for this game",
"Не удалось проверить все источники":"Could not check all sources",
"Настроек пока нет. Добавьте отчёт в DeckTune":"No profiles yet. Add a report in DeckTune",
"Сеть":"Network","Подключение":"Connection","Авто":"Auto","Через Jina":"Via Jina","Напрямую":"Direct",
"При ошибке сайт запрашивается через Jina.":"If a request fails, DeckTune retries via Jina.",
"Все отчёты через Jina.":"All reports via Jina.","Только прямые запросы.":"Direct requests only.",
"Jina увидит ваш IP и App ID.":"Jina can see your IP and App ID.",
"Моя модель":"My model","Больше времени":"Longest battery life","Выше FPS":"Highest FPS",
"OLED первыми":"OLED first","LCD первыми":"LCD first","Модель не указана":"Unknown model",
"Без лимита":"Unlimited","Вт":"W","Не указано":"Unspecified",
"Отключите зарядку. Если датчик недоступен, используйте оверлей SteamOS.":"Unplug the charger. If the sensor is unavailable, use the SteamOS overlay.",
"Нет показаний":"No reading","Запустите игру Steam":"Launch a Steam game","Ваш Deck":"Your Deck",
"Здесь появятся настройки запущенной игры. Для поиска DeckTune отправляет её App ID в ShareDeck, SteamDeckHQ и GitHub (Deck Verified Games).":"Game profiles will appear here. DeckTune sends the game’s App ID to ShareDeck, SteamDeckHQ and GitHub (Deck Verified Games).",
"Мой отчёт":"My report","К профилям":"Back to profiles",
"В игре без зарядки снимите несколько показаний расхода. Это полная мощность устройства, а не лимит TDP.":"Unplug your Deck and take several readings in game. These show total power consumption, separate from the TDP limit.",
"Измерить расход":"Measure power draw",
"Deck Verified Games принимает публичные отчёты через GitHub. Проверьте название, App ID {id}, версию Deck и параметры перед отправкой. Вход и публикация идут напрямую.":"Deck Verified Games accepts public reports via GitHub. Check the game, App ID {id}, Deck model and settings before submitting. Sign-in and posting use a direct connection.",
"Отчёт через GitHub":"Report via GitHub",
"Войдите через Steam на ShareDeck. Затем откройте форму и внесите модель, расход, FPS, TDP и графику вручную. После публикации обновите список.":"Sign in to ShareDeck with Steam. Fill in the model, power draw, FPS, TDP and graphics settings. Refresh after posting.",
"Войти на ShareDeck":"Sign in to ShareDeck","Отчёт в ShareDeck":"Report on ShareDeck",
"Вкл":"On","Выкл":"Off","≈ Оценка по расходу и номинальной ёмкости батареи.":"≈ Estimated from power draw and rated battery capacity.",
"Открыть источник":"Open source page","К списку":"Back to list","Ищем настройки…":"Looking for profiles…",
"Профили":"Profiles","Ошибка загрузки. Подробности в разделе «Сеть».":"Loading failed. See Settings → Network.",
"Пока нет настроек. Добавьте первый отчёт!":"No profiles yet. Add the first report!",
"Порядок":"Sort","Ещё профили":"More profiles","Обновить":"Refresh",
"Средний FPS":"Average FPS","Лимит FPS":"FPS limit","Нет":"None","Экран, Гц":"Display, Hz",
"GPU, МГц":"GPU, MHz","CPU, МГц":"CPU, MHz","Расход, Вт":"Power draw, W","Графика":"Graphics",
"Разрешение":"Resolution","Фильтр":"Filter","Обновлено":"Updated","Заметки":"Notes",
"Рекомендации редакции":"Editor’s recommendations","Расход":"Power draw","Температура":"Temperature",
"Дата обзора":"Review date","Устройство":"Device","Цель":"Target","Средний расход, Вт":"Average power draw, W",
"Масштаб":"Scaling","Система":"System","Совместимость":"Compatibility","Версия":"Version",
"Лаунчер":"Launcher","Параметры запуска":"Launch options","Экран":"Display",
"напрямую":"direct","тайм-аут":"timeout","ошибка JSON":"JSON error","ошибка сети":"network error",
"вместо данных пришла страница":"unexpected web page","не совпал App ID":"App ID mismatch","неполный ответ":"incomplete response"
};
export function translate(lang:string,text:string){
  if(lang!=="en") return text;
  if(Object.hasOwnProperty.call(english,text)) return english[text];
  return text.replace(/(\d+) ч (\d+) мин/g,"$1 h $2 min").replace(" Вт · от 100%"," W · from 100%").replace(/ Вт$/," W");
}
