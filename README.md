<div align="center">

<img src="frontend/public/logo.svg" alt="EduPlatform Logo" width="88" height="88" />

# EduPlatform

**Бесплатная интерактивная образовательная экосистема для равного доступа к качественному образованию — 10 интерактивных 3D-лабораторий, курсы на 1000 уровней (Кыргызский, Английский, Python), BilimLingua (Кыргызтест + IELTS), Э-Күндөлүк по стандартам КР, VS Code с Python и PostgreSQL 18 прямо в браузере, 2D/3D доска и образовательные симуляторы.**

[![Live Production](https://img.shields.io/badge/Live_Production-edu.kwskgz7d.beget.tech-2563EB?style=for-the-badge&logo=caddy&logoColor=white)](https://edu.kwskgz7d.beget.tech)
[![Readiness](https://img.shields.io/badge/API-Beget_VPS_ASGI-0F172A?style=for-the-badge&logo=django&logoColor=white)](https://edu.kwskgz7d.beget.tech/api/health/ready/)
[![Languages](https://img.shields.io/badge/UI-RU_%C2%B7_KG_%C2%B7_EN-0EA5E9?style=for-the-badge)](https://edu.kwskgz7d.beget.tech)
[![Accessibility](https://img.shields.io/badge/WCAG_AAA-%D0%93%D0%9E%D0%A1%D0%A2_%D0%A0_52872-10B981?style=for-the-badge)](https://edu.kwskgz7d.beget.tech)

[![React 18](https://img.shields.io/badge/React_18-TypeScript_5-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Django 5](https://img.shields.io/badge/Django_5-DRF_%2B_Channels-092E20?style=flat-square&logo=django&logoColor=white)](https://www.djangoproject.com/)
[![PostgreSQL 18](https://img.shields.io/badge/PostgreSQL_18-WASM_Worker-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://pglite.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL_3D-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Pyodide](https://img.shields.io/badge/Pyodide-Python_WASM-3776AB?style=flat-square&logo=python&logoColor=white)](https://pyodide.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Responsive-38BDF8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)

[Онлайн-платформа](https://edu.kwskgz7d.beget.tech) · [Обзор модулей](#-возможности-платформы) · [Скриншоты](#-внутри-платформы) · [Быстрый старт](#-быстрый-старт) · [Архитектура](ARCHITECTURE.md) · [Runbook прода](docs/RUNBOOK.md) · [Безопасность](SECURITY.md) · [Changelog](CHANGELOG.md)

</div>

---

> **Продакшен:** [edu.kwskgz7d.beget.tech](https://edu.kwskgz7d.beget.tech) · **Readiness:** [`/api/health/ready/`](https://edu.kwskgz7d.beget.tech/api/health/ready/) · **OpenAPI:** `/api/docs/`  
> **Демо-доступ:** логин `demo` · пароль `demo1234` · Гости сразу видят полноэкранную презентацию платформы, авторизованные пользователи — свой рабочий дашборд.

---

## 🌍 Миссия: доступное образование для каждого ребёнка

EduPlatform решает проблему **неравного доступа к образованию** в Кыргызстане — прежде всего для детей из отдалённых и высокогорных сёл, малообеспеченных семей, учеников на домашнем обучении и детей с особыми образовательными потребностями, у которых нет возможности посещать школу, платные курсы, школьные лаборатории или нанимать репетиторов:

- **0 сом за доступ и 0 установки:** всё работает прямо в браузере на обычном смартфоне или бюджетном ноутбуке, включая офлайн-кэш (PWA).
- **Замена репетитора и платных курсов:** 1000-уровневые курсы (Кыргызский, Английский, Python), тренажёры Кыргызтест A1–C1 и IELTS Academic A1–C2 с мгновенной проверкой и объяснениями.
- **Виртуальные 3D-лаборатории вместо дорогого оборудования:** 10 интерактивных 3D-симуляторов по физике, химии, биологии, географии, информатике и экономике.
- **Инклюзивность:** 3 языка интерфейса (**Кыргызча / Русский / English**) и полноценный режим для слабовидящих (**ГОСТ Р 52872 / WCAG AAA**).

---

## 🆕 Что нового

- 🔬 **10 интерактивных 3D-лабораторий (`/labs-3d`).** Полноэкранные WebGL-лаборатории на Three.js: физика (оптика/механика), химия (молекулы/реакции), биология (клетка с органеллами, строение дерева и дендрохронология по годовым кольцам), география (слои Земли и извержение вулкана), устройство компьютера (CPU/RAM/GPU/SSD в 3D) и экономика государства.
- 🦉 **Интерактивные курсы как Duolingo (1000 уровней, A1→C2).** Пошаговое обучение кыргызскому языку, английскому языку и Python с теорией перед практикой, встроенным редактором кода с автотестами (как LeetCode), озвучкой/говорением, сердечками, XP и сертификатами.
- 🏛️ **«ЭС: Симулятор Президента» (`/games/president-sim`).** Полноценная экономико-геополитическая стратегия с реальной офлайн-картой мира (**Natural Earth 110m**), фокусом на Центральную Азию, мгновенным 4-шаговым прогнозом «что будет, если поднять цены/налоги», биржей, строительством, законами, армией, песочницей и 6-шаговой интерактивной экскурсией.
- 🗣️ **BilimLingua (Кыргызтест A1–C1 + IELTS Academic A1–C2).** Фонетический тренажёр кыргызских звуков `ө / ү / ң` (16-порядковый LPC-анализ формант `F1/F2/F3`, шкала Барка и детектор назальности), экзамены с проверкой эссе, диалогов и говорения (диктовка голосом + печать TRF-сертификата) и синхронизация результатов в портфолио.
- 📓 **Э-Күндөлүк (Электронный журнал и единый дневник по стандартам КР).** Календарный журнал с 6 официальными типами работ и весами МОиН КР, двойными оценками (`5/4`), режимом быстрого штампа и клавиатурного ввода, посещаемостью (`НБ / Опоз / Бол / Уваж`), четвертными/годовыми/экзаменационными оценками (авторасчёт, правило `<3` оценок, блокировка четверти), официальной аналитикой **Чейрек Отчет** (`% качества`, `% успеваемости`, `% СОУ` Симонова, CSV-экспорт), кабинетом классного руководителя (**Мой класс**: табель, подгруппы, характеристики), справочником **БОП/БУП** и единым дневником ученика и родителя с серверной синхронизацией отметок ДЗ (`HomeworkCheck`).
- 🧩 **«БАГ = ФИЧА» — генератор v4.** 60 авторских архетипов, «Хардкор» по умолчанию, цикл из **22 уровней без повторов**, память на 12 раскладок и 6 архетипов — переживает F5. Плюс редактор собственных уровней.
- 🏔️ **«Кыргыз Монополия» 3D.** 7 областей + Бишкек VIP, 3D-кубики, аэропорты, Токтогульская ГЭС, юрты и курорты, аукционы и джекпот на джайлоо; игра с ботами или 2–4 игрока на одном экране.
- 🛡️ **Центр управления школой.** Роли и пользователи, привязка «родитель–ученик» по 6-значному коду, модерация классов/уроков/тестов, журнал аудита и управление активными сессиями.
- 🐍 **Python в браузере + офлайн-режим.** Pyodide с шимами `tkinter` / `turtle` / `pygame`, `numpy`, `pandas`, `matplotlib`; PWA-кэш оболочки, уроков, тестов и API.

---

## 📸 Внутри платформы

<table>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/about/lessons_live.webp" alt="Конструктор уроков и встроенная читалка PDF/DOCX/Excel" />
      <br /><sub><b>Конструктор уроков</b> — встроенный просмотр PDF HD, Word, Excel и презентаций</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/about/classes_live.webp" alt="Классы как Google Classroom и платные курсы с QR банка" />
      <br /><sub><b>Классы (Classroom)</b> — задания, журнал-матрица, посещаемость и QR-оплата</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/about/board_live.webp" alt="Интерактивная доска 2D/3D с построителем графиков" />
      <br /><sub><b>Доска 2D / 3D</b> — настраиваемое перо, графики функций и 3D-стереометрия</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/about/sql_live.webp" alt="SQL-лаборатория PostgreSQL 18 в браузере" />
      <br /><sub><b>SQL-лаборатория</b> — настоящий PostgreSQL 18 в браузере (Web Worker + ER-схема)</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/about/editor_live.webp" alt="VS Code IDE в браузере" />
      <br /><sub><b>VS Code IDE</b> — Python, JS, HTML/CSS, живой терминал и предпросмотр</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/about/games_live.webp" alt="Живые школьные игры: Кыргыз Монополия, БАГ = ФИЧА, Мафия Live, Аркан тартыш" />
      <br /><sub><b>Игры Live · 15 режимов</b> — Кыргыз Монополия, БАГ = ФИЧА, Мафия, Аркан, Блокада, Квиз</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/about/bugfeature_live.webp" alt="БАГ = ФИЧА — процедурный генератор уровней v4" />
      <br /><sub><b>«БАГ = ФИЧА» · генератор v4</b> — 60 архетипов, хардкор по умолчанию, 22 уровня без повторов</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/about/monopoly_live.webp" alt="Кыргыз Монополия 3D — настройка партии" />
      <br /><sub><b>«Кыргыз Монополия» 3D</b> — 7 областей + Бишкек VIP, 3D-кубики, юрты, аукционы</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="frontend/public/about/parent_live.webp" alt="Кабинет родителя: оценки, посещаемость, чат с учителями" />
      <br /><sub><b>Кабинет родителя</b> — привязка по коду, оценки, посещаемость, чат и отчёты</sub>
    </td>
    <td width="50%" align="center">
      <img src="frontend/public/about/school_admin_live.webp" alt="Центр управления школой: роли, модерация, аудит" />
      <br /><sub><b>Центр управления школой</b> — роли, модерация контента, аудит и сессии</sub>
    </td>
  </tr>
</table>

---

## ✨ Возможности платформы

### 📚 Обучение и контент
- **Уроки-конструктор + ридер всех форматов** — сборка урока из блоков (текст, файлы, презентации, тесты, код, доска, видео) с автосохранением черновика. Встроенная читалка открывает **все страницы PDF в HD**, **DOCX / Word (.doc)**, **Excel (.xlsx, .xls, .csv)**, **TXT/MD**, **фото** и **PPTX** прямо внутри урока без скачивания.
- **Презентации как PowerPoint** — 14 фигур, таблицы, диаграммы, переходы, слайд-шоу. Импорт `.pptx` / `.pdf` 1-в-1 + режим **«Оригинал»** (PDF-двойник через LibreOffice) и тоггл **«Конструктор»** для мгновенного редактирования.
- **Мини-Word** — постраничный редактор документов с таблицами, изображениями, разрывами страниц, импортом/экспортом `.docx`, печатью и озвучкой.

### 🏫 Управление классами, Э-Күндөлүк и проверка знаний
- **Э-Күндөлүк (Электронный журнал + Единый дневник)** — календарная сетка уроков, 6 типов работ с весами (`1.0×–2.0×`), двойные оценки (`5/4`), быстрый штамп и клавиатура, синхронизация оценок из онлайн-тестов в 1 клик, четвертные/годовые/экзаменационные оценки с правилом `<3` оценок, официальный **Чейрек Отчет** (`% качества`, `% успеваемости`, `% СОУ`, динамика I–IV четвертей, экспорт в Excel/CSV), кабинет классного руководителя (табель, подгруппы, характеристики), справочник **БОП/БУП** (11/12-летняя программа КР) и единый адаптивный дневник ученика и родителя (расписание, задания классов, оценки, карточный табель на телефоне, отметки выполнения ДЗ с синхронизацией через БД).
- **Классы как Google Classroom + платные курсы** — вступление по 6-значному коду, задания с дедлайнами, журнал-матрица `ученик × задание`, посещаемость, расписание, лента объявлений с комментариями, автоотчёт и **платные курсы с прямым QR-кодом банка** (Мбанк / О!Деньги / Элсом) и подтверждением чеков учителем.
- **Тесты с античитом и защитой от скриншотов** — 4 типа вопросов, таймер на вопрос, автогенерация по теме и **усиленный прокторинг (`shotGuard`)**: персональный водяной знак, контроль смены вкладки/окна, блокировка копирования, печати и `PrintScreen`.
- **Центр управления школой** — роли `ученик / учитель / родитель / админ`, создание и блокировка пользователей, сброс паролей, привязка родителей по 6-значному коду, модерация классов, уроков и тестов, журнал аудита и управление активными сессиями.

### 💻 Практика: код, SQL и доска
- **Интерактивная доска 2D / 3D** — движок `tldraw` с настраиваемым карандашом и маркером (`1–40 px`, произвольный HEX-цвет), фоны (клетка, линейка, точки, меловая доска), **живой построитель математических графиков и осей**, лазерная указка и **3D-режим «Стереометрия»** на `Three.js` с кнопкой *«Снимок → 2D»*.
- **PostgreSQL 18 SQL-лаборатория** — полноценная СУБД на `PGlite` (WASM) в отдельном **Web Worker** (без подвисаний интерфейса, отклик ~9 ms), визуальная ER-схема, `EXPLAIN ANALYZE`, готовые датасеты и практические задачи с автопроверкой и записью оценок в журнал.
- **VS Code IDE (Python, JS, HTML, CSS)** — редактор `Monaco`, до 99 файлов, загрузка изображений в проект, живой интерактивный WebSocket-терминал (`input()`), изолированная песочница, live HTML-превью и автопроверка заданий. **Python работает и прямо в браузере** через `Pyodide`: `numpy`, `pandas`, `matplotlib`, `tkinter` / `turtle` / `pygame`-шимы — без бэкенда и без установки.
- **PWA и офлайн-режим** — Service Worker кэширует оболочку, шрифты, иконки, уроки, тесты, классы и медиа; HTML отдаётся network-first, чтобы новый деплой подхватывался сразу, а API-кэш очищается при выходе.

### 🎮 Живые командные игры (15 режимов)
- **«Кыргыз Монополия» 3D** — экономическая бродилка по всем 7 областям Кыргызстана и Бишкеку VIP: 3D-кубики, аэропорты, Токтогульская ГЭС, юрты и курорты, аукционы, залог и джекпот на джайлоо. Партия с ботами или 2–4 игрока на одном экране.
- **«БАГ = ФИЧА» — генератор v4** — логическая головоломка без викторин: правила мира лежат на полу как pushable-блоки (`WALL = STOP`, `NOT`, `AND`, `FLOAT`). 60 авторских архетипов, «Хардкор» по умолчанию, цикл из 22 уровней без повторов, память раскладок после F5 и редактор своих уровней.
- **Школьная Мафия Live (PIN + QR)** — реальная WebSocket-игра на весь класс как Kahoot: ученики заходят со смартфонов, получают секретные роли (*Мафия, Дон, Доктор, Шериф, Мирные*), делают ночные ходы и голосуют днём; у учителя есть **режим проектора**, скрывающий роли на доске.
- **Командные и учебные игры** — **Аркан тартыш** (2 команды + перетягивание каната), **Билим-Квиз Live**, **Блокада (Quoridor)**, **Храбрый фермер 3D** (`Three.js`), **Спринт печати**, **Математическая битва**, **Виселица**, **Найди слово**, **Быстрые пары**, **Тренировка памяти**, **Соедини четыре** и **Музыкальная память**. Свой WebAudio-синтезатор и звуковая палитра.

### 🌍 Языки, адаптивность и доступность
- **Полный адаптив** — выверенная работа на смартфонах (`375px`), планшетах (`768px`), ноутбуках и интерактивных досках.
- **3 языка интерфейса** — **Русский**, **Кыргызча**, **English** (включая динамический автоперевод интерфейса и переключение на лету).
- **Режим для слабовидящих (ГОСТ Р 52872 / WCAG AAA)** — 4 контрастные схемы, масштаб шрифта 100–200%, межбуквенный и межстрочный интервал, встроенная озвучка и полная совместимость с `NVDA / JAWS / VoiceOver`.

---

## ⚖️ Сравнение с аналогами

| Возможность | EduPlatform | Google Classroom | Kahoot | Moodle |
|---|:---:|:---:|:---:|:---:|
| Конструктор уроков + встроенный PDF HD / Word / Excel | ✅ | ➖ | ❌ | ➖ |
| Классы, журнал, посещаемость и QR-оплата курсов | ✅ | ➖ | ❌ | ➖ |
| Э-Күндөлүк (стандарты КР, веса, СОУ, табель, единый дневник) | ✅ | ❌ | ❌ | ❌ |
| Тесты с защитой от скриншотов и автогенерацией | ✅ | ❌ | ➖ | ➖ |
| Интерактивная 2D/3D доска + построитель графиков | ✅ | ❌ | ❌ | ❌ |
| VS Code IDE (Python/JS/HTML) + PostgreSQL 18 в браузере | ✅ | ❌ | ❌ | ❌ |
| Живые игры класса: Мафия Live, Квиз, Монополия, БАГ = ФИЧА | ✅ | ❌ | ➖ | ❌ |
| Процедурная генерация уровней без повторов | ✅ | ❌ | ❌ | ❌ |
| Центр управления школой: роли, модерация, аудит | ✅ | ➖ | ❌ | ➖ |
| Кыргызский, русский и английский + режим ГОСТ Р 52872 | ✅ | ➖ | ❌ | ➖ |
| 0 сом школам, без установки и платных лицензий | ✅ | ➖ | ❌ | ✅ |

---

## 🛠 Технологический стек

| Слой | Технологии |
|---|---|
| **Frontend** | React 18, TypeScript 5.5, Vite 5, Tailwind CSS, Lucide Icons, PWA / Service Worker |
| **Интерактивные движки** | Monaco Editor, tldraw (custom PenStroke + GraphBuilder), Three.js (WebGL 3D), Pyodide (Python WASM + tkinter/turtle/pygame shims), PGlite (PostgreSQL 18 WASM Worker), PDF.js, Mammoth, SheetJS |
| **Backend** | Django 5.1, Django REST Framework 3.15, SimpleJWT, Django Channels 4 + Daphne (HTTP + WebSocket) |
| **БД и инфраструктура** | PostgreSQL 16 (+ pgvector) / SQLite (локальный быстрый старт), Redis 7, PgBouncer, Docker, WhiteNoise |
| **Документы и код** | PyMuPDF, python-docx, python-pptx, openpyxl, Pillow, LibreOffice (PDF-двойник), Piston / изолированный раннер |

---

## 📂 Структура проекта

```text
edu-platform/
├── apps/                        # 12 Django-приложений
│   ├── accounts/                # пользователи, роли, JWT, админ-API, аудит, привязка родителей
│   ├── assessments/             # тесты, античит, автогенерация, Школьная Мафия Live (WS)
│   ├── board/                   # сохранение и рендер 2D/3D досок
│   ├── catalog/                 # предметы, учебные программы, публичный каталог
│   ├── classroom/               # классы, задания, журнал, посещаемость, QR-оплата
│   ├── code/                    # запуск кода (HTTP + WebSocket ws/run), SQL-задачи
│   ├── content/                 # файлы, PDF/DOCX/Excel-превью, презентации, MediaBlob
│   ├── duolingo/                # курсы в стиле Duolingo: 1000 уровней (Кыргызский, Английский, Python), XP, сертификаты
│   ├── lessons/                 # уроки-конструктор
│   ├── lingua/                  # BilimLingua: LPC-фонетика, Кыргызтест A1–C1, IELTS Academic A1–C2
│   ├── notes/                   # заметки с напоминаниями
│   ├── portfolio/               # портфолио достижений и языковых сертификатов
│   ├── school/                  # Э-Күндөлүк: журнал, четвертные, СОУ-отчёты, БОП, HomeworkCheck
│   └── word/                    # мини-Word: документы, импорт/экспорт .docx
├── backend/                     # settings.py, asgi.py (HTTP + WS роутинг), urls.py
├── frontend/                    # React + TypeScript + Vite + Tailwind
│   ├── public/                  # logo.svg, локальные шрифты, about/*.webp, sw.js (PWA offline)
│   └── src/
│       ├── board/               # PenStrokeShapeUtil, GraphBuilderModal
│       ├── components/          # Layout, AboutVisuals, PdfViewer, InlineFileReader, sql/
│       ├── components/games/    # БАГ = ФИЧА (генератор/движок), Кыргыз Монополия, 3D-кубики
│       ├── components/kundoluk/ # JournalTab, QuartersTab, AnalyticsTab, HomeroomTab, StudentDiaryView
│       ├── components/lingua/   # IeltsSection (Кыргызтест + IELTS Academic, диктовка, TRF)
│       ├── components/vscode/   # Pyodide-рантайм и шимы tkinter / turtle / pygame
│       ├── context/             # LangContext + autoTranslate (RU/KG/EN), UIContext
│       ├── pages/               # About, Dashboard, BilimLingua, LessonBuilder, ClassroomDetail,
│       │                        # Board, SqlLab, VSCodeEditor, BugIsFeature, KyrgyzMonopoly,
│       │                        # AdminPanel, MafiaHost, MafiaPlay, Tests, Games,
│       │                        # duolingo/ (1000-уровневые курсы), labs3d/ (10 3D-лабораторий),
│       │                        # games/presidentSim/ (ЭС: Симулятор Президента)
│       └── utils/               # shotGuard (анти-скриншот), sanitize, sfx
├── docker-compose.yml           # PostgreSQL + Redis + PgBouncer + Piston + backend
├── Dockerfile                   # production-образ бэкенда (migrate + daphne)
├── render.yaml                  # конфигурация деплоя на Render
└── LICENSE                      # MIT License
```

---

## 🚀 Быстрый старт

**Требования:** Python `3.11+`, Node.js `18+`, PostgreSQL (или Docker — для локальной разработки можно стартовать мгновенно на SQLite с `USE_SQLITE=1`).

### Вариант 1 — Локальный запуск (Windows PowerShell)

```powershell
# 1. Скопируй переменные окружения
Copy-Item .env.example .env

# 2. Запусти PostgreSQL + Redis (опционально; без них работает USE_SQLITE=1)
docker compose up -d db redis

# 3. Установи зависимости Python и примени миграции
pip install -r requirements.txt
$env:USE_SQLITE = "1"
python manage.py migrate

# 4. Запусти бэкенд (Daphne HTTP/WebSocket на :8001)
daphne -b 127.0.0.1 -p 8001 backend.asgi:application
```

В новом окне терминала подними фронтенд:

```powershell
cd frontend
npm install
npm run dev
```

- Фронтенд: `http://localhost:5173/`
- Проверка API: `http://127.0.0.1:8001/api/health/`

### Вариант 2 — Полный стек в Docker

```powershell
docker compose up -d
```

Поднимает PostgreSQL (+ `pgvector`), Redis, PgBouncer, Piston (песочницу кода) и бэкенд на `http://localhost:8000`.

### Production-сборка фронтенда

```powershell
cd frontend
npx tsc --noEmit
npm run build
npm run preview
```

---

<details>
<summary><b>⚙️ Переменные окружения (.env)</b></summary>

| Переменная | Назначение |
|---|---|
| `DJANGO_SECRET_KEY` | Секретный ключ Django |
| `DEBUG` | `True` только для локальной разработки |
| `DATABASE_URL` | `postgres://...` (или `USE_SQLITE=1` для быстрого старта) |
| `ALLOWED_HOSTS` | Разрешённые хосты через запятую |
| `CORS_ALLOWED_ORIGINS` | Разрешённые домены фронтенда |
| `VITE_API_URL` | URL бэкенда для сборки фронтенда (например, `http://localhost:8001`) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | Опциональный ключ ИИ-генерации (без него работает встроенный генератор) |
| `REDIS_URL` | Redis для Django Channels / кэша |
| `PISTON_URL` | Адрес изолированной песочницы Piston |

</details>

<details>
<summary><b>🔌 Основные API и WebSocket эндпоинты</b></summary>

- **Аутентификация:** `POST /api/auth/jwt/create/`, `GET /api/auth/me/`
- **Родители и дети:** `GET /api/auth/parent-code/`, `/api/auth/children/`, `POST /api/auth/children/link-by-code/`, `GET /api/auth/children/{username}/overview/`
- **Админ-панель:** `/api/admin/overview/`, `/api/admin/users/` (+ `create/`, `{id}/`), `/api/admin/moderation/`, `/api/admin/moderation/action/`, `/api/admin/audit/`
- **Уроки и файлы:** `/api/lessons/`, `/api/files/`, `/api/files/{id}/preview/` (PDF/DOCX/Excel), `/api/presentations/`, `/api/word-docs/`
- **Классы и оплата:** `/api/classrooms/` (`join`, `members`, `gradebook`, `payment_qr_upload`, `payment_receipt`, `approve_payment`, `ai_report`), `/api/assignments/`, `/api/announcements/`
- **Тесты и прокторинг:** `/api/tests/`, `/api/tests/generate/`, `/api/tests/{id}/answer/`
- **Код и SQL:** `/api/code/run/`, `/api/code-tasks/{id}/submit_sql/`, `ws/run/`
- **Игры Live:** `/api/live-mafia/create/`, `/api/live-mafia/check/{pin}/`, `ws/mafia/{pin}/`, `ws/quiz/{pin}/`
- **Доска и заметки:** `/api/boards/`, `/api/notes/`

</details>

<details>
<summary><b>☁️ Деплой на Render</b></summary>

- **Backend:** Docker-сервис из `Dockerfile` — при запуске автоматически применяет `manage.py migrate` и поднимает `daphne` (HTTP + WebSocket на одном порту).
- **Frontend:** Static Site — build `cd frontend && npm ci && npm run build`, publish `frontend/dist`.
- **Постоянство медиа:** загруженные документы, QR-коды и изображения сохраняются в `MediaBlob` в БД, поэтому файлы не пропадают при редеплоях.

</details>

---

<div align="center">

<sub>Спроектировано и разработано <b>Сайранбаевым Алиханом Суйнбековичем</b> · 2026</sub>

</div>
