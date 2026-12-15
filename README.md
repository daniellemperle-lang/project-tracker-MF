# Project tracker

A small project-management board for one design project: a timeline of work tracks, a calendar with weekly meetings, a card board, the team, files and notes.

This repository only holds the app. It is published with GitHub Pages. The project's data lives in a **separate private repository** as a single `project.json` file, so this public repo contains no project information.

## How it works

- The app is plain HTML, CSS and JavaScript. There is no build step.
- When you open it, you connect with a GitHub token. The app reads `project.json` from the private data repo through the GitHub API.
- Every change you make is saved as a git commit to that file, a second or so after you stop typing. The History page lists those commits.
- If two people save at the same moment, the app fetches the other person's version, replays your change on top and saves again.
- The app checks for teammates' changes every 30 seconds and whenever you come back to the tab.
- Uploaded files (up to 25 MB) are committed to a `files/` folder in the data repo.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The page that loads everything |
| `styles.css` | All styling. The colour tokens are at the top. |
| `config.js` | Optional default data repo |
| `js/core.js` | Date helpers and project logic: working weeks, closures, what happens on which day |
| `js/github.js` | The GitHub API calls |
| `js/store.js` | Holds the data, batches changes into commits, handles conflicts |
| `js/ui.js` | Dialogs, form fields, toasts |
| `js/editors.js` | The edit dialog for each kind of thing |
| `js/views.js` | Overview, Timeline, Calendar, Board, Team, Files and notes, History |
| `js/app.js` | Connect screen, navigation, sharing |

## Handy tricks

- Add `?today=2027-01-20` to the address to preview the tracker as if it were another day.
- Open `index.html` straight from your computer and choose **Open project file** to try it without GitHub. Changes then stay in that browser.
