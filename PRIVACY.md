# DeckTune 0.4.2 · Privacy

**Updates** — Selecting Check for updates sends a direct request to api.github.com, independent of profile search settings. GitHub sees your IP and request time. The game ID and installed version are omitted. Comparison happens locally. Downloading an update contacts GitHub and its release asset host directly and saves a verified ZIP in ~/Downloads.

**Default after installation or upgrade** — manual search, direct access, no Jina. Game detection runs locally. No profile request is sent until you select **Find profiles** or enable another search mode in **Settings → Network**. Panel mode searches on opening the panel for a game without loaded results. Launch mode looks up games in the background. Notifications only control the pop-up.

- Direct requests include the game’s Steam App ID. Each enabled service (sharedeck.games, steamdeckhq.com and api.github.com for Deck Verified Games) can see your network IP and request time. Turn off individual sources to exclude them from searches.
- **Allow Jina** enables automatic fallback for failed requests. Via Jina routes all enabled searches through r.jina.ai. The relay sees the requested URL including the App ID, your IP and the returned content. Disable Jina to stop future relay requests. Already transmitted data cannot be recalled.
- DeckTune stores preferences in Steam UI local storage on this device. These may be shared across users of that storage. Loaded profiles are held in memory. Decky may log request URLs. External services have their own retention policies.
- Battery readings and device detection are local. Selecting the GitHub report button sends game title, App ID, launcher and, for OLED, model in the form URL even before submission. The ShareDeck form URL includes App ID. These actions open external pages directly, independently of search preferences. Browser history may retain URLs. Sign-in is handled by the external sites. Published reports can identify your account.

# Конфиденциальность

**Обновления** — кнопка проверки отправляет прямой запрос на api.github.com независимо от настроек поиска профилей. GitHub видит IP и время запроса. App ID и установленная версия не передаются. Сравнение версий выполняется локально. При скачивании плагин напрямую запрашивает файл у GitHub и его сервера релизов и сохраняет проверенный ZIP в ~/Downloads.

**После установки или обновления** включён ручной поиск напрямую без Jina. Игра определяется локально. Запросов за профилями не будет до нажатия «Найти настройки» или смены режима в разделе «Настройки → Сеть». Режим «При открытии» ищет профили при открытии панели для игры без загруженных результатов. Режим «При запуске игры» выполняет поиск в фоне. Переключатель уведомлений управляет только всплывающим сообщением.

- При прямом запросе каждый включённый сервис (sharedeck.games, steamdeckhq.com и api.github.com для Deck Verified Games) видит App ID игры, сетевой IP и время запроса. Каждый источник можно отключить отдельно.
- «Разрешить Jina» включает повтор неудачных запросов через r.jina.ai. В режиме «Через Jina» посредник обрабатывает все включённые источники. Он видит ваш IP, адрес запроса с App ID и содержимое ответа. Запрет Jina действует на будущие запросы. Отозвать уже переданные данные нельзя.
- Параметры остаются в локальном хранилище интерфейса Steam на устройстве. Пользователи одного хранилища могут иметь общие настройки. Профили хранятся в оперативной памяти. Decky может записывать адреса запросов в журнал. Сроки хранения на внешних сервисах определяют сами сервисы.
- Замеры батареи и определение модели происходят локально. При открытии формы GitHub в адрес передаются название игры, App ID, лаунчер и модель OLED, если она определена. Это происходит до отправки отчёта. В адресе формы ShareDeck указан App ID. Внешние страницы открываются напрямую независимо от настроек поиска. Адреса могут остаться в истории браузера. Авторизацию проводят внешние сайты. Опубликованные отчёты могут быть связаны с вашим аккаунтом.
