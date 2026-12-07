# Tideline

A clean-room replica study of a keyboard-first issue tracker, built as proof of method for the haX.baby Clone Hackathon (Round 1). It is not affiliated with, and does not copy code, assets or branding from, any existing product.

The point is the method I will use on the sealed target in the 72-hour finale:

1. **Change as data.** Every edit is an `Op` value (`create`, `update`, `delete`, `restore`) that can be applied, inverted and sent to a server. Optimistic UI, undo/redo and rollback after a failed save are one code path, tested without a browser.
2. **Keyboard first, then pointer.** One global key map, one filterable picker for the command menu and every property menu.
3. **Every state, not just the happy path.** Empty, filtered-empty, saving, failed-and-reverted, unreadable saved data, mobile drawer.
4. **Parity is measured.** Headless screenshots at the breakpoints judges check (1440, 1280, 1024, 768, 390, light and dark) and a local overlay tool that diffs them against reference screenshots taken by hand.

## Run it

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm test             # 18 unit tests: ops, history reducer, selectors, persistence, fuzzy search
npm run build        # type check + production build into dist/
npm run e2e          # 14 headless browser checks against dist/ (needs a Playwright headless Chromium)
npm run shots        # parity screenshots of our build into shots/parity/
```

Deploy: any static host. On Vercel, `vercel.json` builds with `npx vite build` and serves `dist/`. `node docs/build-pdf.mjs out.pdf --repo <repo> --live <url>` rebuilds the Round 1 proposal PDF with the final links.

Open `tools/overlay.html` in a browser, pick a reference screenshot and one of ours, and switch on Difference to see every misaligned edge.

Add `?fail=1` to the URL (or use "Simulate failing sync" in the sidebar or command menu) to make every save fail and watch changes roll back. `?latency=1200` slows the fake server down.

## Keyboard

| Keys | Action |
| --- | --- |
| Ctrl K | Command menu (commands and issues) |
| C | New issue (Ctrl Enter creates) |
| J / K, arrows | Move focus |
| Enter | Open issue |
| X, Shift X | Select, select range |
| S / P / A | Status, priority, assignee (number keys pick) |
| I | Assign to me |
| Delete | Delete (undo from the toast) |
| / | Filter the list |
| Ctrl Z, Ctrl Shift Z | Undo, redo |
| Esc | Close, then clear selection, then clear filter |
| ? | Shortcut sheet |

## Layout

```
src/
  state/            pure domain code, no React
    types.ts        Issue, Db, statuses, priorities, views
    ops.ts          Op values: make, apply, invert, describe
    store.ts        history reducer: optimistic apply, confirm, rollback, undo, redo
    selectors.ts    view filters, grouping, sort, keyboard order
    persist.ts      versioned localStorage with v1 migration and corrupt-data recovery
    api.ts          fake sync server with latency and failure switch
    fuzzy.ts        command menu ranking
  ui/               IssueList, DetailPane, Picker, CreateDialog, Toasts, Shortcuts, icons
  App.tsx           view state, key map, wiring
test/               Vitest unit tests
e2e/                headless browser checks and a static server for dist/
tools/              parity screenshots and the overlay diff page
```

## Clean-room rules I follow

- No target bundles, no scraped HTML or CSS, no HTTrack or curl dumps, no hotlinked stylesheets or fonts.
- Reference screenshots are taken by hand in a normal browser; no script ever visits the target.
- Names, logos and brand colours of the target are not reused.

## AI disclosure

See [AI_DISCLOSURE.md](AI_DISCLOSURE.md).

## License

MIT, Jiin Jeon.
