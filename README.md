# HazFocus

A calm task and focus workspace built with plain HTML, CSS and JavaScript. Installable, works offline, and tested with Playwright.

[![Tests](https://github.com/hazell-lab/haz-focus/actions/workflows/tests.yml/badge.svg)](https://github.com/hazell-lab/haz-focus/actions/workflows/tests.yml)

**[🔗 Live Demo](https://hazell-lab.github.io/haz-focus/)** · **[Case study](https://hazell-lab.github.io/haz-focus/case-study.html)** · [Portfolio](https://hazell-lab.github.io)

![A task is typed as one line, the day is planned by the hour, a focus session runs on a dial, and the theme turns dark](docs/demo.gif)

Recorded in the app with its sample tasks, only the focus session is sped up. The [case study](https://hazell-lab.github.io/haz-focus/case-study.html) covers the problem, the decisions and what they cost, what broke, and measured results.

## Description

HazFocus helps you plan your day and then get the work done. The dashboard is a personal workspace: an agenda of what is overdue, due today and coming up, progress for each area of your life, and a chart of what you finished over the last 7 days. Tasks move across a kanban board with drag and drop (mouse or touch), and a Pomodoro focus timer with a distraction-free mode helps you work through them.

Everything is saved in your browser with `localStorage`, you can download a backup at any time, and the app can be installed on a phone or computer and opened without a connection.

This project was built to practice core frontend skills without any framework or library, then tested end to end with Playwright and axe.

## Screenshots

| Dashboard | Weekly review |
| --- | --- |
| ![Dashboard with the day as a line of hours above the agenda](docs/screens/desktop-light-dashboard.png) | ![Weekly review with planned and real time for finished tasks](docs/screens/desktop-dark-review.png) |

| Today | Focus | Board |
| --- | --- | --- |
| ![Today on a phone with a planned day](docs/screens/phone-light-today.png) | ![The focus timer as a dial on a phone, dark theme](docs/screens/phone-dark-focus.png) | ![The board on a phone](docs/screens/phone-light-board.png) |

They show the sample tasks. The other views and themes are in [`docs/screens`](docs/screens).

## Features

- **Plan my day**: say how much time you have, let the app fill the day with what is due first or pick tasks yourself, and see when each task starts and whether it all fits, with the timer's breaks included. Unfinished tasks from an earlier plan can be carried over
- **Time estimates**: give a task a time, and see it next to the focus time it really took. Once three tasks in a category are finished, the form tells you how your estimates usually turn out
- **Quick add**: type one line like `Lab report fri #study !high ~2` and see how it was understood while you type
- **Weekly review**: planned and real time for every finished task, focus by day, where the time went and what is still open
- **Task creation** with title, description, category, priority, due date, status and time needed
- **Editing** tasks in the same modal, with the data already filled in
- **Deleting** tasks with a custom confirmation modal
- **Completion** with one click, plus a restore option
- **Categories** (personal, study, work, coding, fitness) with live task counts
- **Priorities** (low, medium, high) with colour indicators
- **Due dates** with friendly formatting, plus due-today and overdue highlighting
- **Kanban board** with To do, In progress and Completed columns
- **Drag and drop** to move tasks between columns
- **Filtering** by status, priority, category and due date
- **Sorting** by newest, oldest, due date, priority or alphabetical order
- **Search** by title, description or category
- **Statistics** (open, due today, overdue, done) and a progress bar
- **Workspace dashboard** with an agenda (overdue, today and the next dated tasks grouped by day), area progress per category and a last 7 days chart of completed tasks and focus minutes, all from your own data
- **Schedule view**: when sorted by due date, task lists are grouped under day headings
- **Focus timer** (Pomodoro): 25 minute focus sessions, short breaks and a long break after every fourth session, with adjustable lengths, a soft chime, an optional notification when a session ends in the background, a "working on" task whose finished focus time is saved and shown on its card (split fairly if you switch task in the middle), today's focus time and a distraction-free mode
- **Keyboard shortcuts**: `N` new task, `Q` quick add, `/` search, `1`–`7` switch views, `Space` start or pause the timer, `R` reset it, `F` hide distractions, `Esc` close or clear
- **Views** for Dashboard, All tasks, Today (your plan, plus open tasks that are due or overdue), Upcoming, Completed and Weekly review
- **Optional sign in and sync** between devices with Supabase, works offline and without an account ([setup and how it works](docs/sync.md))
- **localStorage** for tasks, filters, theme, name and the focus timer (a running timer survives a page reload)
- **Backup and restore**: download your tasks, plan, name, theme, focus time and timer settings as a JSON file from **Settings**, and restore it in any browser. Files are checked and cleaned before anything is replaced, and you confirm first
- **Installable app (PWA)**: add it to your home screen or desktop; it opens offline after the first visit, and a shortcut opens straight to the focus timer
- **Sample tasks** on the first visit, including a few finished earlier in the week with sample focus time, so the chart and the weekly review have something to show. That focus time goes away with the sample tasks
- A clock face on the dashboard and Today: the hours around now, with your planned tasks at their times
- Light and dark themes (pale mineral and black), toast notifications, empty states
- Responsive design with a bottom tab bar, swipeable board lanes and bottom-sheet dialogs on phones
- Respects reduced-motion preferences

## Design

The design is built around time, and time always looks the same: marigold on a dark clock face (`#f6b61e`, on deep green in the light theme and on near black in the dark one). On the dashboard and Today it is a line of real hours, where each planned task takes the time it needs. On Focus it is a kitchen timer, where a 25 minute session fills 25 minutes of the dial.

Everything around the clock face stays quiet: pale mineral backgrounds, flat surfaces without shadows, and lists set like a timetable with days and times on the left. There is one type family, Archivo, with its narrow width for the clock and headings. Red is kept only for overdue and high-priority status, and amber text marks time that ran over a plan. All colour tokens live at the top of `css/style.css`, and the main pages are checked for contrast in both themes by the automated tests. 

## Technologies

- HTML5
- CSS3 (custom properties, grid, flexbox, media queries)
- JavaScript (vanilla, ES modules, no build step)
- localStorage
- Google Fonts (Archivo) and an inline SVG icon sprite
- Web App Manifest and a service worker (offline support), the Notification API
- Supabase (Postgres with row level security, GitHub sign in) for the optional sync, called with plain `fetch`
- Playwright and axe-core for automated tests, PGlite to test the database rules, GitHub Actions for CI

## JavaScript concepts demonstrated

- **DOM manipulation:** building cards with template literals and updating the page
- **Arrays and objects:** tasks are objects stored in an array
- **Array methods:** `map`, `filter`, `find`, `reduce`, `sort`
- **Event listeners:** clicks, input, change, submit and keyboard events, including event delegation
- **Drag and drop:** the HTML drag and drop events (`dragstart`, `dragover`, `drop`, `dragend`)
- **Date handling:** the `Date` object, friendly formatting, today, upcoming and overdue logic
- **localStorage:** saving and loading data with `JSON.stringify` and `JSON.parse`
- **Form validation:** custom error messages and `aria-invalid`
- **Files:** `Blob` downloads and `FileReader` for backup and restore, with validation of untrusted JSON
- **Modules:** the code is split by topic into small ES modules that import only what they need
- **Service workers:** caching the app for offline use, network first so updates arrive straight away

## Folder structure

```text
haz-focus/
├── index.html
├── case-study.html        # the story behind the app
├── manifest.webmanifest   # install settings and icons
├── sw.js                  # service worker for offline use
├── README.md
├── LICENSE
├── package.json           # test tools only, the app has no build step
├── playwright.config.js
├── .github/workflows/
│   └── tests.yml          # runs the tests and publishes to GitHub Pages
├── supabase/
│   └── schema.sql         # table and access rules for the optional sync
├── tests/                 # playwright tests
├── css/
│   ├── style.css
│   └── case-study.css
├── js/                    # one module per topic, main.js starts the app
│   ├── main.js
│   ├── state.js           # the data the modules share
│   ├── tasks.js           # task rules, saving and loading
│   ├── sessions.js        # finished focus time per task
│   ├── timer.js           # the focus timer
│   ├── sync.js            # keeps the browser and an account the same
│   ├── cloud.js           # sign in and requests to supabase
│   ├── plan.js            # plan my day
│   ├── day.js             # the day as a line of hours
│   ├── quickadd.js        # turns one line into a task
│   ├── estimates.js       # planned time against real time
│   ├── review.js          # the weekly review
│   └── ...                # cards, dashboard, drag and drop, backup and more
├── assets/
│   ├── case-study/        # demo video and images
│   ├── icons/             # favicon and app icons
│   └── og-image.png       # preview image for shared links
└── docs/
    ├── sync.md            # setting up and understanding sync
    ├── demo.gif
    └── screens/           # the pictures in this file
```

## Setup

1. Clone this repository (or download it as a ZIP):
   ```bash
   git clone https://github.com/hazell-lab/haz-focus.git
   ```
2. Install the dependencies and start a local server:
   ```bash
   cd haz-focus
   npm install
   npm start
   ```
3. Open `http://127.0.0.1:4173` in your browser.

Without Node.js, open the `haz-focus` folder in **VS Code**, install the **Live Server** extension, right-click `index.html` and choose **Open with Live Server** (it opens at `http://127.0.0.1:5500`). The app has to be served over `http` or `https` like this, because browsers do not load JavaScript modules from a file opened directly. An internet connection is needed for the Google Fonts the first time (the app falls back to system fonts without it).

## Testing

The tests use [Playwright](https://playwright.dev) and run every feature on a desktop and a phone screen in Chrome, on an iPhone screen in WebKit, the engine Safari uses, and on a desktop screen in Firefox: tasks, the board, the dashboard, quick add, the day plan, the weekly review, the focus timer (with a fake clock, so no waiting), backup and restore, offline use and an [axe](https://github.com/dequelabs/axe-core) accessibility check of each main view in both themes.

```bash
npm install
npm test
```

Locally the tests use your installed Google Chrome, and WebKit and Firefox once you install them with `npx playwright install webkit firefox`. To run only one, use for example `npm test -- --project=desktop`. On GitHub, the workflow in `.github/workflows/tests.yml` installs Chromium, WebKit and Firefox and runs them on every push to `main` and on every pull request.

## Deploying

The app is static, so there is no build step. It is hosted on **GitHub Pages**: after every push to `main`, the workflow in `.github/workflows/tests.yml` runs the tests and, only if they pass, publishes `index.html`, `case-study.html`, `manifest.webmanifest`, `sw.js`, `css/`, `js/` and `assets/` to [hazell-lab.github.io/haz-focus](https://hazell-lab.github.io/haz-focus/).

To set it up on a fork, open **Settings → Pages** in the repository and set **Source** to **GitHub Actions**.

All paths in the app are relative, so it works from a subfolder like `/haz-focus/`. To test a copy served from a folder, run the tests with `BASE_URL`, for example `BASE_URL=http://127.0.0.1:4174/haz-focus/ npm test`.

## Quick add

| Type | Meaning |
| --- | --- |
| `#study` | Category, short forms like `#stu` work |
| `!high`, `!medium`, `!low` | Priority, also `!h`, `!m`, `!l` |
| `~2` | Two focus sessions |
| `~45m`, `~2h`, `~1h30m` | Time needed |
| `today`, `tomorrow`, `fri`, `25 dec`, `25/12` | Due date, at the end of the title |

A date is only read at the end, so a task called "Monday meeting notes" keeps its name.

## Notes

- Sample tasks appear only the first time you open the app. After that, your own saved tasks are used.
- Drag and drop works with a mouse, and on touch screens with a long press on a card. The status dropdown on each card also moves tasks.
- Your name for the greeting can be changed in **Settings**.
- Without an account your data lives only in this browser. Use **Settings → Download backup** to keep a copy or move it to another device.
- To reset everything, clear the site data in your browser or use **Settings**.

## Future improvements

- Recurring tasks
- Due-date reminders
- Month calendar view
- Subtasks
- Team collaboration
- A React version of the project

## Author

Built by **Hazim Aqil**, Software Engineering student at the German-Malaysian Institute (GMI).

- Portfolio: [hazell-lab.github.io](https://hazell-lab.github.io)
- GitHub: [@hazell-lab](https://github.com/hazell-lab)
- LinkedIn: [mdhazimaqil](https://www.linkedin.com/in/mdhazimaqil/)
