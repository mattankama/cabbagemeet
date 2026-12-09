# CabbageMeet

A server-less replica of [LettuceMeet](https://lettucemeet.com): a group finds a time they can all meet.

There is no server, no account and no database. The event and every response travel inside the **event link**, which is handed from one participant to the next until everyone has answered. Nothing is stored on anyone's device.

**Try it:** [mattankama.github.io/cabbagemeet](https://mattankama.github.io/cabbagemeet/)

## How to use it

<table>
  <tr>
    <td width="20%" valign="top"><img src="docs/images/readme/1-create.png" alt="The create-event form: a title, dates picked on a calendar, a start and end time, and the names of the people"></td>
    <td width="20%" valign="top"><img src="docs/images/readme/2-availability.png" alt="The availability grid, with the host's free slots marked"></td>
    <td width="20%" valign="top"><img src="docs/images/readme/3-handoff.png" alt="The handoff screen: the event link to copy, and the people still to respond"></td>
    <td width="20%" valign="top"><img src="docs/images/readme/4-pick-name.png" alt="The event page: pick your name, above a heatmap of the responses so far"></td>
    <td width="20%" valign="top"><img src="docs/images/readme/5-results.png" alt="Results: the best times, ranked, with who can't make each one"></td>
  </tr>
  <tr>
    <td valign="top"><b>1. Create</b><br>Name the event, pick the dates and hours, and list everyone who's coming.</td>
    <td valign="top"><b>2. Mark your time</b><br>Tap or drag across the slots when you're free, then submit.</td>
    <td valign="top"><b>3. Hand it off</b><br>Copy the event link and send it by direct message to one person who hasn't answered.</td>
    <td valign="top"><b>4. Next person</b><br>They open the link, pick their name, mark their time, and pass it on.</td>
    <td valign="top"><b>5. Results</b><br>Once everyone has answered, the link opens the best times. Send it back to the host.</td>
  </tr>
</table>

Send the link to **one person at a time**, not to a group chat. Each response makes a new link, so two people answering the same link would each leave the other out.

## Running it locally

```bash
npm install
```

```bash
npm run dev
```

`npm test` runs every test. Before the first run, install the browsers:

```bash
npx playwright install chromium firefox webkit
```

## How the code is laid out

Plain TypeScript, built with Vite. Everything lives in `src/`, in three layers. Each layer imports only from the layers below it:

```mermaid
flowchart TD
    main["main.ts<br><i>starts the app</i>"] --> app
    app["app/<br><i>picks the screen for the link,<br>handles the Back button</i>"] --> screens
    screens["screens/<br><i>one folder per screen: create-event,<br>availability-entry, handoff, event-page, results</i>"] --> core

    subgraph core ["core modules: framework-free, reusable"]
        direction LR
        grid["availability-grid/<br><i>the tap-and-drag grid</i>"]
        cal["month-calendar/<br><i>the date picker</i>"]
        results["results/<br><i>ranks the best times</i>"]
        link["event-link/<br><i>packs the event into the URL</i>"]
        event["event/<br><i>the event, its slots and responses</i>"]
    end
```

| Folder | What's in it |
| --- | --- |
| `src/event/` | The event itself: dates, times, roster, responses, and the rules for them. |
| `src/event-link/` | Turns an event into a compressed link and back. Old link formats keep working forever. |
| `src/results/` | Works out the best times once everyone has answered. |
| `src/availability-grid/`, `src/month-calendar/` | The two hand-built UI components. |
| `src/dom/` | A small helper for building DOM elements, shared by everything. |
| `src/screens/` | The five screens (plus one for a broken link). Each is thin and uses the modules above. |
| `src/app/` | Shows the right screen and keeps the browser's Back button sensible. `screen-history.ts` decides which screen to show and every move between screens; it reaches the browser's history through a small adapter, so its tests run without a browser. |
| `src/styles/` | Plain CSS and the design tokens. Dark mode only. |
| `tests/e2e/` | Playwright tests that walk through the app on phone-sized screens. |
| `docs/adr/` | The decisions behind the design, one file each. |
| `GLOSSARY.md` | What words like *participant*, *slot* and *handoff* mean here. |

Unit tests sit next to the code they test (`*.test.ts`, or `*.browser.test.ts` for tests that need a real browser).
