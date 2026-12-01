# Партии переноса web-pc

Карта охватывает 356 зарегистрированных продуктовых сценариев в 64 партиях и 1 424 сочетания сценария и браузера. Один сценарий входит в одну основную партию. Состав соответствует [инвентарю T0](inventory.json), [аудиту рисков](risk-audit.md) и [карте критериев](criteria-map.md). Для каждой строки сохранены UUID ручного кейса и реестра, авторские критерии доступны по ссылке ручной строки. Число в столбце «Карта» указывает точную строку в файле карты критериев.

## Условия выполнения

Короткие пути fixtures отсчитываются от `tests/web-pc/fixtures/`. Для будущих партий ниже указаны проверяемые риски и условия.

- Для каждой партии целевые профили — Chrome, Edge, Firefox и Playwright WebKit. Перед продуктовым запуском требуется успешный [preflight выбранной среды](environments.md) и подтверждение эксклюзивного использования аккаунтов. У каждого кейса свои предусловия и независимые авторизованные контексты требуемых ролей. Запуск последовательный, с одним worker и одним retry.
- В каждой партии проверить исходный контракт на локальной синтетической странице через реальный helper, включая наблюдаемый отказ и восстановленный контроль. Продуктовая команда запускает точную выборку с `--local`. Сохранять попытки и результат очистки только подтверждённых собственных объектов. Статусы попыток сверяются с [матрицей](matrix.csv).
- Для каждой партии назначаются независимые ревьюеры спецификации и кода. Первый сверяет авторские поля и наблюдаемые результаты, второй проверяет локаторы, ожидания, изоляцию, переносимость и очистку. Имена и решения фиксируются в [журнале ревью](reviews.md).
- Setup учитывается отдельно для каждого профиля. [SM-0000](../../../tests/web-pc/setup/SM-0000-login.setup.ts) — `./run-tests --ids SM-0000 --browsers all --local`, статус по этой карте — `not-run`. [Одиннадцать строк без зарегистрированного source](criteria-map.md#manual-rows-without-registered-source) остаются в карте T0.

## Статусы

| Партия | ID | Синтетика | Продукт | Ревью |
|---|---:|---|---|---|
| [CLIP-INVITE](#clip-invite) | 10 | pass, 4 профиля macOS и Linux | not-run | source accepted; product acceptance open |
| [CLIP-MESSAGE](#clip-message) | 1 | pass, 4 isolated Linux profiles | not-run (4 пары) | source accepted; product acceptance open |
| [CLIP-DESCRIPTION](#clip-description) | 1 | pass, 4 isolated Linux profiles | not-run (4 пары) | source accepted; product acceptance open |
| [OFFICE-WORD-VIEW](#office-word-view) | 2 | pass, 4 isolated Linux profiles | not-run (8 пар) | source accepted; product acceptance open |
| [OFFICE-SLIDE](#office-slide) | 1 | pass, 4 isolated Linux profiles | not-run (4 пары) | source accepted; product acceptance open |
| [NATIVE-ATTACH](#native-attach) | 8 | Chrome/Edge/Firefox pass; WebKit native unavailable | not-run (32 пары) | source accepted; product acceptance open |
| [NATIVE-AVATAR-DIALOG](#native-avatar-dialog) | 2 | Chrome/Edge/Firefox pass; WebKit native unavailable | not-run (8 пар) | source accepted; product acceptance open |
| [NATIVE-AVATAR-FILTER](#native-avatar-filter) | 1 | Chrome/Edge/Firefox pass; WebKit native unavailable | not-run (4 пары) | source accepted; product acceptance open |
| [UPLOAD-AVATAR](#upload-avatar) | 3 | not-run | not-run | not-assigned |
| [OFFICE-DRAWING](#office-drawing) | 2 | not-run | not-run | not-assigned |
| [OFFICE-AUTO-WORD](#office-auto-word) | 1 | not-run | not-run | not-assigned |
| [POPUP-APPS](#popup-apps) | 8 | not-run | not-run | not-assigned |
| [POPUP-CONTACTS](#popup-contacts) | 1 | not-run | not-run | not-assigned |
| [POPUP-MAP](#popup-map) | 3 | not-run | not-run | not-assigned |
| [OFFICE-DIAGRAM-DRAFT](#office-diagram-draft) | 4 | not-run | not-run | not-assigned |
| [OFFICE-SHEET](#office-sheet) | 7 | not-run | not-run | not-assigned |
| [OFFICE-PRESENTATION](#office-presentation) | 5 | not-run | not-run | not-assigned |
| [OFFICE-WORD-DRAFT](#office-word-draft) | 4 | not-run | not-run | not-assigned |
| [CALL-PERSONAL](#call-personal) | 2 | not-run | not-run | not-assigned |
| [CALL-HISTORY](#call-history) | 6 | not-run | not-run | not-assigned |
| [CALL-HAND](#call-hand) | 3 | pass, 4 Linux media worker profiles | not-run (12 пар) | media source accepted; product acceptance open |
| [CALL-VIDEO](#call-video) | 2 | pass, 4 Linux media worker profiles | not-run (8 пар) | media source accepted; product acceptance open |
| [CALL-REACTIONS](#call-reactions) | 6 | pass, 4 Linux media worker profiles для 4 ID | not-run (24 пары) | media source accepted for 4 ID; 2 ID вне партии |
| [PARTICIPANTS-ACCESS](#participants-access) | 9 | not-run | not-run | not-assigned |
| [PARTICIPANTS-EXPIRY](#participants-expiry) | 1 | not-run | not-run | not-assigned |
| [DOM-NAV](#dom-nav) | 9 | pass, 200 contracts / 4 profiles | not-run (36 pairs) | source accepted after fix1; product open |
| [DOM-PROFILE](#dom-profile) | 8 | not-run | not-run | not-assigned |
| [DOM-APPEARANCE](#dom-appearance) | 9 | not-run | not-run | not-assigned |
| [DOM-FAVORITE-SMOKE](#dom-favorite-smoke) | 5 | not-run | not-run | not-assigned |
| [DOM-CHANNEL-WIZARD](#dom-channel-wizard) | 11 | not-run | not-run | not-assigned |
| [DOM-ATTACH-MENU](#dom-attach-menu) | 13 | not-run | not-run | not-assigned |
| [DOM-STICKER-PANEL](#dom-sticker-panel) | 9 | not-run | not-run | not-assigned |
| [DOM-CHANNEL-POST](#dom-channel-post) | 8 | not-run | not-run | not-assigned |
| [DOM-CONTACT-CARD](#dom-contact-card) | 7 | not-run | not-run | not-assigned |
| [DOM-CONTACT-SEARCH](#dom-contact-search) | 4 | not-run | not-run | not-assigned |
| [DOM-GROUP-MEDIA-EMPTY](#dom-group-media-empty) | 4 | not-run | not-run | not-assigned |
| [DOM-GROUP-ATTACHMENTS](#dom-group-attachments) | 11 | not-run | not-run | not-assigned |
| [DOM-GROUP-SETTINGS](#dom-group-settings) | 10 | not-run | not-run | not-assigned |
| [DOM-GROUP-MUTE](#dom-group-mute) | 4 | not-run | not-run | not-assigned |
| [DOM-GROUP-SEARCH](#dom-group-search) | 9 | not-run | not-run | not-assigned |
| [PARTICIPANTS-MEMBERS](#participants-members) | 8 | not-run | not-run | not-assigned |
| [PARTICIPANTS-SELECTION](#participants-selection) | 10 | not-run | not-run | not-assigned |
| [PARTICIPANTS-WIZARD](#participants-wizard) | 10 | not-run | not-run | not-assigned |
| [PARTICIPANTS-GROUP-INFO](#participants-group-info) | 6 | not-run | not-run | not-assigned |
| [DOM-CLOSED-GROUP](#dom-closed-group) | 5 | not-run | not-run | not-assigned |
| [DOM-FORWARD-TEXT](#dom-forward-text) | 4 | not-run | not-run | not-assigned |
| [DOM-INVITE-PANEL](#dom-invite-panel) | 8 | not-run | not-run | not-assigned |
| [DOM-INVITE-DURATION](#dom-invite-duration) | 4 | not-run | not-run | not-assigned |
| [DOM-INVITE-REVOKE](#dom-invite-revoke) | 6 | not-run | not-run | not-assigned |
| [DOM-MESSAGE-REACTION](#dom-message-reaction) | 4 | pass, 4 isolated Linux profiles | not-run (16 пар) | source accepted; product acceptance open |
| [DOM-GROUP-MESSAGE](#dom-group-message) | 10 | not-run | not-run | not-assigned |
| [DOM-MESSAGE-DIALOG](#dom-message-dialog) | 5 | not-run | not-run | not-assigned |
| [DOM-BROADCAST](#dom-broadcast) | 5 | not-run | not-run | not-assigned |
| [DOM-FAVORITE-ACTIONS](#dom-favorite-actions) | 5 | not-run | not-run | not-assigned |
| [DOM-FAVORITE-MEDIA](#dom-favorite-media) | 7 | not-run | not-run | not-assigned |
| [DOM-MAP-TRANSFORM](#dom-map-transform) | 6 | not-run | not-run | not-assigned |
| [DOM-EMOJI](#dom-emoji) | 9 | not-run | not-run | not-assigned |
| [DOM-PRIVATE-READ](#dom-private-read) | 2 | not-run | not-run | not-assigned |
| [DOM-STICKER-SEND](#dom-sticker-send) | 3 | not-run | not-run | not-assigned |
| [DOM-CREATION-PERMISSIONS](#dom-creation-permissions) | 10 | not-run | not-run | not-assigned |
| [DOM-CREATION-OPTION](#dom-creation-option) | 5 | not-run | not-run | not-assigned |
| [DOM-CREATION-DESCRIPTION](#dom-creation-description) | 4 | not-run | not-run | not-assigned |
| [DOM-CHAT-LIST](#dom-chat-list) | 4 | not-run | not-run | not-assigned |
| [DOM-DOUBLE-CREATE](#dom-double-create) | 2 | not-run | not-run | not-assigned |

## CLIP-INVITE

Независимые spec-review и code-review исходников приняты. Синтетический контракт прошёл Chrome, Edge, Firefox и WebKit на macOS и в Linux amd64 под эмуляцией. Linux-проверка использовала образ T4 `sha256:c3f9691c3269278599d84931d6bc52d80fb8183964fd473bd9b38a87ccd89756` с тремя read-only файлами текущей партии поверх исходного образа; это доказательство контракта этой наложенной редакции. Соседний служебный DOCX-контракт на диагностическом Chromium прошёл после clipboard-профилей в том же процессе Bun. Ни один из этих результатов не является продуктовой попыткой: все 40 продуктовых пар по-прежнему `not-run`. Полные команды и ревью — в [журнале проверок](reviews.md#t5-clip-invite).

Общий [локальный редактор](../../../tests/web-pc/fixtures/group-invitations/native-clipboard-editor.ts) обслуживает `withLocalEditor` и `copyInvitationAddress`. SM-0109 получает вставленный адрес через [фикстуру приглашения](../../../tests/web-pc/fixtures/group-permissions/revisions/363307cce397a7b7/access-with-rendered-message.ts). П3 открывает этот адрес в отдельном контексте и проверяет название группы. Остальные кейсы сверяют полный текст или точный адрес, срок действия, добавочный номер, сохранение или смену ссылки по условиям своей ручной строки.

В headless WebKit локальная HTML-страница прочитала русскую подпись редактора в Windows-1251. Страница явно объявляет UTF-8 в HTML. [Синтетическая проверка](../../../automation/checks/cross-browser-fixtures.test.ts) подтверждает нативную вставку устаревшей строки после удаления кнопки, а после её восстановления — точное равенство вставленного адреса видимому и вставку на вторую строку. [Служебный контракт DOCX](../../../automation/checks/assertion-contracts.test.ts) проверяет соседний случай прежнего сбоя Bun.

Синтетическая команда — `R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-fixtures.test.ts --test-name-pattern CLIP-INVITE`.

Первая продуктовая выборка — `./run-tests --ids SM-0109,RG-0163 --browsers all --local`. Полная партия — `./run-tests --ids SM-0109,SM-0113,SM-0114,RG-0163,RG-0164,RG-0165,RG-0176,RG-0177,RG-0183,RG-0184 --browsers all --local`.

Продуктовый статус — `not-run` во всех 40 сочетаниях. Ожидается подтверждение эксклюзивного использования аккаунтов. Статус проверки требований и кода — `accepted`; продуктовая приёмка остаётся открытой.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0109](../../../tests/web-pc/smoke/SM-0109-third-user-joins-by-link.spec.ts) | [0e589a6e-7fc5-4e72-a11d-1f76e0bca0d1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0e589a6e-7fc5-4e72-a11d-1f76e0bca0d1) | `dcc25541-f831-4676-b25b-ded46986a36a` | 3 | 218 |
| [SM-0113](../../../tests/web-pc/smoke/SM-0113-copy-full-invitation.spec.ts) | [9a9a127f-78fd-46d9-b63b-19d4c679cc50](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9a9a127f-78fd-46d9-b63b-19d4c679cc50) | `ad15ceab-7ce6-4c24-a6d7-e5dbb8bb3539` | 2 | 231 |
| [SM-0114](../../../tests/web-pc/smoke/SM-0114-copy-only-invite-url.spec.ts) | [cae331de-185a-486f-a8fa-c347369ec454](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cae331de-185a-486f-a8fa-c347369ec454) | `cb568f84-7c11-49a4-ae84-b81290cbd0e8` | 2 | 232 |
| [RG-0163](../../../tests/web-pc/regress/RG-0163-membership-panel-copy-same-address.spec.ts) | [bbf3e1e3-2287-4480-bb56-86a99732d873](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=bbf3e1e3-2287-4480-bb56-86a99732d873) | `ed5e35d8-defe-45af-b8cc-cd25d3f566a9` | 2 | 233 |
| [RG-0164](../../../tests/web-pc/regress/RG-0164-copy-extension-digits.spec.ts) | [a98fdf1c-b1bb-4da1-a36c-05f4b8737309](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a98fdf1c-b1bb-4da1-a36c-05f4b8737309) | `ac846429-2735-46f7-b325-59b549e11e60` | 2 | 234 |
| [RG-0165](../../../tests/web-pc/regress/RG-0165-copy-invitation-from-extension.spec.ts) | [d58088cd-c044-4071-acee-159ed606b87e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d58088cd-c044-4071-acee-159ed606b87e) | `4914edcd-3466-4c3f-af75-c619b03730b3` | 2 | 235 |
| [RG-0176](../../../tests/web-pc/regress/RG-0176-copy-only-group-url.spec.ts) | [83e70023-f510-4b15-a447-33ab33d869c3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=83e70023-f510-4b15-a447-33ab33d869c3) | `1595488a-526a-4165-8096-6ec95d2aa525` | 2 | 245 |
| [RG-0177](../../../tests/web-pc/regress/RG-0177-copy-group-invitation.spec.ts) | [82976e27-ccef-49dd-838b-245ed962c06b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=82976e27-ccef-49dd-838b-245ed962c06b) | `38df206a-7740-4660-b69d-75c7e61f346c` | 2 | 246 |
| [RG-0183](../../../tests/web-pc/regress/RG-0183-replace-revoked-group-url.spec.ts) | [ae99f6b5-b7aa-488a-9717-f13c1d42fbd8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ae99f6b5-b7aa-488a-9717-f13c1d42fbd8) | `a899f5a4-96b8-47fb-a539-dad3ec7f8084` | 3 | 242 |
| [RG-0184](../../../tests/web-pc/regress/RG-0184-group-link-preserved-after-removing-extension.spec.ts) | [08122ea1-32b0-4118-8ee5-b0439e04f985](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=08122ea1-32b0-4118-8ee5-b0439e04f985) | `cdd9b94e-d796-45c8-80b8-70157d236485` | 2 | 247 |

## CLIP-MESSAGE

`group-messages/copy-to-group-editor.ts` выбирает единственный точный видимый текст в открытом чате и привязывается к фактическому ID строки. П1 и независимый П2 используют один способ выбора; служебные footer/status отделяются от текста сообщения. Локальный источник подтверждает контрольную строку настоящими клавишами. Один клик «Копировать» и нативная вставка должны дать точный сырой текст. Повтор вставки ограничен и допускается только пока наблюдается контрольная строка. Chromium-only grant исходного продуктового действия сохранён.

[Контракт](../../../automation/checks/cross-browser-clipboard-pair.test.ts) в изолированном Linux: `R7_TEST_CLIPBOARD_PAIR=1 R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-clipboard-pair.test.ts --test-name-pattern '^CLIP-MESSAGE '`. Проверены отсутствующая и неработающая команда, неразрывные пробелы, совпадение в метаданных, дубликат, перестановка строки, лишний вложенный текст П2 и восстановление правильного результата. Chrome, Edge, Firefox и Playwright WebKit прошли синтетические проверки. Продуктовая приёмка остаётся открытой.

Продуктовая команда — `./run-tests --ids RG-0193 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0193](../../../tests/web-pc/regress/RG-0193-paste-copied-group-message.spec.ts) | [049cea73-8a68-4005-9102-c348da9bffc0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=049cea73-8a68-4005-9102-c348da9bffc0) | `790de327-13b2-48e8-b0d6-4c5b93f14916` | 2 | 259 |

## CLIP-DESCRIPTION

`creation-options/paste-group-description.ts` использует нативную вставку в пустое поле. Источник `native-clipboard-source.ts` копирует и подтверждает ровно 220 кириллических «А» без JavaScript clipboard API. Проверяются точное значение, счётчик 220 и видимая строка «220 / 220». Общий мастер и его закрытие сохранены.

[Контракт](../../../automation/checks/cross-browser-clipboard-pair.test.ts) в изолированном Linux: `R7_TEST_CLIPBOARD_PAIR=1 R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-clipboard-pair.test.ts --test-name-pattern '^CLIP-DESCRIPTION '`. Отмена доверенной вставки и 220 латинских A дали отказ; восстановленная вставка U+0410 прошла во всех четырёх профилях. Без явного флага специализированный набор показывает skip, а не успешное выполнение.

Продуктовая команда — `./run-tests --ids RG-0264 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0264](../../../tests/web-pc/regress/RG-0264-paste-220-letters-into-group-description.spec.ts) | [c90eadab-43b8-4b31-bcda-3bf9618ec1a6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c90eadab-43b8-4b31-bcda-3bf9618ec1a6) | `9a042276-10c8-4cbb-9309-6f453aaafd19` | 1 | 335 |

## OFFICE-WORD-VIEW

`chat-events/word-editor.ts` сохраняет проверку точного имени и видимого полотна с ненулевой площадью. `copyParagraphsFromWord` копирует из выбранной рабочей области клавишами и читает результат одной нативной вставкой в пустое локальное поле. До копирования уникальная контрольная строка подтверждается отдельной вставкой. Пустой результат и прежняя строка дают отказ. После сохранения П2 и открытия П1 сценарий требует целый ожидаемый абзац среди фактически скопированных строк; подстрока другой строки не подходит.

Контракт — [cross-browser-office-clipboard.test.ts](../../../automation/checks/cross-browser-office-clipboard.test.ts), `R7_TEST_OFFICE_CLIPBOARD=1`, изолированный Linux. Проверены ошибочное имя при видимой рамке-приманке, диагностический PNG, отключённое копирование, подстрока вместо абзаца и восстановление точного результата. По умолчанию контракт пропускается; явное включение в неподдерживаемой среде завершается ошибкой. Сохранение и повторное открытие на реальном продукте остаются непроверенными. Дополнительная диагностика — [office-failure-evidence.test.ts](../../../automation/checks/office-failure-evidence.test.ts).

Продуктовая команда — `./run-tests --ids RG-0241,RG-0242 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0241](../../../tests/web-pc/regress/RG-0241-subscriber-opens-word.spec.ts) | [b453237e-fc01-4617-a6b7-d5dceb906952](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b453237e-fc01-4617-a6b7-d5dceb906952) | `b5d9c6be-4d96-4946-8e1b-f6c016a2bec5` | 2 | 364 |
| [RG-0242](../../../tests/web-pc/regress/RG-0242-word-paragraph-persists-for-owner.spec.ts) | [4907b3f3-4076-4371-8b75-01c6e2869acd](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4907b3f3-4076-4371-8b75-01c6e2869acd) | `7804f905-bf28-4752-a1b2-3da3449f3c83` | 2 | 365 |

## OFFICE-SLIDE

`shared-files/revisions/49c8294f839c3253/diagram-editor.ts` сохраняет активный элемент выбранной рамки перед подготовкой буфера. `selectedSlideText` восстанавливает и подтверждает этот фокус, копирует клавишами и получает текст одной нативной вставкой. Результат после прежней нормализации сверяется с единственным title/center-title placeholder текущего слайда. SDK не подменяет прочитанный clipboard. `slidePosition` и идентичность файла остаются отдельными проверками сценария.

Контракт — [cross-browser-office-clipboard.test.ts](../../../automation/checks/cross-browser-office-clipboard.test.ts), `R7_TEST_OFFICE_CLIPBOARD=1`, изолированный Linux. Проверены старый clipboard при правильном SDK title, скопированный body при неверном SDK title и восстановление заголовка в двух независимых контекстах. У каждой роли новая подтверждённая контрольная строка; видимая позиция — 3/3. Реальная работа Office SDK, сохранение, повторное открытие и сохранность выделения при переключении вкладок требуют продуктового прогона.

Продуктовая команда — `./run-tests --ids RG-0292 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0292](../../../tests/web-pc/regress/RG-0292-saved-slide-title-visible-to-owner.spec.ts) | [9c19dcc8-a522-44a0-8bd5-9c0fc2039c59](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9c19dcc8-a522-44a0-8bd5-9c0fc2039c59) | `c43929d2-12a7-44f2-a9af-2b4580a9ea4f` | 2 | 366 |

## NATIVE-ATTACH

Восемь сценариев открывают отдельную headed-сессию профиля текущего проекта. На частном X11-дисплее поиск проверяет роль `GtkFileChooserDialog`, тип окна, PID процесса и PID родительского окна. После нажатия GTK Cancel активированное поле должно получить ровно один доверенный `cancel` с пустым списком файлов. Проверяются одиночное поле в DOM и отсоединённое множественное поле. Чужое окно, соседнее поле, искусственное событие, пропущенное нажатие и настоящий Open с выбранным файлом отклоняются. Каждый сценарий сохраняет свои проверки чата, черновика и истории.

Для динамического поля проверяется также источник вызова `input.click()`. Обработчик доверенного клика должен выполняться на точной команде или на её ближайшем `context-menu-item`, которому принадлежит найденный текст. Если приложение открывает поле из общего обработчика документа или позже, после возврата из обработчика команды, связь остаётся неопределённой и проверка завершается ошибкой. Применимость к текущему меню продукта проверяется при первом авторизованном прогоне.

В Linux Runner проверка нативного действия охватывает именованные Chrome, Edge и Firefox. В Playwright WebKit 27.2 (`webkit-2370`, Playwright 1.64.1, Linux/amd64) физический клик по полю и связанной метке достигает страницы, но MiniBrowser не предъявляет системное окно. Отдельная проверка с работающим xdg-desktop-portal-gtk дала тот же результат. Helper ищет окно при каждой попытке и завершает её ошибкой, если оно отсутствует. Владелец ограничения — команда QA Runner. Для снятия требуется тот же контракт с реальным OS-диалогом и доверенным ответом точного поля в выбранном WebKit. Это условие распространяется на все 11 ID трёх нативных партий. Запуск на macOS требует механизма управления её системным окном. Первые продуктовые проверки после подтверждения эксклюзивности — SM-0069 и SM-0064.

Служебные проверки — [automation/checks/native-picker.test.ts](../../../automation/checks/native-picker.test.ts). [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts) для контрольной неизменности истории.

Продуктовая команда — `./run-tests --ids SM-0060,SM-0061,SM-0062,SM-0063,SM-0064,SM-0065,SM-0069,SM-0070 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0060](../../../tests/web-pc/smoke/SM-0060-cancel-collaborative-file-picker.spec.ts) | [dcc1f87e-e606-4659-adfa-f1dcfd306cdf](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dcc1f87e-e606-4659-adfa-f1dcfd306cdf) | `2188026a-707d-4825-9512-7c724f8516c6` | 1 | 55 |
| [SM-0061](../../../tests/web-pc/smoke/SM-0061-cancel-photo-video-picker.spec.ts) | [fa754759-4d33-4ca3-8416-3d1bc4a7cf18](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=fa754759-4d33-4ca3-8416-3d1bc4a7cf18) | `49b0660a-82f5-4a39-aada-fd6504a3f5f9` | 1 | 56 |
| [SM-0062](../../../tests/web-pc/smoke/SM-0062-collaborative-file-chooser.spec.ts) | [998ae618-c1fb-4185-ab4b-cb599bcbef29](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=998ae618-c1fb-4185-ab4b-cb599bcbef29) | `45e07d22-6390-4282-a3f0-c362c96b6dc0` | 1 | 57 |
| [SM-0063](../../../tests/web-pc/smoke/SM-0063-photo-video-file-chooser.spec.ts) | [80606125-622f-46c4-9a4f-bff97b535495](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=80606125-622f-46c4-9a4f-bff97b535495) | `eec49520-18c5-4e9e-a793-f9121db1e075` | 1 | 58 |
| [SM-0064](../../../tests/web-pc/smoke/SM-0064-attachment-file-chooser.spec.ts) | [179d3336-a814-4b43-b39c-6358ffbabf11](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=179d3336-a814-4b43-b39c-6358ffbabf11) | `44a68e02-f1d2-431e-8daf-afcba1179e19` | 1 | 59 |
| [SM-0065](../../../tests/web-pc/smoke/SM-0065-audio-file-chooser.spec.ts) | [6f039912-4f72-40ca-966d-cb7ae8fd6f53](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6f039912-4f72-40ca-966d-cb7ae8fd6f53) | `e2feec76-d77c-4af8-8ceb-2c65704eeb49` | 1 | 60 |
| [SM-0069](../../../tests/web-pc/smoke/SM-0069-cancel-file-picker.spec.ts) | [0c06d5e6-45dc-4e4f-bcff-43365d1f0206](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0c06d5e6-45dc-4e4f-bcff-43365d1f0206) | `da695984-0164-40dd-a48e-861cbb00d963` | 1 | 64 |
| [SM-0070](../../../tests/web-pc/smoke/SM-0070-cancel-audio-picker.spec.ts) | [15cd3060-7169-4b12-a534-a44e1386b095](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=15cd3060-7169-4b12-a534-a44e1386b095) | `43f057ab-d146-43df-9823-4cb52609b517` | 1 | 65 |

## NATIVE-AVATAR-DIALOG

Камера мастера и её file input передаются в один вызов `verifyAndCancel`. Проверка связывает открытие с доверенным кликом по камере или штатной активацией через её HTML-метку и сверяет точный file input. Независимый таймер, открывающий то же поле, даёт отказ даже при наличии настоящего диалога. Для RG-0267 после Cancel остаются видимыми форма и исходная камера, поле файла пустое. RG-0287 проверяет системное окно после клика по камере и пустое значение после закрытия. В Linux Chrome, Edge и Firefox проверяются точная привязка поля, отсутствие триггера и его восстановление. Для WebKit действует [ограничение нативного окна](#native-attach).

Служебные проверки — [automation/checks/native-picker.test.ts](../../../automation/checks/native-picker.test.ts).

Продуктовая команда — `./run-tests --ids RG-0267,RG-0287 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0267](../../../tests/web-pc/regress/RG-0267-cancel-new-group-avatar-chooser.spec.ts) | [285983e5-cf61-4780-b463-d319ec4cb1f5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=285983e5-cf61-4780-b463-d319ec4cb1f5) | `5ebf816c-49bb-4f7e-9277-dcba53755162` | 1 | 333 |
| [RG-0287](../../../tests/web-pc/regress/RG-0287-avatar-opens-native-picker.spec.ts) | [7ebaf460-b5ec-4d66-b311-638f66906736](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7ebaf460-b5ec-4d66-b311-638f66906736) | `a12a0211-d050-4361-b174-f461f71a20d8` | 1 | 356 |

## NATIVE-AVATAR-FILTER

В выбранном браузере `withNativeAvatar` калибрует отпечатки строк PNG и TXT в отдельной папке, доступной через закладку частного GTK-профиля. Настоящий Open и доверенный change подтверждают имя каждого контрольного файла. Перед сравнением первой и последней строки списка подтверждаются клик по камере и связанное с ним открытие конкретного поля аватара. При доступном TXT выполняется Open, при отфильтрованном — Cancel. События регистрируются на известном поле аватара. Затем проверяются исходная камера, отсутствие установленного изображения и доступность формы. Linux-контракт обеих ветвей работает в Chrome, Edge и Firefox. Для WebKit действует [ограничение нативного окна](#native-attach). Отдельный контракт проверяет отказ при видимом установленном текстовом аватаре и восстановление исходной камеры. [Проверка исходной камеры](../../../automation/checks/cross-browser-fixtures.test.ts).

Служебные проверки — [automation/checks/native-picker.test.ts](../../../automation/checks/native-picker.test.ts).

Продуктовая команда — `./run-tests --ids RG-0285 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0285](../../../tests/web-pc/regress/RG-0285-reject-text-avatar-in-native-picker.spec.ts) | [34499af3-dd33-43ca-b709-df8ebd2645b4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=34499af3-dd33-43ca-b709-df8ebd2645b4) | `ea1fde1d-4f78-4191-8962-7ba1a1104b28` | 1 | 354 |

## UPLOAD-AVATAR

`creation-options/wizard-avatar.ts` `putAvatar`/`matchesAvatar`, `message-composer/file-chooser.ts` `openFileChooser`, `group-details/wizard-media.ts` `chooseShape`/`visibleShape`. Здесь ручной критерий — успешный выбор/показ изображения. Требуется реальное побайтовое вложение и точный видимый результат в нужной форме/у П2. Удалить file control или выбрать другую форму изображения — отказ, вернуть input и выбрать свой PNG.

Служебные проверки — [automation/checks/native-picker.test.ts](../../../automation/checks/native-picker.test.ts) покрывает иные нативные ветки. Отдельной проверки пикселей здесь не найдено.

Продуктовая команда — `./run-tests --ids RG-0263,RG-0284,RG-0288 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0263](../../../tests/web-pc/regress/RG-0263-peer-sees-group-avatar-from-creation.spec.ts) | [68b8f706-9e14-4ba4-9f72-f2c9e163b34c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=68b8f706-9e14-4ba4-9f72-f2c9e163b34c) | `2197f782-60ca-4fef-ad5b-d9e537af121c` | 2 | 334 |
| [RG-0284](../../../tests/web-pc/regress/RG-0284-replace-avatar-with-square.spec.ts) | [def5e866-5d12-4004-9d9f-f218ec04c327](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=def5e866-5d12-4004-9d9f-f218ec04c327) | `e086ef90-e91f-4ae1-8b0f-738ce5239c5f` | 1 | 353 |
| [RG-0288](../../../tests/web-pc/regress/RG-0288-display-selected-avatar-art.spec.ts) | [fb3b136b-6b57-4a48-94fa-e4cef56846f2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=fb3b136b-6b57-4a48-94fa-e4cef56846f2) | `f32a6fa1-6322-4dba-be75-36a9847dd988` | 1 | 357 |

## OFFICE-DRAWING

`shared-files/drawing-workspace.ts` `diagramEditor` находит точную рабочую область. Его вызывает RG-0122, где П2 должен увидеть полотно открытой схемы. Только RG-0294 вызывает `drawingSnapshot` с `newCDPSession` и queryObjects. Для RG-0294 после повторного открытия П1 должен видеть сохранённую геометрию и подпись в ожидаемом файле. Пустой/чужой документ, другая рамка или несохранённый прямоугольник не проходят. Вернуть верный iframe и подтвердить результат П2/П1 по конкретной роли кейса.

Служебные проверки — [automation/checks/office-failure-evidence.test.ts](../../../automation/checks/office-failure-evidence.test.ts).

Продуктовая команда — `./run-tests --ids RG-0122,RG-0294 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0122](../../../tests/web-pc/regress/RG-0122-subscriber-opens-diagram.spec.ts) | [17d321c7-3dab-4e8e-bf1e-ff5e040aae22](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=17d321c7-3dab-4e8e-bf1e-ff5e040aae22) | `122d343e-cdb8-4418-aeac-16acf6aa4aad` | 2 | 167 |
| [RG-0294](../../../tests/web-pc/regress/RG-0294-rectangle-saved-in-diagram.spec.ts) | [73c81fb2-939e-4f3e-9ae8-f26d1c28418e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=73c81fb2-939e-4f3e-9ae8-f26d1c28418e) | `4c7d1a8d-aa93-453e-b117-b6addd087ad6` | 2 | 368 |

## OFFICE-AUTO-WORD

`shared-files/automatic-word.ts` `confirmedAutoWordName` и `withAutomaticWord`, `shared-files/confirmed-word-disk.ts`. Удалить или заменить описание подтверждения, оставить похожее имя только в заголовке/подсказке — reject. Восстановить и проверить формат даты/времени, точное имя из видимого описания, совпадение с вложением, только подтверждённое удаление собственного файла. Соседний baseline fail связан с закрытием общего Chromium. Подтвердить после CLIP-INVITE.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts) — *the document name comes from the confirmation description and preserves the formatted date*.

Продуктовая команда — `./run-tests --ids RG-0295 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0295](../../../tests/web-pc/regress/RG-0295-draft-auto-generated-word-name.spec.ts) | [5e5ee97e-fe6b-445b-a24d-33e727757d8b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5e5ee97e-fe6b-445b-a24d-33e727757d8b) | `32de5685-2bd2-4c00-b621-1318117ce7d8` | 1 | 369 |

## POPUP-APPS

`favorites-and-menu.ts`/`application.ts` `applicationItem`, `application.ts` `expectHealthyPage`, `application-landing.ts` `applicationLandingState`. Наблюдать фактическую новую вкладку и нужные origin/landing marker для каждого сервиса, в том числе допустимый экран авторизации только там, где принят авторский критерий. Сломанный control / посторонний popup / нужный origin с ошибкой дают отказ. Восстановить menu action и приложение. Проверить зависимость от стенда и приложений.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), соседний popup-контракт.

Продуктовая команда — `./run-tests --ids SM-0036,SM-0037,SM-0038,SM-0039,SM-0040,SM-0041,SM-0042,SM-0043 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0036](../../../tests/web-pc/smoke/SM-0036-applications-disk.spec.ts) | [1b63abe5-f5f5-4c98-9ad5-beb8a73eae91](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1b63abe5-f5f5-4c98-9ad5-beb8a73eae91) | `977f051f-0528-4473-bfe8-7dd692a00633` | 1 | 31 |
| [SM-0037](../../../tests/web-pc/smoke/SM-0037-applications-calendar.spec.ts) | [dcf17e8c-59f4-4d97-8d3f-a63b3a237170](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dcf17e8c-59f4-4d97-8d3f-a63b3a237170) | `d7a19748-e3a8-4252-8a92-19ed34fb0dbe` | 1 | 32 |
| [SM-0038](../../../tests/web-pc/smoke/SM-0038-applications-mail.spec.ts) | [f3013228-1e0a-4782-8c78-0bd0d1b22f54](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f3013228-1e0a-4782-8c78-0bd0d1b22f54) | `380147d6-bdc8-46ad-bc02-2a66e9830837` | 1 | 33 |
| [SM-0039](../../../tests/web-pc/smoke/SM-0039-applications-graphics.spec.ts) | [970530d3-d54a-4bba-abc7-d7222a685f65](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=970530d3-d54a-4bba-abc7-d7222a685f65) | `49779905-3662-4c9d-8e3d-fe7430ca116e` | 1 | 34 |
| [SM-0040](../../../tests/web-pc/smoke/SM-0040-applications-contacts.spec.ts) | [5d78a11b-6548-42eb-b628-7aa1790d7c60](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5d78a11b-6548-42eb-b628-7aa1790d7c60) | `b9874d48-5d0c-4c74-b2e4-e4ff279b0735` | 1 | 35 |
| [SM-0041](../../../tests/web-pc/smoke/SM-0041-applications-projects.spec.ts) | [5d405866-1502-45ed-91b5-29cac2a454d0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5d405866-1502-45ed-91b5-29cac2a454d0) | `e70f9692-fbbd-4a90-b10f-4a3c09b73da2` | 1 | 36 |
| [SM-0042](../../../tests/web-pc/smoke/SM-0042-applications-pages.spec.ts) | [f658ecd2-79ce-4872-9d86-818cec50e407](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f658ecd2-79ce-4872-9d86-818cec50e407) | `f6cb29f0-911b-4aad-aab8-af75d64be2dd` | 1 | 37 |
| [SM-0043](../../../tests/web-pc/smoke/SM-0043-applications-forms.spec.ts) | [89fe8908-dd0b-4cb1-bd27-297b33bcd8b1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=89fe8908-dd0b-4cb1-bd27-297b33bcd8b1) | `fb00ed7d-aa37-4140-8c0d-d6cfa4ca67ba` | 1 | 38 |

## POPUP-CONTACTS

Inline и `group-messages/rendered-group-message.ts`. Если продуктовая ссылка открывается отдельно, слушать до клика, иначе проверить ожидаемую навигацию в текущей вкладке. Убрать точный кликабельный адрес или показать чужую вкладку — отказ. Вернуть адрес и подтвердить под нужной ролью целевой раздел.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), соседний popup-контракт.

Продуктовая команда — `./run-tests --ids SM-0123 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0123](../../../tests/web-pc/smoke/SM-0123-open-contacts-from-group-message.spec.ts) | [82ff2775-dd22-4a34-ac1e-d370eb70a16d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=82ff2775-dd22-4a34-ac1e-d370eb70a16d) | `0a6af349-86a3-4b02-982f-00995597ba96` | 2 | 263 |

## POPUP-MAP

`chat-map/public-map-point.ts` `withPublicPoint`/`sameLandmark` и inline RG-0232. Убрать точную карту/ссылку или открыть другой ориентир — отказ. Восстановить, подтвердить точную отправленную карточку, получателя и требуемый ориентир. Нужны карта и тайлы/публичная точка из ручного кейса.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts).

Продуктовая команда — `./run-tests --ids RG-0230,RG-0231,RG-0232 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0230](../../../tests/web-pc/regress/RG-0230-send-public-landmark-card.spec.ts) | [21c0cdff-926c-4b37-b050-143ab5b6a7b3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=21c0cdff-926c-4b37-b050-143ab5b6a7b3) | `35d9ae2a-0a5d-4509-b8f6-c30961120aa3` | 1 | 298 |
| [RG-0231](../../../tests/web-pc/regress/RG-0231-receive-public-map-point-at-sent-time.spec.ts) | [57b82eee-318a-48b4-a91d-315a532d0b2a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=57b82eee-318a-48b4-a91d-315a532d0b2a) | `065beb95-e4e0-4cba-9702-aa0bff54b643` | 2 | 299 |
| [RG-0232](../../../tests/web-pc/regress/RG-0232-open-point-and-verify-landmark.spec.ts) | [ce0dadf7-49d0-493b-959a-cf0c69d90906](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ce0dadf7-49d0-493b-959a-cf0c69d90906) | `40b0e109-9d18-4804-b3f0-d940a5abd0ea` | 2 | 300 |

## OFFICE-DIAGRAM-DRAFT

`shared-files/unsent-diagram.ts`, `shared-files/diagram-card.ts`, `shared-files/revisions/55cc9b5c2965f744/file.ts`. Убрать целевую форму или подставить карточку другого типа — отказ. Восстановить точный тип диаграммы, её черновик/отправку и видимый caption или входящий card по кейсу. Требуется редактор/Диск.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0119,RG-0120,RG-0121,RG-0293 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0119](../../../tests/web-pc/regress/RG-0119-default-diagram-name.spec.ts) | [b5c8b16f-cbfa-4899-a3c4-c2a3a9adf317](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b5c8b16f-cbfa-4899-a3c4-c2a3a9adf317) | `eca29648-7242-40a1-924e-70a6ca6460ae` | 1 | 164 |
| [RG-0120](../../../tests/web-pc/regress/RG-0120-create-diagram-draft.spec.ts) | [43dd1cb4-6d68-4eec-863b-ffc355eb5de1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=43dd1cb4-6d68-4eec-863b-ffc355eb5de1) | `523e5d43-f4e6-4ee2-810f-21e09f0b8109` | 1 | 165 |
| [RG-0121](../../../tests/web-pc/regress/RG-0121-send-diagram-caption.spec.ts) | [7be83aad-048e-4cdf-ae29-c78884d7941e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7be83aad-048e-4cdf-ae29-c78884d7941e) | `0832d569-01e4-4f9b-82bf-e9c0e03dbd59` | 1 | 166 |
| [RG-0293](../../../tests/web-pc/regress/RG-0293-receive-diagram-card.spec.ts) | [f712c929-ce33-4aea-9a91-3598e16eda28](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f712c929-ce33-4aea-9a91-3598e16eda28) | `09f1478c-f5dd-4d1b-b5b6-703c6ce6dd14` | 2 | 367 |

## OFFICE-SHEET

`collaborative-documents/owned-office-file.ts` `withCollaborativeFile`, `collaborative-documents/{collaborative-file,office-card}.ts` `openCard`, `collaborative-documents/revisions/90f2cfeac29c0885/office-workspace.ts` `workspace`/`selectB2`/`expectFormulaValue`, `shared-files/sheet-draft.ts`. Пустой или чужой popup/чужая ячейка, одноимённый файл другой вкладки и подпись только в скрытом DOM отклоняются. Вернуть точную форму, card, edited B2 или черновик по UUID, независимо подтвердить у владельца/подписчика. Нужны Диск/редактор.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/office-failure-evidence.test.ts](../../../automation/checks/office-failure-evidence.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0123,RG-0124,RG-0125,RG-0126,RG-0130,RG-0131,RG-0243 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0123](../../../tests/web-pc/regress/RG-0123-remove-sheet-keep-draft.spec.ts) | [c68f58ff-d52c-4cba-b82c-bda8c6aa0871](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c68f58ff-d52c-4cba-b82c-bda8c6aa0871) | `dcc26fa8-f2dd-4745-b9f6-e263b37bddd3` | 1 | 168 |
| [RG-0124](../../../tests/web-pc/regress/RG-0124-create-spreadsheet-draft.spec.ts) | [bcb903dc-c06e-4a57-85d0-a044c88bac4a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=bcb903dc-c06e-4a57-85d0-a044c88bac4a) | `800ae797-d37a-4cfb-9e98-06076c669343` | 1 | 169 |
| [RG-0125](../../../tests/web-pc/regress/RG-0125-send-spreadsheet-caption.spec.ts) | [e7e85119-8cac-4e66-8bdf-ce0350885085](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e7e85119-8cac-4e66-8bdf-ce0350885085) | `5c9db801-4ebc-4809-bb5b-bf891520caba` | 1 | 170 |
| [RG-0126](../../../tests/web-pc/regress/RG-0126-subscriber-opens-spreadsheet.spec.ts) | [a2849de3-2b82-4942-ab28-f62797aaf478](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a2849de3-2b82-4942-ab28-f62797aaf478) | `2723a021-bd3b-4d54-ac48-af0a4541930a` | 2 | 172 |
| [RG-0130](../../../tests/web-pc/regress/RG-0130-receive-spreadsheet-card.spec.ts) | [66ff5963-bc7c-4d8f-aa95-8f0f3ff4b10b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=66ff5963-bc7c-4d8f-aa95-8f0f3ff4b10b) | `53cff93a-190f-4198-b3e3-102a135b4170` | 2 | 171 |
| [RG-0131](../../../tests/web-pc/regress/RG-0131-shared-sheet-b2-persists-for-owner.spec.ts) | [6153469d-63ee-49d2-8adb-4182358a159c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6153469d-63ee-49d2-8adb-4182358a159c) | `0804f93a-a792-4cc0-8131-b273bc996b26` | 2 | 173 |
| [RG-0243](../../../tests/web-pc/regress/RG-0243-default-sheet-name.spec.ts) | [9cba7ea8-7e03-41b3-82dc-3accd24a76c6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9cba7ea8-7e03-41b3-82dc-3accd24a76c6) | `6eebbcba-70f3-4fea-9aec-2aebd94bf081` | 1 | 309 |

## OFFICE-PRESENTATION

Активные `collaborative-documents/{owned-office-file,collaborative-file,office-card}.ts`, `collaborative-documents/revisions/90f2cfeac29c0885/office-workspace.ts` и `generated-name.ts` по спискам импортов. Отсутствующие форма/контрол, видимость только чужой карточки или неправильное имя/режим — отказ. Восстановить и проверить именно презентацию, приёмный popup и предназначенный режим.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/office-failure-evidence.test.ts](../../../automation/checks/office-failure-evidence.test.ts).

Продуктовая команда — `./run-tests --ids RG-0127,RG-0128,RG-0129,RG-0132,RG-0133 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0127](../../../tests/web-pc/regress/RG-0127-default-collaborative-presentation-name.spec.ts) | [59a2d5f4-389b-496a-963b-37d49508fece](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=59a2d5f4-389b-496a-963b-37d49508fece) | `10fd86b0-8231-4160-995e-a150607c6f85` | 1 | 174 |
| [RG-0128](../../../tests/web-pc/regress/RG-0128-create-presentation-draft.spec.ts) | [5e01f1a0-f002-4696-94b4-514e573f89cc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5e01f1a0-f002-4696-94b4-514e573f89cc) | `7ba5ad6e-82c9-4225-b419-a50de2675baa` | 1 | 175 |
| [RG-0129](../../../tests/web-pc/regress/RG-0129-send-presentation-caption.spec.ts) | [e3fd55b0-5911-41c8-9b17-4265721dca91](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e3fd55b0-5911-41c8-9b17-4265721dca91) | `2252828d-4e84-4e7f-adb7-8f76f824c9c4` | 1 | 176 |
| [RG-0132](../../../tests/web-pc/regress/RG-0132-receive-presentation-card.spec.ts) | [2f1da9b3-b906-4c8f-8096-06719957b150](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2f1da9b3-b906-4c8f-8096-06719957b150) | `6fc03169-0784-4440-a353-e648fb1dc0d8` | 2 | 177 |
| [RG-0133](../../../tests/web-pc/regress/RG-0133-subscriber-opens-presentation.spec.ts) | [af8ef833-5dc0-4084-b441-9089dca32888](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=af8ef833-5dc0-4084-b441-9089dca32888) | `3e32138d-c6e3-49c4-9c22-5166bb9ea1db` | 2 | 178 |

## OFFICE-WORD-DRAFT

`chat-events/revisions/e79c3f102ba6a204/word-file.ts`, `generated-name.ts`, `collaborative-documents/collaborative-file.ts`. Убрать текущую форму/видимую иконку DOCX или положить чужую карточку — отказ. Восстановить точные имя/иконку, сохранение или caption/приём той же карточки по UUID. Нужны чат и Диск.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts) — иконка текстового документа. [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0237,RG-0238,RG-0239,RG-0240 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0237](../../../tests/web-pc/regress/RG-0237-default-doc-name.spec.ts) | [75bc788e-b161-442f-840b-0adf4d4bb895](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=75bc788e-b161-442f-840b-0adf4d4bb895) | `c3a66b5e-ee9b-4897-a495-50bdf5213eb6` | 1 | 308 |
| [RG-0238](../../../tests/web-pc/regress/RG-0238-create-word-draft.spec.ts) | [b6eebe86-ae67-4940-8361-2c8d6debdad3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b6eebe86-ae67-4940-8361-2c8d6debdad3) | `82d1ff0c-2886-4c48-be0c-6083bdf3c2ee` | 1 | 361 |
| [RG-0239](../../../tests/web-pc/regress/RG-0239-send-word-caption.spec.ts) | [20270cf7-9112-47cd-97b1-d19386d9c692](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=20270cf7-9112-47cd-97b1-d19386d9c692) | `eb3fb9b7-7476-464c-a2ef-fd8d61ab5865` | 1 | 362 |
| [RG-0240](../../../tests/web-pc/regress/RG-0240-receive-word-card.spec.ts) | [81a02c8f-edb8-4dc3-a39c-3b55a0389c3f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=81a02c8f-edb8-4dc3-a39c-3b55a0389c3f) | `add5e525-a0c0-41cd-9a96-781450235d3e` | 2 | 363 |

## CALL-PERSONAL

`calls-and-stickers/call.ts` `withPersonalCall`, `callModal`, `callView`. Требуются П1/П2, выбранный браузер и доступные устройства/медиа. Скрытый/чужой звонок, отсутствующий start/cancel или неверный peer отклоняются. Вернуть control и подтвердить исходящий/входящий звонок у соответствующих ролей и прекращение после отмены.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts) — инфраструктура ролей, продуктовый контракт новый.

Продуктовая команда — `./run-tests --ids SM-0072,SM-0073 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0072](../../../tests/web-pc/smoke/SM-0072-start-outgoing-call.spec.ts) | [742eef6a-ab3e-4da1-8e55-217d29860133](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=742eef6a-ab3e-4da1-8e55-217d29860133) | `30819163-fc6a-44f3-ad3d-7604943a9d79` | 2 | 67 |
| [SM-0073](../../../tests/web-pc/smoke/SM-0073-cancel-ringing-call.spec.ts) | [5d8e8479-fd58-42e3-a917-2dc2564b6350](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5d8e8479-fd58-42e3-a917-2dc2564b6350) | `6fb339bf-f40e-4d24-99ec-8656e19eb856` | 2 | 68 |

## CALL-HISTORY

`call-history/owned-history-call.ts` `withHistoryCall` и `conferences/history.ts` `withSelectedHistory`. Искать именно свежую запись собственного вызова с верным направлением/П2, сохранить режим выбора, подтверждение или отмену удаления. Отсутствие целевой записи при наличии старой/чужой должно отклоняться. Вернуть точную запись и штатное действие.

Служебные проверки — [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts) только соседний контракт истории.

Продуктовая команда — `./run-tests --ids SM-0092,SM-0093,RG-0069,RG-0070,RG-0075,RG-0076 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0092](../../../tests/web-pc/smoke/SM-0092-recipient-sees-prepared-call.spec.ts) | [edd4228f-25d8-4916-8b68-c68ba693da41](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=edd4228f-25d8-4916-8b68-c68ba693da41) | `48ef4417-cfaf-4772-8ae9-c30d66fe593d` | 2 | 112 |
| [SM-0093](../../../tests/web-pc/smoke/SM-0093-caller-sees-outgoing-call.spec.ts) | [187d0161-058f-4cd9-85e7-89562930dc3d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=187d0161-058f-4cd9-85e7-89562930dc3d) | `cc51d0da-a64d-46c2-81dd-dfefcfc854e6` | 2 | 113 |
| [RG-0069](../../../tests/web-pc/regress/RG-0069-select-peer-history.spec.ts) | [8b29875d-ca61-4f13-b1ce-97931a13ce9b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8b29875d-ca61-4f13-b1ce-97931a13ce9b) | `bda22113-7636-4929-8b93-3ed131b135d2` | 2 | 106 |
| [RG-0070](../../../tests/web-pc/regress/RG-0070-cancel-peer-history-removal.spec.ts) | [40c4120b-bfe9-4b81-bb96-8c827d8275b4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=40c4120b-bfe9-4b81-bb96-8c827d8275b4) | `c9debe40-b099-4586-93e0-0b883130e515` | 2 | 107 |
| [RG-0075](../../../tests/web-pc/regress/RG-0075-select-call-history-mode.spec.ts) | [a172c178-9085-490b-b1b8-0555375c0454](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a172c178-9085-490b-b1b8-0555375c0454) | `bc299516-32c1-4a71-ab71-10bb91cb2eee` | 2 | 114 |
| [RG-0076](../../../tests/web-pc/regress/RG-0076-confirm-selected-history-removal.spec.ts) | [197f8409-6516-4dd6-aeae-7f0cac94f55b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=197f8409-6516-4dd6-aeae-7f0cac94f55b) | `9bdab0b6-2342-4c4c-b516-312efaf6202a` | 2 | 115 |

## Общий медиаворкер

RG-0066–RG-0068, RG-0118, RG-0136, RG-0137 и RG-0140–RG-0142 подключают тестовые устройства через opt-in worker fixture. Playwright выбирает движок, канал и исполняемый файл из проекта. Chromium получает аргумент тестовых устройств поверх аргументов проекта. Firefox получает настройки тестовых устройств и разрешения захвата поверх prefs проекта. WebKit использует штатный захват с разрешениями на origin. Общий `confirmDevices` проверяет точный набор живых треков и останавливает их, включая потоки, пришедшие после тайм-аута. П1, П2 и П3 сохраняют свои контексты. [Фикстура медиаворкера](../../../tests/web-pc/fixtures/calls-and-stickers/media-test.ts), [проверка устройств](../../../tests/web-pc/fixtures/calls-and-stickers/media-devices.ts).

Без явного включения служебный набор показывает пять пропущенных проверок медиаворкера. В изолированном Linux-рантайме без физических устройств команда `R7_TEST_MEDIA_WORKER=1 R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/cross-browser-media-worker.test.ts --test-name-pattern MEDIA-ROUTING` проверяет фактический запуск воркера, наследование параметров проекта, независимость трёх контекстов, отказ захвата на небезопасном origin, восстановление и остановку обычных и поздних треков. Отдельный синтетический проект Chrome проверяет передачу явного `executablePath`. [Контракт медиаворкера](../../../automation/checks/cross-browser-media-worker.test.ts).

В 36 продуктовых парах этой партии сохраняется `not-run`. После подтверждения готовности аккаунтов используется продуктовая команда `./run-tests --ids RG-0066,RG-0067,RG-0068,RG-0118,RG-0136,RG-0137,RG-0140,RG-0141,RG-0142 --browsers all --local`.

## CALL-HAND

`conferences/revisions/c31b6507b8b801bc/session.ts` `withMeeting`, `conferences/revisions/b1299149e622a7a4/hand.ts`. Медиавход `calls-and-stickers/revisions/5aeb9f5a37916415/group-call.ts`. Не принять отсутствие панели за опущенную руку или значок другого участника за поднятую. Убрать целевой контроль/удалённый tile, затем вернуть и подтвердить поднятие и опускание в требуемых независимых контекстах.

Служебные проверки — [общий медиаворкер](#общий-медиаворкер) и [контексты аккаунтов](../../../automation/checks/cross-browser-accounts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0066,RG-0067,RG-0068 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0066](../../../tests/web-pc/regress/RG-0066-hand-visible-to-attendee.spec.ts) | [57822aa4-6b29-4bb1-add1-6c23045879b1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=57822aa4-6b29-4bb1-add1-6c23045879b1) | `44caac87-2943-43cb-b8cf-3116c020198a` | 3 | 103 |
| [RG-0067](../../../tests/web-pc/regress/RG-0067-compare-hand-across-roles.spec.ts) | [9a89ea0f-31ec-4f2f-92d1-119df83f1c61](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9a89ea0f-31ec-4f2f-92d1-119df83f1c61) | `30cda174-2881-4742-a62f-0dba3175b392` | 3 | 104 |
| [RG-0068](../../../tests/web-pc/regress/RG-0068-lower-hand-for-attendee.spec.ts) | [f6adf439-80ca-442f-ac71-6ef2053fd579](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f6adf439-80ca-442f-ac71-6ef2053fd579) | `46bba1f7-d940-4295-a16d-ea7b300b6d83` | 3 | 105 |

## CALL-VIDEO

`calls-and-stickers/revisions/5aeb9f5a37916415/group-call.ts` `confirmDevices`/`connectGroup`, `conferences/revisions/c31b6507b8b801bc/session.ts` `prepareMedia`/`remoteVideo`. Нужно настоящее разрешение устройств/доступный поток, точно идентифицируемый П2 и его видимое состояние на принимающей стороне. Если peer/video не появился до переключения или исчез весь grid, отрицательный контракт отвергается. Восстановить подключение, наблюдать исходный поток и требуемое изменение.

Служебные проверки — [общий медиаворкер](#общий-медиаворкер) и [контексты аккаунтов](../../../automation/checks/cross-browser-accounts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0118,RG-0136 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0118](../../../tests/web-pc/regress/RG-0118-hide-muted-member.spec.ts) | [3c53d1f8-2336-4bd4-9446-5f4f49317eb7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3c53d1f8-2336-4bd4-9446-5f4f49317eb7) | `a91193af-d42d-46ae-828c-8dea17c76b85` | 2 | 183 |
| [RG-0136](../../../tests/web-pc/regress/RG-0136-show-muted-member.spec.ts) | [358ebb2b-e054-4cda-8625-79f5a00be555](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=358ebb2b-e054-4cda-8625-79f5a00be555) | `ab754c94-53d3-4d19-ae0b-8316ece4105c` | 2 | 182 |

## CALL-REACTIONS

Активна ревизия `27cdda669d13b44b/group-call.ts`, `calls-and-stickers/call-reactions.ts` `observeCallReactionAttempt`, `group-reactions/revisions/a27092d9f5b9bdbf/details.ts`. При отсутствующем control или palette в чужом меню отклонить. Восстановить отправку реакции и получение у П2, затем проверить реально отключённое действие, раздельность call/chat perms и неизменное счётное состояние по UUID.

Служебные проверки — [общий медиаворкер](#общий-медиаворкер) для четырёх кейсов партии, [условия реакций](../../../automation/checks/assertion-contracts.test.ts), [сохранённые разрешения](../../../automation/checks/saved-reaction-permissions.test.ts).

Продуктовая команда — `./run-tests --ids RG-0137,RG-0138,RG-0139,RG-0140,RG-0141,RG-0142 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0137](../../../tests/web-pc/regress/RG-0137-chat-reaction-when-call-disabled.spec.ts) | [11fb0b24-f508-4f81-97f2-9cb81c6ce9c7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=11fb0b24-f508-4f81-97f2-9cb81c6ce9c7) | `4bab4d41-15a5-433e-af84-8c67fb63424c` | 2 | 185 |
| [RG-0138](../../../tests/web-pc/regress/RG-0138-count-message-reactions.spec.ts) | [13ec626a-1702-4aa9-8b38-7dcb17197ba2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=13ec626a-1702-4aa9-8b38-7dcb17197ba2) | `71afadb2-5cd8-48aa-aa8f-f291dd87719d` | 2 | 186 |
| [RG-0139](../../../tests/web-pc/regress/RG-0139-filter-reaction-authors.spec.ts) | [5185be9e-d731-424e-ba7d-7f2a5911cddf](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5185be9e-d731-424e-ba7d-7f2a5911cddf) | `05d3b43b-d16c-4c47-83f2-2fe120b10f00` | 2 | 187 |
| [RG-0140](../../../tests/web-pc/regress/RG-0140-chat-reaction-prohibited.spec.ts) | [5bc4cce3-50a5-4843-8f83-379105813f67](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5bc4cce3-50a5-4843-8f83-379105813f67) | `91a6bb7c-2263-4ace-b9f0-bd9ebfe124b5` | 2 | 188 |
| [RG-0141](../../../tests/web-pc/regress/RG-0141-call-reaction-when-chat-disabled.spec.ts) | [1967995d-6f3f-4596-b525-27a232846431](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1967995d-6f3f-4596-b525-27a232846431) | `915601ce-44f0-4dab-af85-c9ee73feea9d` | 2 | 184 |
| [RG-0142](../../../tests/web-pc/regress/RG-0142-call-reaction-prohibited.spec.ts) | [6dce1714-68ff-4b07-bc63-3f96f8fdcb4a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6dce1714-68ff-4b07-bc63-3f96f8fdcb4a) | `f6cdff14-9de4-4e6c-a7d4-25caf14ef299` | 2 | 189 |

## PARTICIPANTS-ACCESS

`group-permissions/revisions/363307cce397a7b7/access-with-rendered-message.ts` `withInvitation`, `group-permissions/group-access.ts` `withThree`. Девять вызовов этой ревизии работают в ветке `verifyClipboard: false`. Не принимать отсутствие всей истории/модалки за отказ доступа. Исходное сообщение подтверждено у владельца, правильная заявка и просмотр проверяются у П3. Убрать точную заявку/контрольное сообщение либо открыть историю при запрете — отрицательный контроль. Восстановить исходное сообщение и корректный результат каждого статуса.

Служебные проверки — [automation/checks/expired-history-access.test.ts](../../../automation/checks/expired-history-access.test.ts) — соседняя защита от ложного отсутствия. [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0116,RG-0154,RG-0155,RG-0156,RG-0157,RG-0170,RG-0171,RG-0172,RG-0173 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0116](../../../tests/web-pc/smoke/SM-0116-member-after-direct-join.spec.ts) | [5231d4b3-2bac-4c43-a047-9ba91d2ad590](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5231d4b3-2bac-4c43-a047-9ba91d2ad590) | `f1f38605-cb91-4205-aa7c-cae640e0b18d` | 3 | 226 |
| [RG-0154](../../../tests/web-pc/regress/RG-0154-reopen-existing-membership-link.spec.ts) | [14ef7a71-24ac-4f0a-aa46-decc393f6b85](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=14ef7a71-24ac-4f0a-aa46-decc393f6b85) | `f34aee69-37df-426e-a81a-72a8956ed69e` | 3 | 219 |
| [RG-0155](../../../tests/web-pc/regress/RG-0155-pending-guest-cannot-read.spec.ts) | [6f2cc077-f322-4550-bf33-97fefebc2266](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6f2cc077-f322-4550-bf33-97fefebc2266) | `118ab322-ab86-4a51-a036-131f17cad239` | 3 | 220 |
| [RG-0156](../../../tests/web-pc/regress/RG-0156-approved-guest-can-read.spec.ts) | [15890c99-0aff-445e-a5e9-bf872abf7dcf](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=15890c99-0aff-445e-a5e9-bf872abf7dcf) | `d05d1c64-179b-430b-92d4-9e04ddb8f127` | 3 | 221 |
| [RG-0157](../../../tests/web-pc/regress/RG-0157-rejected-guest-cannot-read.spec.ts) | [0d93fbef-e070-44ad-80af-665e8664fd2f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0d93fbef-e070-44ad-80af-665e8664fd2f) | `6f309b21-e050-4e44-9c97-81612382c868` | 3 | 222 |
| [RG-0170](../../../tests/web-pc/regress/RG-0170-repeat-link-keeps-single-member.spec.ts) | [7d9cdcbe-7271-4990-bba4-5b7e1bc97777](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7d9cdcbe-7271-4990-bba4-5b7e1bc97777) | `b2739d62-8471-47bc-b408-a4678c7bb45a` | 3 | 227 |
| [RG-0171](../../../tests/web-pc/regress/RG-0171-pending-request-keeps-two-members.spec.ts) | [671c25ba-0496-4722-944c-9144a9587e25](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=671c25ba-0496-4722-944c-9144a9587e25) | `2d245a48-a4bd-4786-9290-5f91ae868cc7` | 3 | 267 |
| [RG-0172](../../../tests/web-pc/regress/RG-0172-approved-request-adds-third.spec.ts) | [425a9fac-e104-442f-a668-c199c8df9d62](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=425a9fac-e104-442f-a668-c199c8df9d62) | `b96346dd-84f4-4488-8078-e7728e02c3d0` | 3 | 228 |
| [RG-0173](../../../tests/web-pc/regress/RG-0173-denied-request-keeps-two-members.spec.ts) | [592df2d9-9c58-4525-8829-ab8dd3e03a9a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=592df2d9-9c58-4525-8829-ab8dd3e03a9a) | `f6269070-33c4-4f7f-9ca7-be377e4d7015` | 3 | 229 |

## PARTICIPANTS-EXPIRY

`group-links/expiry-state.ts`, активная `group-links/revisions/5e2f0f3f2ad17695/link.ts` и `group-links/expired-access.ts` `expectPrivateHistoryHidden`. Нужен ранее созданный собственный линк с естественно достигнутым expiry, П3 и независимое доказательство контрольного текста. Предложить отрицательный контроль «нет названия группы, но приватный контрольный текст доступен». Восстановить точный отказ в доступе и проверить отсутствие старого сообщения в доступном интерфейсе. Ожидающая попытка остаётся незавершённой до истечения срока.

Служебные проверки — [automation/checks/expired-history-access.test.ts](../../../automation/checks/expired-history-access.test.ts), [automation/checks/expiry-queue.test.ts](../../../automation/checks/expiry-queue.test.ts), [automation/checks/runner-preparation.test.ts](../../../automation/checks/runner-preparation.test.ts).

Продуктовая команда — `./run-tests --ids RG-0179 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0179](../../../tests/web-pc/regress/RG-0179-expired-invite-rejects-third.spec.ts) | [64612c63-6e2f-4b10-8223-67c952e117df](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=64612c63-6e2f-4b10-8223-67c952e117df) | `29ea8d07-1d91-40b2-a324-484c237de1aa` | 3 | 238 |

## DOM-NAV

Inline локаторы основных разделов/диалогов. Независимые видимые заголовки и ожидаемый route. Удалить целевой tab/action либо показать скрытый/чужой panel — reject. Вернуть штатную навигацию и ожидаемый UI. Для SM-0007 отдельно проверить наблюдавшийся исторически скрытый dialer и запись актуальной причины, если повторится.

Служебные проверки — [dom-navigation-contracts.test.ts](../../../automation/checks/dom-navigation-contracts.test.ts) через исходные зарегистрированные specs и отдельный stock Playwright config. Явный opt-in `R7_TEST_DOM_NAVIGATION=1 R7_NO_DOTENV=1 bun --no-env-file test ./automation/checks/dom-navigation-contracts.test.ts` исполняет все четыре профиля. Без opt-in 200 проверок пропускаются и не подтверждают переносимость.

Приняты 200 контрактов: 36 положительных, 148 ожидаемых отказов сценария и 16 отказов обвязки при неправильной причине или сбое renderer. Каталог7/typecheck/lint прошли. Независимые spec/code-review после fix1 закрыли четыре Important, полный source patch `6ffa2e9a…`. Подробности и полные ревью — [reviews.md](reviews.md). В SM-0001/2/3 проверяются точные pathname, сообщения привязаны к области переписки, меню — к sidebar, SM-0007 требует десять различных видимых цифровых контролов, SM-0008 — исчезновение исходного окна и содержимого. SM-0005/6/9 прошли контракты без изменения исходников.

Все 36 продуктовых пар ещё требуют прогона принятой сборки. В отдельном наблюдении Chrome у П1 dialer отключён; скрытая разметка подтверждает селектор, но не прохождение сценария. Ранний SM-0001 на2c не закрывает усиленный критерий. [Частичная приёмка](acceptance.md).

Продуктовая команда — `./run-tests --ids SM-0001,SM-0002,SM-0003,SM-0004,SM-0005,SM-0006,SM-0007,SM-0008,SM-0009 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0001](../../../tests/web-pc/smoke/SM-0001-chats-section.spec.ts) | [c18e4459-eef6-4bda-9a36-45f30e7ee27c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c18e4459-eef6-4bda-9a36-45f30e7ee27c) | `643476e7-c2cf-454b-bd56-4aaf6e719727` | 1 | 14 |
| [SM-0002](../../../tests/web-pc/smoke/SM-0002-calls-section.spec.ts) | [47621ced-93f7-4604-bceb-e56207b1282f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=47621ced-93f7-4604-bceb-e56207b1282f) | `9284e938-e9c2-44c9-863a-56d39882e4a1` | 1 | 15 |
| [SM-0003](../../../tests/web-pc/smoke/SM-0003-contacts-section.spec.ts) | [31aad843-ee62-4b00-a49a-a76d7c82103a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=31aad843-ee62-4b00-a49a-a76d7c82103a) | `ec5f269a-b113-4376-9fea-bd36ad76151f` | 1 | 16 |
| [SM-0004](../../../tests/web-pc/smoke/SM-0004-sidebar-toggle.spec.ts) | [b51e593b-fb61-42d2-9afa-cb9255d3650b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b51e593b-fb61-42d2-9afa-cb9255d3650b) | `796abebd-3cb9-43c7-8499-31f6d9d19f84` | 1 | 17 |
| [SM-0005](../../../tests/web-pc/smoke/SM-0005-logo-navigation.spec.ts) | [6434dda9-2c4f-495b-a205-92d9ad225a47](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6434dda9-2c4f-495b-a205-92d9ad225a47) | `c24edeae-ff32-430f-8cb1-4c43bde3f6e5` | 1 | 18 |
| [SM-0006](../../../tests/web-pc/smoke/SM-0006-search-input.spec.ts) | [24bcd3bb-b4cc-4cf7-8a87-d9d8e087a6f7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=24bcd3bb-b4cc-4cf7-8a87-d9d8e087a6f7) | `52c33c16-015d-4247-861d-81d0e9d86254` | 1 | 19 |
| [SM-0007](../../../tests/web-pc/smoke/SM-0007-dialer-panel.spec.ts) | [ebafcf82-2a76-4ad5-95a5-2bf2e9bf9338](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ebafcf82-2a76-4ad5-95a5-2bf2e9bf9338) | `5c6cac5b-1a23-49e4-a009-24b11479e728` | 1 | 20 |
| [SM-0008](../../../tests/web-pc/smoke/SM-0008-group-creation-window.spec.ts) | [48b123e4-f49e-498c-9090-c4f9007c22e6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=48b123e4-f49e-498c-9090-c4f9007c22e6) | `1d054b68-4267-465d-80d6-73f79cba3748` | 1 | 21 |
| [SM-0009](../../../tests/web-pc/smoke/SM-0009-applications-menu.spec.ts) | [74f8f730-8d8f-4195-ab6a-57a4c931816f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=74f8f730-8d8f-4195-ab6a-57a4c931816f) | `661b8a75-65e7-42e8-ac07-ddb5bcfc0ca4` | 1 | 22 |

## DOM-PROFILE

`profile-settings/current-user-profile.ts`, `profile-settings/profile.ts`, `favorites-and-menu.ts`. Скрытые/чужие сведения и неверный status/avatar/audio tab должны отвергаться. Вернуть контроль нужного пользователя и проверить видимые свойства, выбранное значение и возврат исходного профиля.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0010,SM-0029,SM-0032,SM-0100,RG-0114,RG-0115,RG-0116,RG-0117 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0010](../../../tests/web-pc/smoke/SM-0010-user-information.spec.ts) | [c93f9435-ce95-453d-a36d-f7a4b8c03ffb](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c93f9435-ce95-453d-a36d-f7a4b8c03ffb) | `c9eb49f1-c821-4f13-ac99-982a6a9d8f76` | 1 | 23 |
| [SM-0029](../../../tests/web-pc/smoke/SM-0029-profile-settings-window.spec.ts) | [30630cad-f224-430c-8853-8eb414ae1955](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=30630cad-f224-430c-8853-8eb414ae1955) | `5c070276-bddc-49d5-9cf0-a8482652ea50` | 1 | 24 |
| [SM-0032](../../../tests/web-pc/smoke/SM-0032-do-not-disturb.spec.ts) | [80d09c7b-0851-49b5-878f-39d241f4fd52](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=80d09c7b-0851-49b5-878f-39d241f4fd52) | `3939562b-7777-4e15-9a5a-53621acc2cd9` | 1 | 27 |
| [SM-0100](../../../tests/web-pc/smoke/SM-0100-audio-video-tab.spec.ts) | [05e259e0-8f1a-42a4-8498-b7d08cce9400](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=05e259e0-8f1a-42a4-8498-b7d08cce9400) | `a82fac94-eca5-4ff2-9aa1-445dc09ee245` | 1 | 159 |
| [RG-0114](../../../tests/web-pc/regress/RG-0114-edit-profile-description.spec.ts) | [f8011d14-17ef-45c8-813d-c9100702cb94](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f8011d14-17ef-45c8-813d-c9100702cb94) | `b9d949ba-f521-4f81-95f3-399f9750f96f` | 1 | 160 |
| [RG-0115](../../../tests/web-pc/regress/RG-0115-custom-status-options.spec.ts) | [a5e9eebd-b2cc-4b0d-8747-1c571194fa62](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a5e9eebd-b2cc-4b0d-8747-1c571194fa62) | `faf7a219-fe2d-4f95-abcb-c8c91df724a4` | 1 | 161 |
| [RG-0116](../../../tests/web-pc/regress/RG-0116-open-custom-status.spec.ts) | [9dfffb4f-d512-430e-98f4-c22cddb122a1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9dfffb4f-d512-430e-98f4-c22cddb122a1) | `474455de-3943-4ffb-9d39-96a2dfe38d6d` | 1 | 162 |
| [RG-0117](../../../tests/web-pc/regress/RG-0117-select-vacation-status.spec.ts) | [c8da2658-a4d4-4fb3-9132-8e063ba079cd](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c8da2658-a4d4-4fb3-9132-8e063ba079cd) | `585ac7da-1410-4fdd-857e-ad734537fb78` | 1 | 163 |

## DOM-APPEARANCE

`contact-search/profile-settings.ts`, `contact-search/rendered-appearance.ts`, `contact-search/background-preview.ts`. Ложный активный preview, неправильное значение после закрытия/возврата, чужая строка профиля. После восстановления проверить выбранный sample, повторное открытие и сохранённое значение.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts), смежный контроль отображённого свойства.

Продуктовая команда — `./run-tests --ids RG-0059,RG-0060,RG-0061,RG-0062,RG-0063,RG-0064,RG-0065,RG-0088,RG-0089 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0059](../../../tests/web-pc/regress/RG-0059-available-interface-themes.spec.ts) | [d42ad0f5-b37c-4449-ae03-3ef8ae184a96](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d42ad0f5-b37c-4449-ae03-3ef8ae184a96) | `280af6e4-93fe-4d53-b1c7-a38b0b970616` | 1 | 96 |
| [RG-0060](../../../tests/web-pc/regress/RG-0060-light-theme-preview.spec.ts) | [22a56491-6e2d-4f4b-865e-40cb65ea33e4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=22a56491-6e2d-4f4b-865e-40cb65ea33e4) | `c7060dae-f8e1-4cf5-b74a-c818e95ed6d2` | 1 | 97 |
| [RG-0061](../../../tests/web-pc/regress/RG-0061-dark-theme-preview.spec.ts) | [630141c1-89d6-47ad-bbb5-4f37793b8393](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=630141c1-89d6-47ad-bbb5-4f37793b8393) | `6e2c1a62-bb2d-4d0c-b7e5-0b74a771d7e6` | 1 | 98 |
| [RG-0062](../../../tests/web-pc/regress/RG-0062-privacy-security-tab.spec.ts) | [a421ca3b-d7fb-4ff4-a2b8-2697b969312e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a421ca3b-d7fb-4ff4-a2b8-2697b969312e) | `156f08b7-56fa-4e5f-a7bd-6d3d5191baff` | 1 | 99 |
| [RG-0063](../../../tests/web-pc/regress/RG-0063-cancel-settings-to-contacts.spec.ts) | [0788a8be-fa3d-4c81-aad6-9352f29aaf5f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0788a8be-fa3d-4c81-aad6-9352f29aaf5f) | `8eaad608-2c61-47b5-8c69-77a1337a5273` | 1 | 100 |
| [RG-0064](../../../tests/web-pc/regress/RG-0064-open-localization-tab.spec.ts) | [ce687ff1-d494-4665-a9a1-d0086375dc20](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ce687ff1-d494-4665-a9a1-d0086375dc20) | `3e296f79-c6c3-4562-b290-c319c23c41d4` | 1 | 101 |
| [RG-0065](../../../tests/web-pc/regress/RG-0065-persist-profile-about-name.spec.ts) | [535fd8d0-58a5-4596-9f30-4413e6869ec6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=535fd8d0-58a5-4596-9f30-4413e6869ec6) | `d855fb74-d973-4d1b-9c37-bfcc4df0ff9f` | 1 | 102 |
| [RG-0088](../../../tests/web-pc/regress/RG-0088-alternate-background-preview.spec.ts) | [131212d5-ea6c-4090-b00c-8729c2f6e7fc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=131212d5-ea6c-4090-b00c-8729c2f6e7fc) | `9e59db50-101f-4352-ab00-ef577ceb8dbb` | 1 | 127 |
| [RG-0089](../../../tests/web-pc/regress/RG-0089-restore-initial-background.spec.ts) | [5033eb80-7c9d-43b2-b16a-c50f70c966be](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5033eb80-7c9d-43b2-b16a-c50f70c966be) | `a1f1bc4f-d9f2-4eaa-8e4f-cc41d0811ef5` | 1 | 128 |

## DOM-FAVORITE-SMOKE

`favorites-and-menu.ts` `openFavorites`, `visibleOwnNote`, `enterNote`, `removeOwnNote`. Только старая/чужая нота или соседняя область поиска отвергается. Вернуть точную собственную заметку и действие, сохранить scope локального/глобального поиска.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts), смежный контроль точного текста.

Продуктовая команда — `./run-tests --ids SM-0030,SM-0033,SM-0034,SM-0035,SM-0049 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0030](../../../tests/web-pc/smoke/SM-0030-favorites-note.spec.ts) | [ef884441-2528-4284-a995-ff26ea8934b8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ef884441-2528-4284-a995-ff26ea8934b8) | `9326f90e-2299-4455-8904-9e37916464e0` | 1 | 25 |
| [SM-0033](../../../tests/web-pc/smoke/SM-0033-favorites-information.spec.ts) | [cb51e840-6e53-4058-9639-aed79be53f11](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cb51e840-6e53-4058-9639-aed79be53f11) | `eace8b13-e651-41d4-9473-f89b0290329b` | 1 | 28 |
| [SM-0034](../../../tests/web-pc/smoke/SM-0034-favorites-global-search.spec.ts) | [98f1a697-97a8-4992-bd5f-b78620a6ecf9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=98f1a697-97a8-4992-bd5f-b78620a6ecf9) | `bed9369d-9291-4359-9d58-9536ddf144e2` | 1 | 29 |
| [SM-0035](../../../tests/web-pc/smoke/SM-0035-favorites-search.spec.ts) | [c30b7e8d-358b-47ec-843f-e77a3a7eee3c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c30b7e8d-358b-47ec-843f-e77a3a7eee3c) | `39137695-ce3d-4245-b06b-fb89e3b565d5` | 1 | 30 |
| [SM-0049](../../../tests/web-pc/smoke/SM-0049-open-favorites.spec.ts) | [4b18b73a-ae11-4cad-9d95-7e3f3de37c81](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4b18b73a-ae11-4cad-9d95-7e3f3de37c81) | `dbee0277-2390-4fe5-be03-083012573ced` | 1 | 44 |

## DOM-CHANNEL-WIZARD

`chat-dialogs/channel-wizard.ts`, `call-history/group-channel-form.ts`. Убрать точный switch/control или оставить старую форму после переключения — reject. Восстановить target, проверить именно выбранный тип канала/группы, начальные значения, label и права.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), смежный контроль правильного диалога.

Продуктовая команда — `./run-tests --ids SM-0031,SM-0044,SM-0050,SM-0051,RG-0050,RG-0051,RG-0052,RG-0053,RG-0054,RG-0055,RG-0077 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0031](../../../tests/web-pc/smoke/SM-0031-channel-participant-selection.spec.ts) | [bab999c5-d5c0-46e4-b17d-295028128db2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=bab999c5-d5c0-46e4-b17d-295028128db2) | `0324375c-ee01-4829-897d-298846675e8c` | 1 | 26 |
| [SM-0044](../../../tests/web-pc/smoke/SM-0044-default-meeting-name.spec.ts) | [f816dd65-0c03-427d-805e-6ee899eca6f7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f816dd65-0c03-427d-805e-6ee899eca6f7) | `fc1c5da9-ac22-4b22-b2b6-f8d1405faf7e` | 1 | 39 |
| [SM-0050](../../../tests/web-pc/smoke/SM-0050-switch-to-channel.spec.ts) | [90f60ca1-6859-43e4-998b-46fade29f281](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=90f60ca1-6859-43e4-998b-46fade29f281) | `d74b8630-9a78-4700-a336-8f29c5bd6f84` | 1 | 45 |
| [SM-0051](../../../tests/web-pc/smoke/SM-0051-open-channel-permissions.spec.ts) | [ef74f924-6bf1-4c56-83bc-f46a69b5827e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ef74f924-6bf1-4c56-83bc-f46a69b5827e) | `9e1a9447-2238-40e7-bca9-915d1a19242b` | 1 | 46 |
| [RG-0050](../../../tests/web-pc/regress/RG-0050-channel-link-duration-options.spec.ts) | [891c277b-ac4f-43b9-8f7d-6b962fb2d4ce](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=891c277b-ac4f-43b9-8f7d-6b962fb2d4ce) | `f8271bec-2956-4c34-8ad5-33f049eaf3b7` | 1 | 69 |
| [RG-0051](../../../tests/web-pc/regress/RG-0051-channel-call-options.spec.ts) | [655f3bf0-82ec-4321-8e08-b104fa907194](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=655f3bf0-82ec-4321-8e08-b104fa907194) | `bb2a090c-3fcc-45a0-9830-48a251a9dad1` | 1 | 70 |
| [RG-0052](../../../tests/web-pc/regress/RG-0052-group-initial-fields.spec.ts) | [8d75d06b-82b7-467d-bb5b-e58974333bc5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8d75d06b-82b7-467d-bb5b-e58974333bc5) | `bf13c48e-a812-485e-83a7-1975e055fcff` | 1 | 71 |
| [RG-0053](../../../tests/web-pc/regress/RG-0053-group-description-counter.spec.ts) | [9e4c5b93-5250-423c-acac-0fc8aee314b9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9e4c5b93-5250-423c-acac-0fc8aee314b9) | `1d9b0e6c-5f31-4429-9de4-15c6bd56289c` | 1 | 72 |
| [RG-0054](../../../tests/web-pc/regress/RG-0054-initial-channel-link-duration.spec.ts) | [b52394bb-ef3c-4c72-96eb-7391bd1b47ad](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b52394bb-ef3c-4c72-96eb-7391bd1b47ad) | `8ddafed7-c584-4ac7-aee1-aefd21e24959` | 1 | 73 |
| [RG-0055](../../../tests/web-pc/regress/RG-0055-channel-permissions.spec.ts) | [3ff4fde0-c44e-4510-a7a0-2d75747ebf26](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3ff4fde0-c44e-4510-a7a0-2d75747ebf26) | `30a2693b-32eb-4294-a805-e1d0620fdff3` | 1 | 74 |
| [RG-0077](../../../tests/web-pc/regress/RG-0077-channel-form-labels.spec.ts) | [5ea88636-96bc-4b72-b245-ae0070091b09](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ea88636-96bc-4b72-b245-ae0070091b09) | `95ffeebf-37da-4504-a142-48d73509bd94` | 1 | 116 |

## DOM-ATTACH-MENU

`attachment-ui.ts`, `chat.ts` `sharedDocumentDialog`, `chat-dialogs/empty-draft.ts`. Убрать пункт или вернуть неверный dialog при наличии старого — reject. Восстановить правильный trigger, проверить форму требуемого типа или её штатную отмену, сохранённую историю и активный чат.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts).

Продуктовая команда — `./run-tests --ids SM-0045,SM-0046,SM-0047,SM-0048,SM-0052,SM-0053,SM-0054,SM-0055,SM-0056,SM-0057,SM-0058,SM-0059,SM-0071 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0045](../../../tests/web-pc/smoke/SM-0045-personal-chat-attachment-menu.spec.ts) | [3554af4e-af19-4bd0-bf16-a4ee4c3d06de](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3554af4e-af19-4bd0-bf16-a4ee4c3d06de) | `1041e479-1c13-4fcd-91a1-f98e114ad4e5` | 1 | 40 |
| [SM-0046](../../../tests/web-pc/smoke/SM-0046-collaborative-submenu.spec.ts) | [37228259-9cfc-4776-ab16-0ff35d606181](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=37228259-9cfc-4776-ab16-0ff35d606181) | `4b2acdff-6fa2-45c4-82da-0c789cd24e47` | 1 | 41 |
| [SM-0047](../../../tests/web-pc/smoke/SM-0047-collaborative-document-form.spec.ts) | [7cd36df6-76b8-443c-8715-7677c1b4a6fe](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7cd36df6-76b8-443c-8715-7677c1b4a6fe) | `f8e48821-2a95-405d-88ce-4ff0ef4fa172` | 1 | 42 |
| [SM-0048](../../../tests/web-pc/smoke/SM-0048-collaborative-spreadsheet-form.spec.ts) | [eaf10091-a299-4d8b-bfb9-a1b48ba7f99a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=eaf10091-a299-4d8b-bfb9-a1b48ba7f99a) | `d508ac78-4994-4964-8017-0801ac96b6d5` | 1 | 43 |
| [SM-0052](../../../tests/web-pc/smoke/SM-0052-close-attachment-menu.spec.ts) | [d1557929-4e30-4ef7-b098-c4506a1d0d67](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d1557929-4e30-4ef7-b098-c4506a1d0d67) | `4aec2fc9-61f8-47c3-9531-2f1e8595d0ca` | 1 | 47 |
| [SM-0053](../../../tests/web-pc/smoke/SM-0053-cancel-document-creation.spec.ts) | [b9cd079a-eded-4041-9a8c-4d1ef4d6d9a6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b9cd079a-eded-4041-9a8c-4d1ef4d6d9a6) | `59723dde-0501-41f7-9a04-cf40bccbe851` | 1 | 48 |
| [SM-0054](../../../tests/web-pc/smoke/SM-0054-cancel-spreadsheet-creation.spec.ts) | [47864f3c-c1ce-4e7b-a464-48f94326bf91](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=47864f3c-c1ce-4e7b-a464-48f94326bf91) | `5657e484-006e-43a8-ab90-6afe3ff0104a` | 1 | 49 |
| [SM-0055](../../../tests/web-pc/smoke/SM-0055-cancel-presentation-creation.spec.ts) | [e42c7fdf-dcd1-444b-bed6-f7185bd94c49](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e42c7fdf-dcd1-444b-bed6-f7185bd94c49) | `50d71ad4-7fcf-4c63-a765-901802820bbf` | 1 | 50 |
| [SM-0056](../../../tests/web-pc/smoke/SM-0056-cancel-diagram-creation.spec.ts) | [06536dc9-10f7-4e63-84eb-7861d2fdb42c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=06536dc9-10f7-4e63-84eb-7861d2fdb42c) | `49e72e55-7713-4c5f-b8d3-e1de605c350f` | 1 | 51 |
| [SM-0057](../../../tests/web-pc/smoke/SM-0057-collaborative-presentation-form.spec.ts) | [9d40c99d-5a0e-4e0f-8693-cdea0bf91452](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9d40c99d-5a0e-4e0f-8693-cdea0bf91452) | `0b70fe9f-7dee-4e62-bb34-3888a204f632` | 1 | 52 |
| [SM-0058](../../../tests/web-pc/smoke/SM-0058-collaborative-diagram-form.spec.ts) | [415118bc-3b79-4fd9-91a9-19d33d2da6c6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=415118bc-3b79-4fd9-91a9-19d33d2da6c6) | `f4c36a05-60e4-4a1a-ad4d-7f3dd87161bd` | 1 | 53 |
| [SM-0059](../../../tests/web-pc/smoke/SM-0059-attachment-map.spec.ts) | [9429dded-7a35-466f-96ac-f5d3f31ac640](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9429dded-7a35-466f-96ac-f5d3f31ac640) | `649cbe39-11eb-4afb-adf4-1bd5b5a9b705` | 1 | 54 |
| [SM-0071](../../../tests/web-pc/smoke/SM-0071-cancel-map.spec.ts) | [5ea33566-e7d8-4166-bb32-011c250d0e7c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ea33566-e7d8-4166-bb32-011c250d0e7c) | `43a324c1-c7b8-4a9e-b144-88318495dfbc` | 1 | 66 |

## DOM-STICKER-PANEL

`message-composer/sticker-panel.ts`, `sticker-picker.ts`, `sticker-catalog.ts`. Существующие мутации чужой коллекции/иконки, пустой список, исчезновение draft. Убрать реальный tab/asset или подменить grid — reject, затем вернуть и проверить требуемый видимый набор и сохранение draft.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0066,SM-0067,SM-0068,SM-0087,SM-0088,SM-0089,SM-0090,RG-0143,RG-0246 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0066](../../../tests/web-pc/smoke/SM-0066-emoji-panel.spec.ts) | [6c69959f-799c-474e-b46d-0f47913727a7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6c69959f-799c-474e-b46d-0f47913727a7) | `d16724eb-1903-4f88-a787-5915c0c3ff72` | 1 | 61 |
| [SM-0067](../../../tests/web-pc/smoke/SM-0067-stickers-tab.spec.ts) | [2b383f21-36e1-4c6b-bde7-c956d4c7cee0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2b383f21-36e1-4c6b-bde7-c956d4c7cee0) | `37d33599-102b-49cb-9495-a3f112b60a51` | 1 | 62 |
| [SM-0068](../../../tests/web-pc/smoke/SM-0068-panda-sticker-set.spec.ts) | [22616d28-0810-4343-803b-a149c6d4a997](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=22616d28-0810-4343-803b-a149c6d4a997) | `536e023e-e5ac-415c-89a9-a20168d6c81f` | 1 | 63 |
| [SM-0087](../../../tests/web-pc/smoke/SM-0087-switch-to-smiles.spec.ts) | [e2a009d5-ff91-485e-9e97-7ab2fae63406](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e2a009d5-ff91-485e-9e97-7ab2fae63406) | `f4139dd3-a7b8-430b-98a7-76fca7945b72` | 1 | 91 |
| [SM-0088](../../../tests/web-pc/smoke/SM-0088-close-smiles.spec.ts) | [17cd6d20-893d-46c0-aa06-aa072cbdb287](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=17cd6d20-893d-46c0-aa06-aa072cbdb287) | `607818e6-764c-42f0-8c85-4685ec33406f` | 1 | 92 |
| [SM-0089](../../../tests/web-pc/smoke/SM-0089-close-stickers.spec.ts) | [c6848f06-77ec-4aab-9530-92699780149a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c6848f06-77ec-4aab-9530-92699780149a) | `1c7ff194-4fe1-4c96-ace8-82755e031157` | 1 | 93 |
| [SM-0090](../../../tests/web-pc/smoke/SM-0090-return-to-monster.spec.ts) | [d91fff09-ddcc-44ed-9f7d-03b25ea7ccf7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d91fff09-ddcc-44ed-9f7d-03b25ea7ccf7) | `73dd7f72-ccfa-4210-916b-0437741247b9` | 1 | 94 |
| [RG-0143](../../../tests/web-pc/regress/RG-0143-preserve-private-draft-after-leaving-stickers.spec.ts) | [04110876-882f-4e1c-bc7f-03d8cf46873a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=04110876-882f-4e1c-bc7f-03d8cf46873a) | `146b68d1-86d8-45bf-8dd8-86d3e9c4f6c8` | 1 | 197 |
| [RG-0246](../../../tests/web-pc/regress/RG-0246-scroll-from-monster-to-panda.spec.ts) | [6bc8ae55-2efa-46db-9f92-8811c44f3a3f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6bc8ae55-2efa-46db-9f92-8811c44f3a3f) | `3ade52df-0c64-4e60-a5aa-9ba3ec95a153` | 1 | 312 |

## DOM-CHANNEL-POST

`channels/published-channel.ts`, `channels/owned-channel.ts`, `channels/visible-message-payload.ts`. Независимые владелец и подписчик. Удаление всего composer/страницы или отсутствие исходного поста не доказывает запрет публикации/комментария. Восстановить правильный канал/пост и подтвердить позитивный путь, разрешённое действие и отказ по UUID.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0074,SM-0075,SM-0076,SM-0101,RG-0056,RG-0057,RG-0058,RG-0134 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0074](../../../tests/web-pc/smoke/SM-0074-subscriber-channel-preview.spec.ts) | [901dddaf-3a81-498d-8e27-08db36bbe256](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=901dddaf-3a81-498d-8e27-08db36bbe256) | `7b00eff0-2088-4c88-a5b9-f9e6ad6bf6ef` | 2 | 76 |
| [SM-0075](../../../tests/web-pc/smoke/SM-0075-subscriber-sees-owner-post.spec.ts) | [524bd3cc-f2b7-4195-a0bc-8676e7dddea2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=524bd3cc-f2b7-4195-a0bc-8676e7dddea2) | `1495ccc8-5f70-48e6-b3ef-f4cf163b19b7` | 2 | 77 |
| [SM-0076](../../../tests/web-pc/smoke/SM-0076-channel-creation-service-message.spec.ts) | [566fe9f0-180a-462f-80b7-309004ed2cb5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=566fe9f0-180a-462f-80b7-309004ed2cb5) | `ebe4fcf7-d340-489d-a858-f62179b9e438` | 2 | 80 |
| [SM-0101](../../../tests/web-pc/smoke/SM-0101-owner-sees-subscriber-comment.spec.ts) | [a7b87264-01ee-4972-8c3d-8e6b99eabb87](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a7b87264-01ee-4972-8c3d-8e6b99eabb87) | `7344c22f-2c35-4b14-b82e-0a1876672a60` | 2 | 179 |
| [RG-0056](../../../tests/web-pc/regress/RG-0056-subscriber-cannot-create-feed-post.spec.ts) | [5d235d07-1b1b-4cef-bc4b-cd34006518c8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5d235d07-1b1b-4cef-bc4b-cd34006518c8) | `2751c22e-7177-4c4e-bf6b-efe746a066d8` | 2 | 75 |
| [RG-0057](../../../tests/web-pc/regress/RG-0057-subscriber-reaction-on-owner-post.spec.ts) | [e7f2409b-a7d8-4932-b9a8-548934759929](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e7f2409b-a7d8-4932-b9a8-548934759929) | `72049493-dd4b-4e5f-9125-0d5d9b4519d3` | 2 | 78 |
| [RG-0058](../../../tests/web-pc/regress/RG-0058-subscriber-can-comment.spec.ts) | [8edab0e7-56c1-46d4-80a1-2f348df3588b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8edab0e7-56c1-46d4-80a1-2f348df3588b) | `3b7903d8-675f-4d2a-b267-6af3c85bb52b` | 2 | 79 |
| [RG-0134](../../../tests/web-pc/regress/RG-0134-subscriber-cannot-comment.spec.ts) | [a0e14163-8a19-4bdc-bf48-a3b01f5888e5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a0e14163-8a19-4bdc-bf48-a3b01f5888e5) | `5b5ed07e-c6ed-4ff5-9f06-bf8bed5cec27` | 2 | 180 |

## DOM-CONTACT-CARD

`contact-cards/channel.ts`, `contact-cards/revisions/e97dad6b1b9231ec/contact.ts`. Правильный выбранный контакт и получившая его роль. Чужая карточка/поиск, в котором правильный контакт скрыт, дают отказ. Вернуть целевую карточку, показать exact-name/метку действия, проверить фактическую пересылку или приглашение там, где требуется.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0077,SM-0078,SM-0079,SM-0080,SM-0081,SM-0082,SM-0083 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0077](../../../tests/web-pc/smoke/SM-0077-closed-channel-invite-link.spec.ts) | [260fb959-d888-495b-bbfb-a4e1dbd340c3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=260fb959-d888-495b-bbfb-a4e1dbd340c3) | `31db2f56-21df-4bc2-a8d3-162b5b61a60d` | 2 | 81 |
| [SM-0078](../../../tests/web-pc/smoke/SM-0078-share-peer-into-group.spec.ts) | [d4712885-d92d-4dc9-a99e-4014a9a3b0b0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d4712885-d92d-4dc9-a99e-4014a9a3b0b0) | `510bfa8a-5f30-4cb2-830a-3e5121b23a13` | 2 | 82 |
| [SM-0079](../../../tests/web-pc/smoke/SM-0079-favorite-contact.spec.ts) | [28834264-1718-43da-8c38-573cf16de3f3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=28834264-1718-43da-8c38-573cf16de3f3) | `ab1b2672-51a9-413c-ab62-543f3f2b3a2e` | 2 | 83 |
| [SM-0080](../../../tests/web-pc/smoke/SM-0080-remove-favorite-contact.spec.ts) | [5ddb1260-8a25-44a6-a66b-12d100bfa473](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ddb1260-8a25-44a6-a66b-12d100bfa473) | `a3650235-e07d-4baf-a2bd-3ae4e46a426f` | 2 | 84 |
| [SM-0081](../../../tests/web-pc/smoke/SM-0081-find-shared-group.spec.ts) | [1ff86b35-96b5-4444-b28b-73ed027d32e9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1ff86b35-96b5-4444-b28b-73ed027d32e9) | `ed3d1257-7ffc-46b1-90f9-3142dffa80a0` | 2 | 85 |
| [SM-0082](../../../tests/web-pc/smoke/SM-0082-open-shared-group.spec.ts) | [9545b198-9a16-4ea6-a143-4a44d8c7e1f8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9545b198-9a16-4ea6-a143-4a44d8c7e1f8) | `60ebe4af-e5fe-4db1-8b29-111f04090d42` | 2 | 86 |
| [SM-0083](../../../tests/web-pc/smoke/SM-0083-open-contact-forwarding.spec.ts) | [22bb1d4c-aecb-4b38-b59f-2d9a73388859](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=22bb1d4c-aecb-4b38-b59f-2d9a73388859) | `0327b3c4-b41e-4070-8fd7-471428763241` | 2 | 87 |

## DOM-CONTACT-SEARCH

`contact-cards/revisions/e97dad6b1b9231ec/contact.ts` и inline локаторы SM-0091. Scroll/highlight и выбор точного контакта. Убрать точный элемент при наличии похожего — reject. Вернуть и подтвердить, что поиск/прокрутка действительно открыли выбранную карточку.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts), смежный контроль отображённого значения.

Продуктовая команда — `./run-tests --ids SM-0084,SM-0085,SM-0086,SM-0091 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0084](../../../tests/web-pc/smoke/SM-0084-search-highlighted-contact.spec.ts) | [04c0b1e0-6014-4e4a-8dc3-ccf3d76cad86](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=04c0b1e0-6014-4e4a-8dc3-ccf3d76cad86) | `b0c44353-0eff-479e-b050-033fc9c0eeb3` | 2 | 88 |
| [SM-0085](../../../tests/web-pc/smoke/SM-0085-open-directory-contact.spec.ts) | [29a42366-bfbe-46ec-9b53-d79af068d6d9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=29a42366-bfbe-46ec-9b53-d79af068d6d9) | `f88fc5f3-5549-4160-b135-83b0b6bf1837` | 2 | 89 |
| [SM-0086](../../../tests/web-pc/smoke/SM-0086-open-searched-contact.spec.ts) | [00aae0e6-ac92-42b2-98d6-f740ff9d0764](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=00aae0e6-ac92-42b2-98d6-f740ff9d0764) | `09256948-af35-42a2-92f3-7898df3fb1fa` | 2 | 90 |
| [SM-0091](../../../tests/web-pc/smoke/SM-0091-scroll-to-test-contact.spec.ts) | [9d3b1c02-73c3-4540-8760-c178e0f3dfe0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9d3b1c02-73c3-4540-8760-c178e0f3dfe0) | `4a9d0154-77b0-43f2-b8bb-b91e34905c64` | 2 | 95 |

## DOM-GROUP-MEDIA-EMPTY

`profile-settings/media-section.ts` `withGroupPanel`. Пользовательская вкладка и пустое состояние именно своего нового объекта. Удалить таб/переключить на другую пустую вкладку — reject. Вернуть точную вкладку, её заголовок и штатный empty state с контролем загруженности.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts), смежный контроль.

Продуктовая команда — `./run-tests --ids RG-0071,RG-0072,RG-0073,RG-0074 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0071](../../../tests/web-pc/regress/RG-0071-empty-group-photos.spec.ts) | [1b3e0d3e-b1fe-4b0c-a6c1-0a443ad25faf](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1b3e0d3e-b1fe-4b0c-a6c1-0a443ad25faf) | `17e5f939-c605-4a93-9c96-be0698cf9db9` | 2 | 108 |
| [RG-0072](../../../tests/web-pc/regress/RG-0072-empty-group-files.spec.ts) | [bc96c677-5d54-4545-b201-c4f806d654ba](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=bc96c677-5d54-4545-b201-c4f806d654ba) | `1b3c9d87-c6c7-4bf7-bc43-61fe104649e4` | 2 | 109 |
| [RG-0073](../../../tests/web-pc/regress/RG-0073-empty-group-audio.spec.ts) | [ba8c90cb-960f-45eb-a9c0-4af77ff0dc0c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ba8c90cb-960f-45eb-a9c0-4af77ff0dc0c) | `22a54f8f-3fb1-4392-ac5e-674c1c3c6420` | 2 | 110 |
| [RG-0074](../../../tests/web-pc/regress/RG-0074-empty-group-videos.spec.ts) | [a0e1b0a4-e699-4702-a5fe-ba81e66bf03f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a0e1b0a4-e699-4702-a5fe-ba81e66bf03f) | `951e2655-40ac-4c9c-a2c6-9bbdae9c5e8a` | 2 | 111 |

## DOM-GROUP-ATTACHMENTS

`group-attachments/group-attachments.ts`, `profile-settings/media-section.ts`. Нулевые значения документов/ссылок/медиа только в нужной группе. Невыбранная или не загрузившаяся вкладка/скрытый счётчик отклоняются. Вернуть действие, проверить конкретный empty state, значение и сохранение group info при возврате.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0078,RG-0079,RG-0080,RG-0081,RG-0082,RG-0083,RG-0084,RG-0085,RG-0086,RG-0087,RG-0090 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0078](../../../tests/web-pc/regress/RG-0078-empty-group-documents.spec.ts) | [3669df80-6ba4-40a7-ae51-c08b42db5ebc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3669df80-6ba4-40a7-ae51-c08b42db5ebc) | `a695621b-01bc-4f46-8557-30440e1b2211` | 2 | 117 |
| [RG-0079](../../../tests/web-pc/regress/RG-0079-empty-group-links.spec.ts) | [dc9a952c-fbe3-4e71-9b6b-85c4172a7fab](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dc9a952c-fbe3-4e71-9b6b-85c4172a7fab) | `46924ddb-e60d-4554-8f7d-c1adfcdf02bf` | 2 | 118 |
| [RG-0080](../../../tests/web-pc/regress/RG-0080-empty-group-voice.spec.ts) | [837d7a0f-e3e6-4331-a079-f2b91cbbebbc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=837d7a0f-e3e6-4331-a079-f2b91cbbebbc) | `04c94ea6-f706-4e62-b9d8-3f1060342b21` | 2 | 119 |
| [RG-0081](../../../tests/web-pc/regress/RG-0081-zero-group-photos.spec.ts) | [6242a0b0-98d0-41ab-93be-5842ecce67a8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6242a0b0-98d0-41ab-93be-5842ecce67a8) | `34b9a8c4-8bd1-42b8-8e47-4f0b71cfa044` | 2 | 120 |
| [RG-0082](../../../tests/web-pc/regress/RG-0082-return-from-every-attachment-section.spec.ts) | [679c5409-480b-4d46-b3d7-9fe70d3c8eae](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=679c5409-480b-4d46-b3d7-9fe70d3c8eae) | `6364a4c1-94dc-48fa-8d5b-4e38a7f59889` | 2 | 121 |
| [RG-0083](../../../tests/web-pc/regress/RG-0083-zero-group-files.spec.ts) | [e3c82cb1-1797-4294-b0c4-53b8b2021728](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e3c82cb1-1797-4294-b0c4-53b8b2021728) | `d90512ab-701e-465b-8370-c641c8e08864` | 2 | 122 |
| [RG-0084](../../../tests/web-pc/regress/RG-0084-zero-group-audio.spec.ts) | [2ddbbf62-20ba-4db4-8d1b-515a35f301a9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2ddbbf62-20ba-4db4-8d1b-515a35f301a9) | `b151fdec-e1d6-40ce-8b40-b4c7e247eacc` | 2 | 123 |
| [RG-0085](../../../tests/web-pc/regress/RG-0085-zero-group-video.spec.ts) | [27dcdbdb-f3ed-4ec2-a8cc-a16b8e58394d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=27dcdbdb-f3ed-4ec2-a8cc-a16b8e58394d) | `999225da-3588-42dc-94d3-4414ffa1b85a` | 2 | 124 |
| [RG-0086](../../../tests/web-pc/regress/RG-0086-zero-group-documents.spec.ts) | [cfa6f822-0846-4326-8aa4-b04c72a2a0ff](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cfa6f822-0846-4326-8aa4-b04c72a2a0ff) | `bdb26e47-f5a4-416e-8848-a074b03db5d3` | 2 | 125 |
| [RG-0087](../../../tests/web-pc/regress/RG-0087-zero-group-links.spec.ts) | [1962b0d3-7fb3-41ba-96e3-a54d2cd0ee5f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1962b0d3-7fb3-41ba-96e3-a54d2cd0ee5f) | `f5cbd765-409e-4768-9de6-182865fca1fb` | 2 | 126 |
| [RG-0090](../../../tests/web-pc/regress/RG-0090-voice-message-counter.spec.ts) | [00be3f02-1984-4f3c-922d-5ad52b8bf95c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=00be3f02-1984-4f3c-922d-5ad52b8bf95c) | `52eceeea-b3e6-4639-8a77-37b7846bb4e1` | 2 | 129 |

## DOM-GROUP-SETTINGS

`group-files/settings.ts`, `group-notifications/group-management.ts`, `conferences/group.ts`. Видимое состояние после сохранения и повторного открытия, group name на стороне П2 и ложный optimistic DOM. Убрать целевой edit setting или подменить другого участника — reject. Вернуть и подтвердить после сохранения/отмены и открытия с допустимыми правами.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0094,RG-0091,RG-0092,RG-0094,RG-0095,RG-0098,RG-0099,RG-0100,RG-0102,RG-0103 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0094](../../../tests/web-pc/smoke/SM-0094-owner-opens-group-settings.spec.ts) | [d12bf5d4-9426-40a0-b155-0487c2c23d26](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d12bf5d4-9426-40a0-b155-0487c2c23d26) | `9fa05b3d-3c1f-4a9b-9263-0a7e28497c29` | 2 | 130 |
| [RG-0091](../../../tests/web-pc/regress/RG-0091-reopen-saved-description.spec.ts) | [2d53a75e-7dca-41d9-a266-18fe1d25a24f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2d53a75e-7dca-41d9-a266-18fe1d25a24f) | `083b62ce-4e2b-408c-8905-4559fe9ff095` | 2 | 131 |
| [RG-0092](../../../tests/web-pc/regress/RG-0092-persist-moderated-call-type.spec.ts) | [129a91e8-2364-4a20-a104-4b8843ec3084](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=129a91e8-2364-4a20-a104-4b8843ec3084) | `acbb9dce-facf-4e6f-80fb-5088222aab18` | 2 | 132 |
| [RG-0094](../../../tests/web-pc/regress/RG-0094-persist-disabled-meeting-info.spec.ts) | [6e14d4f3-b5d7-46e4-b521-7563d273987f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6e14d4f3-b5d7-46e4-b521-7563d273987f) | `02f177fb-d8cd-4ec6-b2c0-dc2df8951c3a` | 2 | 134 |
| [RG-0095](../../../tests/web-pc/regress/RG-0095-cancel-name-description-change.spec.ts) | [8a0a7e07-a37c-4eb9-9631-6d3896859a40](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8a0a7e07-a37c-4eb9-9631-6d3896859a40) | `614da522-fb0e-4182-9363-0d1d3207c2c1` | 2 | 135 |
| [RG-0098](../../../tests/web-pc/regress/RG-0098-persist-new-group-name.spec.ts) | [0ff4edbd-b78d-48c4-8354-ad284cba1904](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0ff4edbd-b78d-48c4-8354-ad284cba1904) | `0561907a-3c87-47e1-83da-88328237dea4` | 2 | 138 |
| [RG-0099](../../../tests/web-pc/regress/RG-0099-renamed-group-on-peer.spec.ts) | [9e62f4e4-15c1-4539-946e-e56895350e5d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9e62f4e4-15c1-4539-946e-e56895350e5d) | `f005aac5-5b2f-4ea8-a947-5ba69919af58` | 2 | 139 |
| [RG-0100](../../../tests/web-pc/regress/RG-0100-saved-description-closes-form.spec.ts) | [9a83cd9d-52cb-4e01-8b0c-abf7e4fbeada](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9a83cd9d-52cb-4e01-8b0c-abf7e4fbeada) | `12a41450-e0a1-494c-bba1-ff60eae25a02` | 2 | 140 |
| [RG-0102](../../../tests/web-pc/regress/RG-0102-enable-meeting-information.spec.ts) | [9a5d9ad7-90ef-4c8b-b214-b8feb11e6db7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9a5d9ad7-90ef-4c8b-b214-b8feb11e6db7) | `ebda6d2f-1bd8-41d9-9914-3abd9942697b` | 2 | 142 |
| [RG-0103](../../../tests/web-pc/regress/RG-0103-cancelled-rename-on-peer.spec.ts) | [5ef49e35-c3cc-4f0e-82e1-49ab4d523dd4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ef49e35-c3cc-4f0e-82e1-49ab4d523dd4) | `9b2ef7ba-f5fc-4cea-868f-b2ab6dbef970` | 2 | 143 |

## DOM-GROUP-MUTE

`group-files/settings.ts`, `group-notifications/group-management.ts`. Личные настройки П1/П2. Неверная собственная настройка при правильном состоянии другой роли или отсутствующем menu action должна отклоняться. Вернуть контроль и независимо проверить сохранение/обратимость.

Служебные проверки — [automation/checks/saved-reaction-permissions.test.ts](../../../automation/checks/saved-reaction-permissions.test.ts) — соседний контроль независимого сохранения.

Продуктовая команда — `./run-tests --ids RG-0093,RG-0096,RG-0097,RG-0101 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0093](../../../tests/web-pc/regress/RG-0093-persist-peer-muted-notifications.spec.ts) | [7e89d086-2316-4115-acc6-8dd23a78b830](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7e89d086-2316-4115-acc6-8dd23a78b830) | `55ad8623-ae20-4260-ba1b-96e05565817f` | 2 | 133 |
| [RG-0096](../../../tests/web-pc/regress/RG-0096-mute-via-group-menu.spec.ts) | [952a7521-c615-40cf-9fc7-7104a11dc6e3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=952a7521-c615-40cf-9fc7-7104a11dc6e3) | `023de470-f840-4582-b2a2-2d095190dcad` | 2 | 136 |
| [RG-0097](../../../tests/web-pc/regress/RG-0097-unmute-via-group-menu.spec.ts) | [0ee2c2a9-7fc7-42b1-9155-34aa841baf14](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0ee2c2a9-7fc7-42b1-9155-34aa841baf14) | `c48f82f6-d160-4537-a9da-6c07b527694e` | 2 | 137 |
| [RG-0101](../../../tests/web-pc/regress/RG-0101-group-notifications-are-personal.spec.ts) | [59a2bcb8-5068-423a-865e-c98f6348895b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=59a2bcb8-5068-423a-865e-c98f6348895b) | `52a119ce-537e-47f9-93a2-03c5f069c1f1` | 2 | 141 |

## DOM-GROUP-SEARCH

`group-notifications/revisions/8f876a6d38188441/rendered-group-search.ts`, `group-search/revisions/9c8d8b539f18f332/members.ts`. Точный видимый match и состояние после очистки. Убрать поле/совпадение или оставить только имя/найденное сообщение другого объекта. Восстановить и проверить нужный способ поиска, переход и очистку.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0095,SM-0096,SM-0097,RG-0104,RG-0105,RG-0106,RG-0107,RG-0108,RG-0109 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0095](../../../tests/web-pc/smoke/SM-0095-global-highlight-group-message.spec.ts) | [5d059920-a9b7-47de-bf72-47454636a171](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5d059920-a9b7-47de-bf72-47454636a171) | `fa7aeed7-7e38-4c0b-93df-7951959d915e` | 2 | 144 |
| [SM-0096](../../../tests/web-pc/smoke/SM-0096-find-group-by-full-name.spec.ts) | [5767d248-a5b9-4594-8740-834bf99ab793](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5767d248-a5b9-4594-8740-834bf99ab793) | `ce0ac029-7087-46f7-bce1-d9738e6a4bfb` | 2 | 145 |
| [SM-0097](../../../tests/web-pc/smoke/SM-0097-open-group-from-global-search.spec.ts) | [0c708be1-fb00-4e9d-9979-d6a7066583ae](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0c708be1-fb00-4e9d-9979-d6a7066583ae) | `9b2a2dd8-6ec6-4692-97f5-f4f84c38af17` | 2 | 146 |
| [RG-0104](../../../tests/web-pc/regress/RG-0104-in-group-search-one.spec.ts) | [94efaea6-67da-48e0-aea4-1b3df5d009a5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=94efaea6-67da-48e0-aea4-1b3df5d009a5) | `33366fa1-5941-467f-a0ac-3261870c2086` | 2 | 147 |
| [RG-0105](../../../tests/web-pc/regress/RG-0105-in-group-search-two.spec.ts) | [ef224d46-4d31-4e53-ba8a-0cab17ca9212](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ef224d46-4d31-4e53-ba8a-0cab17ca9212) | `0c68e5e7-dbdd-4974-ab7d-45deadad643a` | 2 | 148 |
| [RG-0106](../../../tests/web-pc/regress/RG-0106-clear-group-message-query.spec.ts) | [117581c4-5172-4bf2-8997-2ba7397f45c5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=117581c4-5172-4bf2-8997-2ba7397f45c5) | `706b9868-02ce-47e8-bb22-30031c43e5ef` | 2 | 149 |
| [RG-0107](../../../tests/web-pc/regress/RG-0107-leave-search-for-calls.spec.ts) | [4bb42577-208b-4282-b55f-0f527b6e9ac6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4bb42577-208b-4282-b55f-0f527b6e9ac6) | `52b30c5b-cba9-474e-9884-b6bc3d8bfc97` | 2 | 150 |
| [RG-0108](../../../tests/web-pc/regress/RG-0108-find-group-member-by-name.spec.ts) | [afab03ef-de26-414c-915c-69ce1466c85a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=afab03ef-de26-414c-915c-69ce1466c85a) | `4a093a9c-b270-4503-8710-2fab503e8820` | 2 | 151 |
| [RG-0109](../../../tests/web-pc/regress/RG-0109-clear-member-search.spec.ts) | [93db375f-920f-46b6-bca4-a0869c98ef90](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=93db375f-920f-46b6-bca4-a0869c98ef90) | `2dbd69b8-ea99-4173-a2ae-103984c413c9` | 2 | 152 |

## PARTICIPANTS-MEMBERS

`conferences/group.ts`, `group-search/revisions/9c8d8b539f18f332/members.ts`, `group-permissions/group-access.ts`. Виден целевой контроль добавления/выхода и независимый состав в П2/П3, без счётчика из чужой группы. При отмене доказать существование сравнительного объекта/результата, убрать соответствующий control — reject, вернуть и проверить предусмотренный состав или отсутствие доставленной попытки.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0098,SM-0099,SM-0111,SM-0112,SM-0115,RG-0112,RG-0168,RG-0169 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0098](../../../tests/web-pc/smoke/SM-0098-create-with-selected-peers.spec.ts) | [a5a71eb1-6fe8-400b-b49c-1fac63ffe8ee](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a5a71eb1-6fe8-400b-b49c-1fac63ffe8ee) | `0d39afab-bfd2-49df-9e8d-e3a9a5071140` | 3 | 155 |
| [SM-0099](../../../tests/web-pc/smoke/SM-0099-add-third-member.spec.ts) | [a9739273-ce5b-4bc3-9def-8b38be7eb4fb](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a9739273-ce5b-4bc3-9def-8b38be7eb4fb) | `af720ca3-1da8-48a3-86a1-a6b8ba739f44` | 3 | 156 |
| [SM-0111](../../../tests/web-pc/smoke/SM-0111-wizard-count-two-members.spec.ts) | [2a1d2b51-7763-4301-a5fe-06246c7cbacb](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2a1d2b51-7763-4301-a5fe-06246c7cbacb) | `5a2ce2f3-a214-426f-a763-1fecd2d56249` | 3 | 211 |
| [SM-0112](../../../tests/web-pc/smoke/SM-0112-self-mark-in-three-member-group.spec.ts) | [619245db-9616-4ae4-912b-ab007072b2df](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=619245db-9616-4ae4-912b-ab007072b2df) | `9a4dec4b-037f-4b88-bf91-13418158546d` | 3 | 212 |
| [SM-0115](../../../tests/web-pc/smoke/SM-0115-third-in-peer-member-list.spec.ts) | [904b01e1-311f-4def-8a09-fa5d50daf97e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=904b01e1-311f-4def-8a09-fa5d50daf97e) | `e37f12a6-6a3f-4ca3-a6cb-39ad4af9db28` | 3 | 223 |
| [RG-0112](../../../tests/web-pc/regress/RG-0112-cancel-adding-third-member.spec.ts) | [daa1b32e-219a-40e6-8a20-82a5d498495a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=daa1b32e-219a-40e6-8a20-82a5d498495a) | `dba4f01c-ef90-48c6-ae7e-b1f5777567e1` | 3 | 157 |
| [RG-0168](../../../tests/web-pc/regress/RG-0168-cancelled-add-absent-on-third.spec.ts) | [ee260ea7-30a2-4c53-a8dc-e3ddbc35501f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ee260ea7-30a2-4c53-a8dc-e3ddbc35501f) | `a917b05b-3be6-4977-aafa-cdcfd84e419f` | 3 | 224 |
| [RG-0169](../../../tests/web-pc/regress/RG-0169-remaining-members-after-leave.spec.ts) | [1fc2e48f-2e81-428f-bb88-6c1620543074](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1fc2e48f-2e81-428f-bb88-6c1620543074) | `cbc629a5-fa98-492a-8a7f-0e09751241b1` | 3 | 225 |

## PARTICIPANTS-SELECTION

`selected-members/revisions/6c4e7f7d9015f593/participants.ts`, `member-selection/participant-controls.ts`, `creation-options/group-members-step.ts`. Формы, поиск, модификация списка, права. Пустая панель или отсутствие цели без подтверждённого выбранного П2/П3 отклоняются. Восстановить action/форму, подтвердить точный состав, добавление/отказ или права у надлежащей роли.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts), [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids RG-0144,RG-0145,RG-0146,RG-0147,RG-0148,RG-0149,RG-0150,RG-0151,RG-0152,RG-0153 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0144](../../../tests/web-pc/regress/RG-0144-only-owner-warning.spec.ts) | [689218d1-619d-42c8-bd33-bdd05c7257b3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=689218d1-619d-42c8-bd33-bdd05c7257b3) | `616fc5d8-b721-4459-8f18-d2fbb573ae9d` | 1 | 198 |
| [RG-0145](../../../tests/web-pc/regress/RG-0145-cancel-empty-phone-form.spec.ts) | [cf0de147-79a8-4ae8-96a2-752b3a7a464d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cf0de147-79a8-4ae8-96a2-752b3a7a464d) | `2eb7890e-8d7f-46cc-b980-9098b06b669d` | 1 | 199 |
| [RG-0146](../../../tests/web-pc/regress/RG-0146-replace-contact-search-with-missing.spec.ts) | [38907f48-6ce5-4717-9f00-5e225a51db95](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=38907f48-6ce5-4717-9f00-5e225a51db95) | `417b51a5-9986-44cc-8528-d97340e5b5f6` | 2 | 200 |
| [RG-0147](../../../tests/web-pc/regress/RG-0147-clear-missing-contact-search.spec.ts) | [5bca0d92-d866-4901-a7e7-cd17b4cd3579](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5bca0d92-d866-4901-a7e7-cd17b4cd3579) | `5415f64b-9942-4752-aacf-97f0a95659ba` | 2 | 201 |
| [RG-0148](../../../tests/web-pc/regress/RG-0148-choose-peer-updates-count.spec.ts) | [121f358a-9bbb-4ef6-98d1-9c3e305f75d8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=121f358a-9bbb-4ef6-98d1-9c3e305f75d8) | `836da65e-92d8-448a-9bcc-50834c6d198a` | 3 | 202 |
| [RG-0149](../../../tests/web-pc/regress/RG-0149-deselect-third-updates-count.spec.ts) | [8ea1a0b3-c496-452b-b9f1-3b9f986b0171](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8ea1a0b3-c496-452b-b9f1-3b9f986b0171) | `91a2bffa-341d-4422-a810-a6630032516a` | 3 | 203 |
| [RG-0150](../../../tests/web-pc/regress/RG-0150-excluded-contact-does-not-receive-group.spec.ts) | [fbf18f25-885e-4524-a039-983729f63202](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=fbf18f25-885e-4524-a039-983729f63202) | `98941239-136f-4bb8-9e12-d941955504fd` | 3 | 204 |
| [RG-0151](../../../tests/web-pc/regress/RG-0151-created-member-crowns.spec.ts) | [d2d50d7c-4ab6-46f3-a7b3-9e0b5fe98660](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d2d50d7c-4ab6-46f3-a7b3-9e0b5fe98660) | `4590e405-4356-4e09-b2fa-626128e5f2a0` | 3 | 205 |
| [RG-0152](../../../tests/web-pc/regress/RG-0152-compare-admin-member-settings.spec.ts) | [46909881-c84b-4563-bba0-5d7f23d3b1c6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=46909881-c84b-4563-bba0-5d7f23d3b1c6) | `4ae887ac-a877-4b7e-975b-255c7a075968` | 3 | 206 |
| [RG-0153](../../../tests/web-pc/regress/RG-0153-letters-cannot-add-phone.spec.ts) | [c918719b-903f-4f7c-806e-aac26344c83d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c918719b-903f-4f7c-806e-aac26344c83d) | `4c09a217-4dd7-4ad1-ae4f-79069d336df6` | 1 | 207 |

## PARTICIPANTS-WIZARD

`member-selection/open-participants-step.ts`, `visible-selection.ts`, `participant-controls.ts`, `creation-options/group-members-step.ts`. Сохранение выбора после перехода, обязательный phone, различение выбранного/исключённого. Ложный успех от пустой формы, отсутствующей кнопки или совпадения имени. Восстановить точный элемент и показать имя/счётчик, результат в независимом контексте указанной роли.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts), [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids RG-0268,RG-0269,RG-0270,RG-0271,RG-0272,RG-0273,RG-0274,RG-0275,RG-0276,RG-0277 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0268](../../../tests/web-pc/regress/RG-0268-return-to-add-participants-from-confirmation.spec.ts) | [cb3f4942-57b9-4e74-983e-1daf1f37def7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cb3f4942-57b9-4e74-983e-1daf1f37def7) | `ba85a34c-6a89-46f4-8e2b-1c0010b4117f` | 1 | 337 |
| [RG-0269](../../../tests/web-pc/regress/RG-0269-open-empty-add-phone-form.spec.ts) | [c32d152e-c520-449e-ba08-b0880fb75dcf](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c32d152e-c520-449e-ba08-b0880fb75dcf) | `03406c5e-28af-4fbc-8133-167895d08063` | 1 | 338 |
| [RG-0270](../../../tests/web-pc/regress/RG-0270-find-second-participant-by-first-and-last-name.spec.ts) | [a0b627da-2777-4051-b64e-6e2a0a7ac583](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a0b627da-2777-4051-b64e-6e2a0a7ac583) | `006b510c-f6ba-412e-956e-4c14bede4547` | 2 | 339 |
| [RG-0271](../../../tests/web-pc/regress/RG-0271-create-group-for-owner-only.spec.ts) | [8d226b01-689f-4ad4-a606-1ea5e46cea1c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=8d226b01-689f-4ad4-a606-1ea5e46cea1c) | `71ea5aec-a6f9-4c8a-a6ea-a967f87c83bf` | 1 | 343 |
| [RG-0272](../../../tests/web-pc/regress/RG-0272-deselected-third-participant-group-visible-to-second.spec.ts) | [c8c9848c-f6df-4a0a-838f-b051c51877a0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c8c9848c-f6df-4a0a-838f-b051c51877a0) | `79aa21fa-d17e-455b-8108-97d321c0dc1e` | 3 | 344 |
| [RG-0273](../../../tests/web-pc/regress/RG-0273-phone-required-to-add-named-participant.spec.ts) | [352b42e7-36a0-4c22-8298-fd062a21d827](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=352b42e7-36a0-4c22-8298-fd062a21d827) | `c4f87fd0-cdac-40c5-b9d9-f38bca6acdcb` | 1 | 346 |
| [RG-0274](../../../tests/web-pc/regress/RG-0274-add-third-participant-with-new-search.spec.ts) | [a89b47ac-d1f7-446a-9f52-76b7bd80b531](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a89b47ac-d1f7-446a-9f52-76b7bd80b531) | `2bee6d4c-fb5e-4add-9e9e-daf26d1105da` | 3 | 340 |
| [RG-0275](../../../tests/web-pc/regress/RG-0275-remove-second-from-two-selected-participants.spec.ts) | [d3980b77-ca5c-4f96-ae93-658daf3be833](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d3980b77-ca5c-4f96-ae93-658daf3be833) | `95150f50-ff0b-48fd-bcd0-10b6f64080d3` | 3 | 341 |
| [RG-0276](../../../tests/web-pc/regress/RG-0276-group-wizard-preserves-selected-person-on-back.spec.ts) | [9d969593-224c-4e43-aedb-83ce86c02cd6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9d969593-224c-4e43-aedb-83ce86c02cd6) | `33cbb68a-1598-4900-8a9b-9d4a1c9b1379` | 2 | 342 |
| [RG-0277](../../../tests/web-pc/regress/RG-0277-assign-crown-to-only-second-participant.spec.ts) | [b97b0cd6-8a1a-47c8-ba46-20421eaea6ae](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b97b0cd6-8a1a-47c8-ba46-20421eaea6ae) | `04b76971-6dc0-438e-bc94-42a970c10262` | 3 | 345 |

## PARTICIPANTS-GROUP-INFO

`conferences/group.ts`, `group-notifications/group-management.ts` и контактные fixture из назначения. Правильная роль и собственная группа. Отсутствующее info/leave control или открытая чужая info отвергаются. Восстановить target, подтвердить диалог, права и сохранённый/изменённый membership по UUID.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts), [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids SM-0110,RG-0110,RG-0111,RG-0113,RG-0158,RG-0159 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0110](../../../tests/web-pc/smoke/SM-0110-invited-member-opens-private-group.spec.ts) | [daade25b-32ca-4452-848f-9d6f844eba3f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=daade25b-32ca-4452-848f-9d6f844eba3f) | `74d58abf-7117-4711-bdca-5f3874a53f24` | 2 | 208 |
| [RG-0110](../../../tests/web-pc/regress/RG-0110-cancel-leaving-group.spec.ts) | [ebf84f3c-939f-4a84-a561-9ab1e4f5127b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ebf84f3c-939f-4a84-a561-9ab1e4f5127b) | `6a480317-5fd1-4ee2-957c-d05da0393bc9` | 2 | 153 |
| [RG-0111](../../../tests/web-pc/regress/RG-0111-owner-information-actions.spec.ts) | [c5289894-ee06-4582-b6dc-53c300e78c47](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c5289894-ee06-4582-b6dc-53c300e78c47) | `97ede154-f873-46b2-b7c5-fed3f4e6c35e` | 2 | 154 |
| [RG-0113](../../../tests/web-pc/regress/RG-0113-third-leaves-own-session.spec.ts) | [18c86872-1677-4c71-a0bf-a8e471576b64](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=18c86872-1677-4c71-a0bf-a8e471576b64) | `8760b417-5bfa-4406-94cc-1ede2efa3e83` | 3 | 158 |
| [RG-0158](../../../tests/web-pc/regress/RG-0158-member-sees-leave-confirmation.spec.ts) | [c8bc6558-e29c-407a-93cd-90f9a98e1052](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c8bc6558-e29c-407a-93cd-90f9a98e1052) | `60db0e6c-9e69-449f-ae6f-7e335a6c473e` | 2 | 209 |
| [RG-0159](../../../tests/web-pc/regress/RG-0159-member-information-actions.spec.ts) | [c697f98d-bfa2-45d5-835e-39f084b46f87](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c697f98d-bfa2-45d5-835e-39f084b46f87) | `5fb3e849-00b3-440b-ad6a-3130a2084fca` | 2 | 210 |

## DOM-CLOSED-GROUP

`group-reactions/revisions/9a9c1f39cf3656bd/closed-group.ts`, `conferences/group.ts`, `creation-options/group-creation.ts`. Без исходного tile у каждой роли отсутствие после удаления бессодержательно. Убрать control или показать другую удалённую группу — reject, вернуть и проверить создание, отмену либо подтверждённое удаление/доставку системной записи, исходя из UUID.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts).

Продуктовая команда — `./run-tests --ids SM-0102,SM-0103,SM-0104,SM-0105,RG-0135 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0102](../../../tests/web-pc/smoke/SM-0102-group-created-system-record.spec.ts) | [c763f0f2-ed67-4d9c-845b-86ffc856add1](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c763f0f2-ed67-4d9c-845b-86ffc856add1) | `9e567235-bd8e-4dd2-9801-e6ec90519359` | 2 | 190 |
| [SM-0103](../../../tests/web-pc/smoke/SM-0103-cancel-closed-group-removal.spec.ts) | [dbee0586-2c4a-4298-9df6-a96671fba0f9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dbee0586-2c4a-4298-9df6-a96671fba0f9) | `6d183309-9319-461f-8193-f2e5f5af7f28` | 2 | 191 |
| [SM-0104](../../../tests/web-pc/smoke/SM-0104-owner-observes-closed-group-deletion.spec.ts) | [1e64ce5b-bbeb-4d2a-a603-d784636ae4ce](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1e64ce5b-bbeb-4d2a-a603-d784636ae4ce) | `cf904b53-5979-43d6-8fdf-852315560a4e` | 2 | 192 |
| [SM-0105](../../../tests/web-pc/smoke/SM-0105-peer-observes-closed-group-deletion.spec.ts) | [4de35458-f9a6-438b-97d7-641dfa86fc71](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4de35458-f9a6-438b-97d7-641dfa86fc71) | `f5a2f91c-2ea4-41a1-bba4-a7d1b568cb78` | 2 | 193 |
| [RG-0135](../../../tests/web-pc/regress/RG-0135-cancel-named-group.spec.ts) | [07619fbb-dce1-49c0-8277-eb8f8072d4b5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=07619fbb-dce1-49c0-8277-eb8f8072d4b5) | `5d8afeb9-3034-46be-b486-4055a58d9cc7` | 1 | 181 |

## DOM-FORWARD-TEXT

`personal-messages/private-text.ts`, `group-notifications/group-management.ts`, `channels/visible-message-payload.ts` по графу и inline forwarding. Точный отправитель, адресат, новое сообщение и правильная панель выбора. Удалить строку/команду, оставить сходный текст в старой истории — reject. Восстановить и подтвердить результат у получателя.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts).

Продуктовая команда — `./run-tests --ids SM-0106,SM-0107,SM-0108,SM-0128 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0106](../../../tests/web-pc/smoke/SM-0106-forward-private-message-into-test-group.spec.ts) | [036bf811-cca1-4593-a6ce-e03e97a7c24e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=036bf811-cca1-4593-a6ce-e03e97a7c24e) | `3a7e6b98-76b6-48f2-aa96-1f814ef9b252` | 2 | 194 |
| [SM-0107](../../../tests/web-pc/smoke/SM-0107-second-participant-sees-own-new-text.spec.ts) | [eef85ac3-be96-4b4a-9903-e66eb006d9e0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=eef85ac3-be96-4b4a-9903-e66eb006d9e0) | `cbee2890-3877-46d4-bf10-71e1cde0d10e` | 2 | 195 |
| [SM-0108](../../../tests/web-pc/smoke/SM-0108-open-forward-chat-selection.spec.ts) | [c0bc8441-e4b1-4ed9-8bfe-f83634c9788a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c0bc8441-e4b1-4ed9-8bfe-f83634c9788a) | `20b9dfe1-6fea-46da-a303-6d1495edcf13` | 2 | 196 |
| [SM-0128](../../../tests/web-pc/smoke/SM-0128-owner-receives-new-private-text.spec.ts) | [2b3de19e-bf9b-456e-8a73-e1a3f35a6c1f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2b3de19e-bf9b-456e-8a73-e1a3f35a6c1f) | `d41776c8-3d3a-4017-b250-b46b63ac66c2` | 2 | 318 |

## DOM-INVITE-PANEL

`group-invitations/invitation-checks.ts` и `invited-group.ts`, `group-members/access.ts`, `group-links/numbered-invitation.ts`. RG-0162 использует одноимённый `withLocalEditor` для открытия/проверки меню, callback paste не вызывает. Ложное отсутствие menu/настроек должно отклоняться: восстановить активный link/extension control, видимые точные пункты и ожидаемое наличие/отсутствие номера по UUID.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts) — смежный контракт clipboard, [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids SM-0117,SM-0118,RG-0160,RG-0161,RG-0162,RG-0166,RG-0174,RG-0175 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0117](../../../tests/web-pc/smoke/SM-0117-invitation-with-extension.spec.ts) | [5c7a7fe6-e2be-4d0a-9aad-1905a160a5c0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5c7a7fe6-e2be-4d0a-9aad-1905a160a5c0) | `981b590f-63cd-4e28-b98f-edc9b2097be0` | 2 | 236 |
| [SM-0118](../../../tests/web-pc/smoke/SM-0118-group-panel-contains-invite-url-number.spec.ts) | [f709bf78-1f80-4cf8-8252-06b46a9c5fc9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f709bf78-1f80-4cf8-8252-06b46a9c5fc9) | `af5b8860-4623-4aa0-80e7-90239a5f87f8` | 2 | 243 |
| [RG-0160](../../../tests/web-pc/regress/RG-0160-group-with-extension-only.spec.ts) | [ed579003-fc29-43f6-b441-ac5fdf88b59d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ed579003-fc29-43f6-b441-ac5fdf88b59d) | `225f3ad4-02c1-4154-b933-fc73e349fc78` | 2 | 213 |
| [RG-0161](../../../tests/web-pc/regress/RG-0161-group-without-join-details.spec.ts) | [102f66bc-d383-46c6-83df-2a1f9757ad99](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=102f66bc-d383-46c6-83df-2a1f9757ad99) | `fc72901e-48c6-4875-83e5-d7f8d10dec26` | 2 | 214 |
| [RG-0162](../../../tests/web-pc/regress/RG-0162-join-link-menu-items.spec.ts) | [9cb9f7a5-e82f-4559-8d72-c637276f0265](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9cb9f7a5-e82f-4559-8d72-c637276f0265) | `1a9c1954-65c6-4703-b02a-96500d98597e` | 2 | 215 |
| [RG-0166](../../../tests/web-pc/regress/RG-0166-remove-owned-extension.spec.ts) | [553aeb02-9bb2-40f3-b68c-2a757799b4ac](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=553aeb02-9bb2-40f3-b68c-2a757799b4ac) | `71c26ce0-16b6-46fd-95c9-fafe3aacdc40` | 2 | 216 |
| [RG-0174](../../../tests/web-pc/regress/RG-0174-invitation-without-extension.spec.ts) | [87236f20-2b39-4a65-832c-8291f306a24a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=87236f20-2b39-4a65-832c-8291f306a24a) | `40c11276-9294-4a9e-94f7-20f68c13bd8a` | 2 | 230 |
| [RG-0175](../../../tests/web-pc/regress/RG-0175-group-panel-contains-link-only.spec.ts) | [d458ab05-8235-41b9-877d-6ec6d09669ba](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d458ab05-8235-41b9-877d-6ec6d09669ba) | `14c569b3-eff5-430d-92e7-acf6817f0312` | 2 | 244 |

## DOM-INVITE-DURATION

`group-links/revisions/5e2f0f3f2ad17695/link.ts` `timedInvitation`, `linkSettings`, `afterLinkSave`, `minuteFormats`. Отклонить ошибочный срок, пустой hint, несохранённое состояние или дату без контрольных часов. Восстановить точный selector срока/диалог, проверить текущий срок либо ожидаемую сохранённую настройку после открытия.

Служебные проверки — [automation/checks/expiry-queue.test.ts](../../../automation/checks/expiry-queue.test.ts) — смежная очередь, [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0178,RG-0180,RG-0181,RG-0182 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0178](../../../tests/web-pc/regress/RG-0178-two-hour-invite-deadline.spec.ts) | [9a1fe1a6-4e37-4a30-88d3-b4f46f239be3](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9a1fe1a6-4e37-4a30-88d3-b4f46f239be3) | `9aa5f9c4-a432-43af-8552-d0c7079db16a` | 2 | 237 |
| [RG-0180](../../../tests/web-pc/regress/RG-0180-cancel-existing-link-duration.spec.ts) | [b3f0d096-d52a-4d9e-af0d-1f59bf4fe5f7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b3f0d096-d52a-4d9e-af0d-1f59bf4fe5f7) | `f5d469ba-5da6-4838-ab61-f91392fd108e` | 2 | 239 |
| [RG-0181](../../../tests/web-pc/regress/RG-0181-enable-existing-group-extension.spec.ts) | [a7b846ce-c87a-4347-bfe4-e66cc5994086](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a7b846ce-c87a-4347-bfe4-e66cc5994086) | `e91873d6-c1d6-4517-989a-34d61c433afb` | 2 | 240 |
| [RG-0182](../../../tests/web-pc/regress/RG-0182-persist-one-day-link.spec.ts) | [c3923a0e-e160-4842-8ae4-cd3ecd62dd7e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c3923a0e-e160-4842-8ae4-cd3ecd62dd7e) | `a69aeead-f5ef-4835-baaa-fcfc6b1badd4` | 2 | 241 |

## DOM-INVITE-REVOKE

`group-numbers/access-lifecycle.ts`, `group-invitations/invited-group.ts`, `group-permissions/group-access.ts`. Контроль старого и нового адреса и П3, сохранённые числа. Отсутствие группы до отзыва/ошибка загрузки не доказывают отказ. Вернуть точный link action, подтвердить исходный рабочий адрес и наблюдаемый отказ/приём свежего, независимо от поведения буфера CLIP-INVITE.

Служебные проверки — [automation/checks/expired-history-access.test.ts](../../../automation/checks/expired-history-access.test.ts), [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0167,RG-0185,RG-0186,RG-0187,RG-0188,RG-0189 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0167](../../../tests/web-pc/regress/RG-0167-revoked-link-denies-third.spec.ts) | [a4cdb321-b105-441d-84cf-8943f27472c5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a4cdb321-b105-441d-84cf-8943f27472c5) | `64830e32-367c-4a59-bd7d-62e07952e959` | 3 | 217 |
| [RG-0185](../../../tests/web-pc/regress/RG-0185-zero-extension-count-after-deletion.spec.ts) | [d5a2e491-518b-4be4-b5e8-8bd23e904786](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d5a2e491-518b-4be4-b5e8-8bd23e904786) | `721bac88-0da0-4b95-b4e7-f73f056f7969` | 2 | 248 |
| [RG-0186](../../../tests/web-pc/regress/RG-0186-group-members-and-number-after-link-revocation.spec.ts) | [4218127c-27a1-4df5-a6ec-1aea521f5cbc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4218127c-27a1-4df5-a6ec-1aea521f5cbc) | `1748541b-5559-4bea-8f69-c4c3e2edf215` | 3 | 249 |
| [RG-0187](../../../tests/web-pc/regress/RG-0187-one-extension-count-after-issue.spec.ts) | [dbc5595c-9fe0-4e18-aefe-16974dfea2ee](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dbc5595c-9fe0-4e18-aefe-16974dfea2ee) | `aea8b1b1-1f45-47af-b9d4-67f44b3468fc` | 2 | 250 |
| [RG-0188](../../../tests/web-pc/regress/RG-0188-old-address-refused-after-reissue.spec.ts) | [66b848bb-107c-4ef7-9101-e99e23754d17](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=66b848bb-107c-4ef7-9101-e99e23754d17) | `cee31e4b-6a25-4e3f-8864-ec1fba543706` | 3 | 251 |
| [RG-0189](../../../tests/web-pc/regress/RG-0189-join-via-reissued-address.spec.ts) | [ea22e6d0-4d8d-4745-951f-149924273672](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ea22e6d0-4d8d-4745-951f-149924273672) | `7f6c5e5d-5b2e-4231-ac54-f6d628750145` | 3 | 252 |

## DOM-MESSAGE-REACTION

`group-numbers/rendered-message-reactions.ts`, `groupPermissions` и `setOption` сохраняют существующее поведение. Контракты проверяют точную палитру при одноимённом внешнем списке, отсутствующий и неработающий Expander, исходные и конечные счётчики у двух независимых ролей, смену эмодзи и исчезновение прежней реакции. Для запрета новых реакций проверяются отсутствие точной опции, закрытие формы без сохранения и восстановленное доверенное сохранение. У П2 после запрета остаются прежняя 🔥 ×2 и остальные команды меню. Закрытие меню сохраняет текущую историю без Escape.

Контракт — [assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts), фильтр `^(DOM-MESSAGE-REACTION |a reaction palette elsewhere|the same message palette)`, отдельные `R7_ASSERTION_BROWSER=chrome|edge|firefox|webkit` в изолированном Linux. По пять проверок прошли в каждом профиле; намеренная потеря ограничения палитры на точное меню дала отказ. [saved-reaction-permissions.test.ts](../../../automation/checks/saved-reaction-permissions.test.ts) относится к другой ветке и не считается доказательством этих четырёх сценариев. Серверные эффекты, реальная группа и очистка остаются продуктовой приёмкой.

Продуктовая команда — `./run-tests --ids SM-0119,RG-0190,RG-0191,RG-0192 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0119](../../../tests/web-pc/smoke/SM-0119-second-like-counted-for-owner.spec.ts) | [d438c2c6-6c3e-40ff-b1c4-c4ebcdec4688](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d438c2c6-6c3e-40ff-b1c4-c4ebcdec4688) | `2a89765a-b918-4041-875e-bff75d42197b` | 2 | 253 |
| [RG-0190](../../../tests/web-pc/regress/RG-0190-replace-like-from-expanded-reactions.spec.ts) | [79995de1-8f1a-4a6c-9839-b889c83301fe](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=79995de1-8f1a-4a6c-9839-b889c83301fe) | `b2b05366-f4d7-4ad8-9213-0abd00cdd93f` | 2 | 254 |
| [RG-0191](../../../tests/web-pc/regress/RG-0191-switch-to-peer-reaction.spec.ts) | [17932c6e-8ff7-4764-9472-9d5b2cf27575](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=17932c6e-8ff7-4764-9472-9d5b2cf27575) | `d4a8e18a-ffd4-4cdb-9719-af84b0069b21` | 2 | 255 |
| [RG-0192](../../../tests/web-pc/regress/RG-0192-preserve-old-reactions-after-disabling.spec.ts) | [864b44f7-ff38-4ffb-ac37-735c97f31031](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=864b44f7-ff38-4ffb-ac37-735c97f31031) | `213b6bb4-7800-4781-8cf5-6883574fe992` | 2 | 256 |

## DOM-GROUP-MESSAGE

`group-messages/rendered-group-message.ts`, `group-notifications/revisions/8f876a6d38188441/rendered-group-search.ts`, `chat-map/message-clock.ts`. Точная новая строка, цитата и link target в видимом DOM. Убрать targeted control/row, оставить скрытый метатекст — reject. Вернуть и подтвердить точное сообщение, draft, время или состояние списка у нужной роли.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids SM-0120,SM-0121,SM-0122,SM-0124,SM-0125,SM-0126,SM-0127,RG-0196,RG-0197,RG-0198 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [SM-0120](../../../tests/web-pc/smoke/SM-0120-send-owned-group-text.spec.ts) | [66a0096d-9bca-4357-8bd0-d3a3ef3092bc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=66a0096d-9bca-4357-8bd0-d3a3ef3092bc) | `183482c0-e44b-4000-b2a7-a0464cd25ae7` | 2 | 257 |
| [SM-0121](../../../tests/web-pc/smoke/SM-0121-quote-peer-question.spec.ts) | [0f8241b4-d11c-48dc-b599-885fc2d385ce](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0f8241b4-d11c-48dc-b599-885fc2d385ce) | `c3767f4b-97c4-41f3-b590-02afe38c98f2` | 2 | 258 |
| [SM-0122](../../../tests/web-pc/smoke/SM-0122-jump-to-matching-group-message.spec.ts) | [6da6470e-7359-4340-b09e-a3e7efd54511](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6da6470e-7359-4340-b09e-a3e7efd54511) | `60b76e2d-8c62-4f1e-a04d-a1b2ca5ba174` | 2 | 261 |
| [SM-0124](../../../tests/web-pc/smoke/SM-0124-find-sent-address-in-group-links.spec.ts) | [dc5df7d8-836a-40b9-930e-b77523a6cf05](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=dc5df7d8-836a-40b9-930e-b77523a6cf05) | `180dd5d8-a315-499d-abb0-5deded92f7ab` | 2 | 264 |
| [SM-0125](../../../tests/web-pc/smoke/SM-0125-peer-sees-group-message.spec.ts) | [2dbd55ff-bee6-4e6f-a880-824dd8de832b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2dbd55ff-bee6-4e6f-a880-824dd8de832b) | `57448c9e-3c46-4997-8cb3-a68446557030` | 2 | 269 |
| [SM-0126](../../../tests/web-pc/smoke/SM-0126-reply-to-group-question.spec.ts) | [a4e92320-0c44-4cf6-99b5-a27ab0bb2269](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a4e92320-0c44-4cf6-99b5-a27ab0bb2269) | `cee80b64-5873-4d0b-be9b-ad2156f8a72f` | 2 | 270 |
| [SM-0127](../../../tests/web-pc/smoke/SM-0127-group-message-clickable-stand-url.spec.ts) | [3eec37aa-b40c-4e63-86de-116134689d28](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3eec37aa-b40c-4e63-86de-116134689d28) | `8129f52f-13d0-432d-9fe7-c8b6be75880f` | 2 | 274 |
| [RG-0196](../../../tests/web-pc/regress/RG-0196-edit-link-in-owned-message.spec.ts) | [08257a21-3233-453c-9ed1-ba93fcc742c4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=08257a21-3233-453c-9ed1-ba93fcc742c4) | `b13a96d4-21a4-40a6-9147-ef695ab953e7` | 2 | 265 |
| [RG-0197](../../../tests/web-pc/regress/RG-0197-last-sent-text-in-inactive-group-row.spec.ts) | [e934bef4-8430-4988-9b04-fb55b357cdad](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e934bef4-8430-4988-9b04-fb55b357cdad) | `66ffaca2-4052-47b9-97ad-03562815af5b` | 2 | 266 |
| [RG-0198](../../../tests/web-pc/regress/RG-0198-new-group-message-time.spec.ts) | [783886d0-d882-40a1-9daa-16db0e367f85](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=783886d0-d882-40a1-9daa-16db0e367f85) | `c2c4fdd3-bf7b-42e4-a94a-49c0af89a0d4` | 2 | 268 |

## DOM-MESSAGE-DIALOG

`group-messages/rendered-group-message.ts`, `group-broadcasts/message-dialog.ts`. Цель — собственная точная строка и её диалог удаления/закрепления. Без исходного сообщения либо с диалогом чужой строки ожидание отказа/отмены отклоняется. Восстановить точный control и проверить подтверждение либо сохранение сообщения у П2 после отмены.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts).

Продуктовая команда — `./run-tests --ids RG-0194,RG-0195,RG-0199,RG-0200,RG-0201 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0194](../../../tests/web-pc/regress/RG-0194-cancel-own-message-deletion.spec.ts) | [be90687c-e331-4e4e-89de-a42d6758f2c8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=be90687c-e331-4e4e-89de-a42d6758f2c8) | `e979e4bd-7994-4ec8-bd28-5be0e9744de5` | 2 | 260 |
| [RG-0195](../../../tests/web-pc/regress/RG-0195-cancel-group-message-pin.spec.ts) | [308304f6-7dd5-4528-84c7-1e7f044b9f7c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=308304f6-7dd5-4528-84c7-1e7f044b9f7c) | `beb4792f-7ea2-478b-b5eb-e144b1edb171` | 2 | 262 |
| [RG-0199](../../../tests/web-pc/regress/RG-0199-open-group-message-delete-dialog.spec.ts) | [27bfe7be-3281-4af7-8bf2-4ed63322eb5c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=27bfe7be-3281-4af7-8bf2-4ed63322eb5c) | `0c7a3c2c-2bcc-4839-8f43-bf01406e9d06` | 2 | 271 |
| [RG-0200](../../../tests/web-pc/regress/RG-0200-peer-sees-message-after-cancel.spec.ts) | [e842e614-6a06-4240-9b88-11a153d269e5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e842e614-6a06-4240-9b88-11a153d269e5) | `7650f9de-6563-4dc5-8cc0-7e93f18fd867` | 2 | 272 |
| [RG-0201](../../../tests/web-pc/regress/RG-0201-open-group-pin-dialog.spec.ts) | [86c73cbc-b81e-4a44-bb9c-2e21dfdf9883](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=86c73cbc-b81e-4a44-bb9c-2e21dfdf9883) | `40ab5a57-dd31-4f24-b5f5-d4f97dfa9b76` | 2 | 273 |

## DOM-BROADCAST

`saved-messages/owned-broadcast.ts`, `owned-broadcast-receipt.ts`. Пустой список на готовой вкладке, точная форма и блокировка сохранения с одним именем. Удалить реальный control или загруженную панель — reject. Восстановить и отдельно доказать нормальный доступ к форме, disabled и отсутствие сохранения.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids RG-0202,RG-0203,RG-0204,RG-0205,RG-0206 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0202](../../../tests/web-pc/regress/RG-0202-open-empty-broadcast-list.spec.ts) | [735323d6-96d0-4818-9268-29b12b686999](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=735323d6-96d0-4818-9268-29b12b686999) | `952a631c-c974-46b0-a8a4-2a2c534e9812` | 1 | 275 |
| [RG-0203](../../../tests/web-pc/regress/RG-0203-cancel-broadcast-configuration.spec.ts) | [10fec03b-639a-4f25-a43b-2f08a2ccff02](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=10fec03b-639a-4f25-a43b-2f08a2ccff02) | `4e28076c-2087-4072-84e3-b17c22cb0f89` | 1 | 276 |
| [RG-0204](../../../tests/web-pc/regress/RG-0204-close-empty-broadcast-list.spec.ts) | [9f3a433c-57e7-4e72-9a08-9cee442650c4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9f3a433c-57e7-4e72-9a08-9cee442650c4) | `a6a75b88-dee0-48de-aeb4-b0b42686fde9` | 1 | 277 |
| [RG-0205](../../../tests/web-pc/regress/RG-0205-open-broadcast-configuration-form.spec.ts) | [71439005-8176-4237-a9fa-c39533286e96](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=71439005-8176-4237-a9fa-c39533286e96) | `424e34e3-6e52-40c0-abbb-4098363f214f` | 1 | 278 |
| [RG-0206](../../../tests/web-pc/regress/RG-0206-broadcast-name-alone-cannot-save.spec.ts) | [9b62e517-9843-41d6-8280-44dde00a1edc](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9b62e517-9843-41d6-8280-44dde00a1edc) | `95031131-e4d6-4470-ac92-88e49f5699c2` | 1 | 279 |

## DOM-FAVORITE-ACTIONS

`saved-messages/favorites.ts`, `owned-favorite-note.ts`. Поиск/календарь, dialog и собственная нота. Тот же текст в чужой ноте или пропавшая история до клика не проходят. Восстановить точный объект и доказать удаление/сохранение после отмены.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts).

Продуктовая команда — `./run-tests --ids RG-0207,RG-0208,RG-0209,RG-0210,RG-0211 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0207](../../../tests/web-pc/regress/RG-0207-open-favorites-search-calendar.spec.ts) | [0976769b-3dee-4765-aa3d-550d58054c64](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0976769b-3dee-4765-aa3d-550d58054c64) | `828d6c75-ad64-44ee-abbb-8cc92e81e4a0` | 1 | 280 |
| [RG-0208](../../../tests/web-pc/regress/RG-0208-delete-own-favorite-note.spec.ts) | [380f88e2-8179-4795-9ce3-8e44e090090c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=380f88e2-8179-4795-9ce3-8e44e090090c) | `d9677305-603e-482a-9c05-227571cac718` | 1 | 281 |
| [RG-0209](../../../tests/web-pc/regress/RG-0209-cancel-clearing-favorites.spec.ts) | [cc694570-06c1-4e6c-a292-365b0d0166cd](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cc694570-06c1-4e6c-a292-365b0d0166cd) | `6894d1a5-a3f8-49d6-bdf9-a6351ab30ce2` | 1 | 282 |
| [RG-0210](../../../tests/web-pc/regress/RG-0210-open-favorite-note-delete-confirmation.spec.ts) | [e80e8e3f-8c9d-44a9-8e98-390f601a2212](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e80e8e3f-8c9d-44a9-8e98-390f601a2212) | `efe110a7-9859-4fd9-9a13-34d57bca6320` | 1 | 283 |
| [RG-0211](../../../tests/web-pc/regress/RG-0211-open-favorites-clear-warning.spec.ts) | [5ec3268c-e6c5-450e-bce1-73a1ef3c348c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ec3268c-e6c5-450e-bce1-73a1ef3c348c) | `0e5b093a-9782-43a1-996e-5c4f147a5783` | 1 | 284 |

## DOM-FAVORITE-MEDIA

`saved-messages/favorites.ts`. Проверить нужный пустой раздел со стабильным заголовком и ready marker. Убрать tab/показать соседнюю пустую область — reject. Восстановить и подтвердить корректный переход по каждой категории.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0212,RG-0213,RG-0214,RG-0215,RG-0216,RG-0217,RG-0218 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0212](../../../tests/web-pc/regress/RG-0212-open-empty-favorite-photos.spec.ts) | [07b49874-040d-426e-86f0-b5bf517e1fe6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=07b49874-040d-426e-86f0-b5bf517e1fe6) | `cdc53288-c544-46f1-802c-422d3fc8c02e` | 1 | 285 |
| [RG-0213](../../../tests/web-pc/regress/RG-0213-open-empty-favorite-files.spec.ts) | [669d9737-49e0-4b5e-a184-0e96e5f70d11](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=669d9737-49e0-4b5e-a184-0e96e5f70d11) | `64cc6b4a-1267-4e3e-b9a7-27b6efc351a7` | 1 | 286 |
| [RG-0214](../../../tests/web-pc/regress/RG-0214-open-empty-favorite-audio.spec.ts) | [146cd6f4-1a8f-43e6-88c2-8451afd86f7a](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=146cd6f4-1a8f-43e6-88c2-8451afd86f7a) | `f2795bad-250c-4623-81db-33fc8b6e0a1f` | 1 | 287 |
| [RG-0215](../../../tests/web-pc/regress/RG-0215-empty-favorite-videos.spec.ts) | [be7dd052-84ce-4b4c-bb10-823d88473ae7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=be7dd052-84ce-4b4c-bb10-823d88473ae7) | `559f2631-b98d-4378-a610-8a8e353437b2` | 1 | 288 |
| [RG-0216](../../../tests/web-pc/regress/RG-0216-empty-favorite-documents.spec.ts) | [aa78bfc6-5c55-4ea4-80bc-d688b3c7ba14](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=aa78bfc6-5c55-4ea4-80bc-d688b3c7ba14) | `6bc1a74b-b55d-4449-8443-84ce8391423a` | 1 | 289 |
| [RG-0217](../../../tests/web-pc/regress/RG-0217-empty-favorite-links.spec.ts) | [2f936044-90a7-44cb-91a2-e98a3fb92043](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2f936044-90a7-44cb-91a2-e98a3fb92043) | `5c59188d-a4c3-47c6-8958-72d313990c24` | 1 | 290 |
| [RG-0218](../../../tests/web-pc/regress/RG-0218-empty-favorite-voice.spec.ts) | [cf8463d6-ad9b-406f-b3c0-92c41b1df45b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cf8463d6-ad9b-406f-b3c0-92c41b1df45b) | `18577be2-3fae-4647-a437-4595db8a5984` | 1 | 291 |

## DOM-MAP-TRANSFORM

`saved-attachments/revisions/d6ce8449858ad949/map.ts`. Карта, доступный ориентир и исходная позиция/масштаб. Неподвижная/не загрузившаяся карта и скрытый marker не подтверждают ожидаемый drag/zoom/snapshot. Восстановить карту и проверить наблюдаемую смену масштаба/местоположения или возврат после отмены, с доступными тайлами.

Продуктовая команда — `./run-tests --ids RG-0219,RG-0220,RG-0221,RG-0222,RG-0223,RG-0224 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0219](../../../tests/web-pc/regress/RG-0219-zoom-in-street-crossings.spec.ts) | [5cd829d9-3d64-4521-ae7f-09225aa38bb9](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5cd829d9-3d64-4521-ae7f-09225aa38bb9) | `960f9048-f0b3-4de7-ab55-8e544dae958a` | 1 | 292 |
| [RG-0220](../../../tests/web-pc/regress/RG-0220-zoom-out-street-crossings.spec.ts) | [1c8de571-f004-4e2e-a0e4-4734386b13eb](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1c8de571-f004-4e2e-a0e4-4734386b13eb) | `cb163927-8593-47a8-89ad-5285894ec613` | 1 | 293 |
| [RG-0221](../../../tests/web-pc/regress/RG-0221-pan-map-street-crossing.spec.ts) | [70eeabe3-8f2a-4052-a588-d0294182d010](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=70eeabe3-8f2a-4052-a588-d0294182d010) | `581b2ebe-08fc-4508-a732-09185b806617` | 1 | 294 |
| [RG-0222](../../../tests/web-pc/regress/RG-0222-drag-marker-to-neighbor-street.spec.ts) | [76bd6057-dbf1-4638-a381-705fe376b0b2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=76bd6057-dbf1-4638-a381-705fe376b0b2) | `c8264916-3c8b-4c1e-96b7-e0395be2c5a8` | 1 | 295 |
| [RG-0223](../../../tests/web-pc/regress/RG-0223-marker-stays-on-public-landmark.spec.ts) | [7415cf24-95f8-4c73-b2d0-4c858cdf7474](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7415cf24-95f8-4c73-b2d0-4c858cdf7474) | `8f7fdd3b-fe94-4f74-8011-488ecbbb4649` | 1 | 296 |
| [RG-0224](../../../tests/web-pc/regress/RG-0224-cancel-moved-marker.spec.ts) | [86c6719a-36f1-4f88-ab9b-c567978fb6d0](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=86c6719a-36f1-4f88-ab9b-c567978fb6d0) | `9060f681-63c4-4a90-a1da-03982a5d0faf` | 1 | 297 |

## DOM-EMOJI

`chat-map/emoji-draft.ts`, `message-composer` по назначению. Иные category/символы, неотправленный draft, повторный порядок. Убрать picker/редактор либо положить похожий символ в старую строку — reject. Вернуть контроль и подтвердить последовательность вставки, удаления, отправки или точный приём у второй роли.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts) — смежная навигация палитры. [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts).

Продуктовая команда — `./run-tests --ids RG-0225,RG-0226,RG-0227,RG-0228,RG-0229,RG-0233,RG-0234,RG-0235,RG-0236 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0225](../../../tests/web-pc/regress/RG-0225-scroll-emoji-grid-by-row.spec.ts) | [0c101550-53e3-4d6a-b363-1a8e7873f2a5](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0c101550-53e3-4d6a-b363-1a8e7873f2a5) | `29f118e6-7c15-44e2-a89e-2797a95af0ee` | 1 | 301 |
| [RG-0226](../../../tests/web-pc/regress/RG-0226-open-animals-emoji-category.spec.ts) | [c788b04d-9410-4ad6-8b35-578132b9be66](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c788b04d-9410-4ad6-8b35-578132b9be66) | `08e41eee-3c70-4823-850b-1b71e067605f` | 1 | 302 |
| [RG-0227](../../../tests/web-pc/regress/RG-0227-single-emoji-not-yet-sent.spec.ts) | [5656679f-3a05-414b-9e4e-cd7545ae7fe4](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5656679f-3a05-414b-9e4e-cd7545ae7fe4) | `58fb3927-03ae-447e-b3dd-b0c69661599d` | 1 | 303 |
| [RG-0228](../../../tests/web-pc/regress/RG-0228-append-two-emoji-in-order.spec.ts) | [2b1bdcc6-435a-4a21-98f4-74db548bf602](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=2b1bdcc6-435a-4a21-98f4-74db548bf602) | `ecf7023b-ef14-4b73-9bf9-9504ebf2fb8d` | 1 | 304 |
| [RG-0229](../../../tests/web-pc/regress/RG-0229-backspace-after-emoji.spec.ts) | [1e35dceb-f4b7-42e0-9626-c3c57c24a739](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1e35dceb-f4b7-42e0-9626-c3c57c24a739) | `d40c447c-adf7-4113-af81-301f77b2df22` | 1 | 305 |
| [RG-0233](../../../tests/web-pc/regress/RG-0233-send-single-emoji-and-clear-draft.spec.ts) | [835abcdf-ab2d-4c95-a3d9-635db0753a5d](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=835abcdf-ab2d-4c95-a3d9-635db0753a5d) | `13dbe94f-55f2-4d2c-9af4-6648e6497296` | 1 | 306 |
| [RG-0234](../../../tests/web-pc/regress/RG-0234-receive-winking-emoji-from-sender.spec.ts) | [9087d29e-5d54-4c6f-8ab8-b8b0c7e1a8b6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9087d29e-5d54-4c6f-8ab8-b8b0c7e1a8b6) | `64d2ccd4-301e-46d6-916d-aefa86d2a3c9` | 2 | 307 |
| [RG-0235](../../../tests/web-pc/regress/RG-0235-return-to-first-emoji-row.spec.ts) | [c4d109bc-afb1-4468-9f21-71d0e5d8a59e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=c4d109bc-afb1-4468-9f21-71d0e5d8a59e) | `c1c2504f-c624-42a1-993f-b457273b92b2` | 1 | 316 |
| [RG-0236](../../../tests/web-pc/regress/RG-0236-return-to-smileys-category.spec.ts) | [a6864268-9fc9-4094-a2e4-2f4ae68cea3e](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a6864268-9fc9-4094-a2e4-2f4ae68cea3e) | `7919d1ea-a49a-4104-ac2d-c6b21426a263` | 1 | 317 |

## DOM-PRIVATE-READ

`personal-messages/private-text.ts`, `group-notifications/group-management.ts`, `chat-map/new-private-message.ts`. Исходное unread на отправленном точном message, статус после открытия П2. Пустой список, закрытый/P1 chat или прочитанное старое сообщение должны отклоняться. Восстановить видимую строку и проверить обусловленный переход.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/chat-history-tail.test.ts](../../../automation/checks/chat-history-tail.test.ts).

Продуктовая команда — `./run-tests --ids RG-0244,RG-0245 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0244](../../../tests/web-pc/regress/RG-0244-read-status-changes-after-recipient-opens-message.spec.ts) | [9d9e84d3-72bb-4991-b4f8-57f68b16e5ad](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9d9e84d3-72bb-4991-b4f8-57f68b16e5ad) | `4e1e7ab7-2d66-4e91-b09f-e787ac4aba46` | 2 | 310 |
| [RG-0245](../../../tests/web-pc/regress/RG-0245-verify-message-unread-before-recipient-opens-chat.spec.ts) | [33aa4ad5-8b43-4aad-8983-b1e9822f8b73](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=33aa4ad5-8b43-4aad-8983-b1e9822f8b73) | `de8b93d0-b109-4033-b120-8f5f94a5e7cb` | 2 | 311 |

## DOM-STICKER-SEND

`personal-messages/revisions/ced2697c23d8abcc/sent-sticker.ts`, `personal-messages/ordered-sticker-selection.ts`. Один выбор → ровно соответствующая карточка и файл/изображение у П2. Ожидаемый порядок. Удалить точный выбор или показать старую/дублированную карточку — reject. Восстановить selection и проверить именно новые строки.

Служебные проверки — [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts), [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts).

Продуктовая команда — `./run-tests --ids RG-0247,RG-0248,RG-0249 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0247](../../../tests/web-pc/regress/RG-0247-click-one-sticker-sends-one-message.spec.ts) | [e2ac76c2-d35e-4c33-ac56-7b6e5631fec8](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e2ac76c2-d35e-4c33-ac56-7b6e5631fec8) | `64b97a46-798d-47c6-b093-8712a002d7d5` | 1 | 313 |
| [RG-0248](../../../tests/web-pc/regress/RG-0248-recipient-sees-same-sticker-image.spec.ts) | [92083856-3cde-4690-b1e1-84b72241f74f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=92083856-3cde-4690-b1e1-84b72241f74f) | `95ae4a55-93d4-4ebd-8c3e-d013f68a0a5b` | 2 | 314 |
| [RG-0249](../../../tests/web-pc/regress/RG-0249-receive-monster-and-panda-in-order.spec.ts) | [4cf443b5-5854-4a91-85b7-4e88ca089a3c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4cf443b5-5854-4a91-85b7-4e88ca089a3c) | `6ea275b3-2760-4341-a36e-3be116bb58fd` | 2 | 315 |

## DOM-CREATION-PERMISSIONS

`creation-permissions/options.ts`. Исходное видимое состояние каждого точного control перед переключением и устойчивое состояние в форме после возврата/сохранения. Убрать целевой control и оставить соседний с тем же состоянием — reject. Восстановить, проверить независимость реакции/устройств и реальное условие доступности каждого пункта.

Служебные проверки — [automation/checks/saved-reaction-permissions.test.ts](../../../automation/checks/saved-reaction-permissions.test.ts), [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts).

Продуктовая команда — `./run-tests --ids RG-0250,RG-0251,RG-0252,RG-0253,RG-0254,RG-0255,RG-0256,RG-0257,RG-0258,RG-0259 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0250](../../../tests/web-pc/regress/RG-0250-moderated-mail-and-requests.spec.ts) | [5edc5072-06a3-45ff-b01b-3c597945b33f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5edc5072-06a3-45ff-b01b-3c597945b33f) | `8a3b6198-103f-48cf-b341-589fe3b1d479` | 1 | 320 |
| [RG-0251](../../../tests/web-pc/regress/RG-0251-moderation-hides-silent-setting.spec.ts) | [5ec4bc21-ff0d-494c-bd40-7b2f181c27bb](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=5ec4bc21-ff0d-494c-bd40-7b2f181c27bb) | `3c470eff-f674-404c-b465-c799e8fee8af` | 1 | 321 |
| [RG-0252](../../../tests/web-pc/regress/RG-0252-disable-link-hides-duration.spec.ts) | [69c51e1c-7b4a-4ef2-96d7-8decd3d1085c](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=69c51e1c-7b4a-4ef2-96d7-8decd3d1085c) | `d14bbc13-2c99-45f5-b0ab-9ea1a1582890` | 1 | 322 |
| [RG-0253](../../../tests/web-pc/regress/RG-0253-disable-secure-chat-clears-mobile.spec.ts) | [cf0a36e2-30e8-481f-a7f6-10b171acb684](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=cf0a36e2-30e8-481f-a7f6-10b171acb684) | `47acbef3-b5b4-46d7-acc0-ca19608ef8de` | 1 | 324 |
| [RG-0254](../../../tests/web-pc/regress/RG-0254-moderated-hand-permission.spec.ts) | [1da8bc1b-d267-493e-9961-34f3490e37c2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=1da8bc1b-d267-493e-9961-34f3490e37c2) | `765fa716-d632-4087-adf8-1faea8b0fe9c` | 1 | 325 |
| [RG-0255](../../../tests/web-pc/regress/RG-0255-independent-reaction-switches.spec.ts) | [e2f51c3c-6e47-44cf-8234-6104ff17563f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e2f51c3c-6e47-44cf-8234-6104ff17563f) | `f8b0454f-11c9-4574-a5aa-9d0d16ba175d` | 1 | 326 |
| [RG-0256](../../../tests/web-pc/regress/RG-0256-persist-guest-and-email.spec.ts) | [e313ed94-af4e-48e1-9ee0-a5f7046442ad](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e313ed94-af4e-48e1-9ee0-a5f7046442ad) | `2293170e-04d1-4912-bac0-3b67f7dd665b` | 1 | 327 |
| [RG-0257](../../../tests/web-pc/regress/RG-0257-mobile-restricted-without-secure-chat.spec.ts) | [e43ee846-5c1e-4c75-89bc-73cad2d40f34](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=e43ee846-5c1e-4c75-89bc-73cad2d40f34) | `58866558-90c0-4de6-adbf-01cf2147dcec` | 1 | 328 |
| [RG-0258](../../../tests/web-pc/regress/RG-0258-secure-chat-requires-mobile.spec.ts) | [d25ce749-8db9-4659-a231-5e96cc088397](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=d25ce749-8db9-4659-a231-5e96cc088397) | `19ca83cd-2565-477f-b580-fce28b1ab4f2` | 1 | 319 |
| [RG-0259](../../../tests/web-pc/regress/RG-0259-link-duration-survives-back.spec.ts) | [b655da62-4e0b-4c17-a90f-759ad10742ed](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=b655da62-4e0b-4c17-a90f-759ad10742ed) | `7f044fd2-b5c3-4eea-adc5-75f22444babb` | 1 | 323 |

## DOM-CREATION-OPTION

`creation-options/group-creation.ts`, `conferences/group.ts`, helpers точной формы в назначении. Стартовое состояние, не исчезнувшее из-за неправильной формы, и сохранённо/восстановлено назначенное значение. Control отсутствует перед изменением или состояние наблюдается в другом dialog — reject. Вернуть правильный control и выполнить штатную навигацию.

Служебные проверки — [automation/checks/current-dialogs.test.ts](../../../automation/checks/current-dialogs.test.ts), [automation/checks/saved-reaction-permissions.test.ts](../../../automation/checks/saved-reaction-permissions.test.ts).

Продуктовая команда — `./run-tests --ids RG-0260,RG-0261,RG-0262,RG-0266,RG-0278 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0260](../../../tests/web-pc/regress/RG-0260-restore-unmoderated-group-hide-setting.spec.ts) | [a0d1513f-e858-4adb-8518-8b4df7d52991](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=a0d1513f-e858-4adb-8518-8b4df7d52991) | `f6c0be0a-4a57-4cf6-af0a-c8ab1dffbfe6` | 1 | 330 |
| [RG-0261](../../../tests/web-pc/regress/RG-0261-enable-raised-hands-for-everyone.spec.ts) | [9b9e72a8-9076-4571-b2ad-c4468d82d5a7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=9b9e72a8-9076-4571-b2ad-c4468d82d5a7) | `fdaa18a2-7995-4e1e-920b-a90cc70bb80e` | 1 | 331 |
| [RG-0262](../../../tests/web-pc/regress/RG-0262-unmoderated-group-hides-raised-hands-setting.spec.ts) | [79106439-7a71-464d-97fa-f1df9fa7dec6](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=79106439-7a71-464d-97fa-f1df9fa7dec6) | `c6487e30-c184-4552-87c4-9ce8495fdef9` | 1 | 332 |
| [RG-0266](../../../tests/web-pc/regress/RG-0266-unmoderated-group-hide-silent-participants-default.spec.ts) | [6dbf7665-9a76-4037-80d1-53544c497467](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=6dbf7665-9a76-4037-80d1-53544c497467) | `1a2ab1e8-5cfd-4a0a-ba67-f39a868b2020` | 1 | 329 |
| [RG-0278](../../../tests/web-pc/regress/RG-0278-reopen-group-link-validity-settings.spec.ts) | [0ebddc22-7179-4f5f-a4ad-160a014d6ada](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=0ebddc22-7179-4f5f-a4ad-160a014d6ada) | `13c9a910-5307-4153-bf28-cbf2acac15cb` | 1 | 347 |

## DOM-CREATION-DESCRIPTION

`creation-options/group-creation.ts`, `creation-options/generated-room.ts`, `generated-name.ts`. Неверный счётчик, покинутый wizard или уже существующее имя отвергаются. Восстановить нужную форму/поле и проверить наблюдаемое имя, предел, удаление символа и сохранность состояния при возврате там, где это нужно.

Служебные проверки — [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts), [automation/checks/assertion-contracts.test.ts](../../../automation/checks/assertion-contracts.test.ts) — рядом с форматом generated name.

Продуктовая команда — `./run-tests --ids RG-0265,RG-0279,RG-0289,RG-0290 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0265](../../../tests/web-pc/regress/RG-0265-retain-group-name-and-description-on-back.spec.ts) | [ab795f16-5797-4819-bba6-18e096e766f2](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=ab795f16-5797-4819-bba6-18e096e766f2) | `df2ec04a-740f-4bb3-8a9b-65e926171928` | 1 | 336 |
| [RG-0279](../../../tests/web-pc/regress/RG-0279-empty-group-name-generated-on-creation.spec.ts) | [098bdcdf-3e18-42d2-884d-cf02554a4c0f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=098bdcdf-3e18-42d2-884d-cf02554a4c0f) | `b8c02cb2-d6d5-4e2b-9f80-7e1661026863` | 2 | 348 |
| [RG-0289](../../../tests/web-pc/regress/RG-0289-description-refuses-221st-letter.spec.ts) | [f411e06d-e3b6-4bbd-adc4-be44e2cd6e4b](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f411e06d-e3b6-4bbd-adc4-be44e2cd6e4b) | `b5cd4d11-9257-4aea-923e-0208734c9f03` | 1 | 358 |
| [RG-0290](../../../tests/web-pc/regress/RG-0290-description-delete-updates-counter.spec.ts) | [038d259d-ec2a-4997-a0b0-6c509c418065](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=038d259d-ec2a-4997-a0b0-6c509c418065) | `0d4b57b3-d684-4282-8b35-9374367715b6` | 1 | 359 |

## DOM-CHAT-LIST

`chat-list/group-list.ts` и `group-notifications/group-management.ts`. Только собственный tile, контрольная соседняя группа, явный read/pin/unpin и точный unread marker. Убрать tile целиком или показать маркер лишь на другом tile — reject. Восстановить, проверить действие и состояние до/после.

Служебные проверки — [automation/checks/reveal-incoming-row.test.ts](../../../automation/checks/reveal-incoming-row.test.ts), [automation/checks/visible-values-contracts.test.ts](../../../automation/checks/visible-values-contracts.test.ts).

Продуктовая команда — `./run-tests --ids RG-0280,RG-0281,RG-0282,RG-0283 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0280](../../../tests/web-pc/regress/RG-0280-mark-only-own-group-read.spec.ts) | [04c7d19b-8071-4e19-bd0f-9a302b6a3d0f](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=04c7d19b-8071-4e19-bd0f-9a302b6a3d0f) | `a1a6ff98-c3fa-4775-822f-55f13178b74e` | 2 | 349 |
| [RG-0281](../../../tests/web-pc/regress/RG-0281-pin-own-group-in-chat-list.spec.ts) | [4acfe582-edcb-494a-a413-0389d1438c33](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4acfe582-edcb-494a-a413-0389d1438c33) | `90d0f41f-11c8-4ae7-8a20-f7e8f5eb88c8` | 2 | 350 |
| [RG-0282](../../../tests/web-pc/regress/RG-0282-unpin-own-group-and-keep-tile.spec.ts) | [7e32f2b1-7244-4a6c-b6db-694624635913](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=7e32f2b1-7244-4a6c-b6db-694624635913) | `f8ac9325-85a5-47a5-ab44-297763af5a69` | 2 | 351 |
| [RG-0283](../../../tests/web-pc/regress/RG-0283-unopened-group-shows-new-message-count.spec.ts) | [f8c9bffd-1e9d-45e9-b5df-7f8088765896](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=f8c9bffd-1e9d-45e9-b5df-7f8088765896) | `0e8f887e-61a4-4e67-b104-689628311eaa` | 2 | 352 |

## DOM-DOUBLE-CREATE

`group-details/revisions/e46747c0da96503e/double-create.ts`, `creation-options/group-creation.ts`. Один подтверждённый объект после двойного действия, независимо у П1 и П2 по UUID. Без работающей кнопки, при исчезнувшем group list или при двух target tiles отклонить. Восстановить кнопку и подтвердить одну правильную группу.

Служебные проверки — [automation/checks/cross-browser-accounts.test.ts](../../../automation/checks/cross-browser-accounts.test.ts). Отдельного продуктового контракта на count здесь нет.

Продуктовая команда — `./run-tests --ids RG-0286,RG-0291 --browsers all --local`.

| ID / общий spec | Ручная строка | UUID реестра | Роли | Карта |
|---|---|---|---:|---:|
| [RG-0286](../../../tests/web-pc/regress/RG-0286-double-create-owner-single-group.spec.ts) | [4d4fb4df-2676-4aa5-8cee-b43772551aca](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=4d4fb4df-2676-4aa5-8cee-b43772551aca) | `8d505e13-2e9e-4803-ae2b-e3d493c3408a` | 2 | 355 |
| [RG-0291](../../../tests/web-pc/regress/RG-0291-double-create-peer-single-group.spec.ts) | [3ef88625-0780-4d65-93ab-1717ffa398d7](https://juxtaboard.com/projects/oVQ5He/navigator?explorerMode=docs&docId=3288&rowId=3ef88625-0780-4d65-93ab-1717ffa398d7) | `9d98f64b-dcf1-4ecd-8292-cac3eee031b1` | 2 | 360 |
