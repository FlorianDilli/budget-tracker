# Budget Tracker

Your recurring income and payments in one picture. No bank statements, no account, no server: the budget stays in your browser, and a file takes it to another device.

## How it works

- **The flow is the list.** Every ribbon of the diagram ends in an entry. Click it to edit, and watch the diagram follow while you type.
- **An entry is a name, an amount and a rhythm.** For a yearly or quarterly payment, tap one month and the rest follows. Common names suggest a category and rhythm by themselves.
- **Two ways to count.** *Spread evenly* counts a yearly 240 as 20 a month. *As paid* counts it in full, in the month you pay it.
- **Prices change.** Edit an amount and choose whether it is new from this month or a correction. Past months keep their old price.
- **Files.** *Save file* downloads a `.budget` file, with a password if you like. *Open file* continues on another device.

Files and data of the previous Budget Tracker open as well: encrypted `.budget` backups, `financials.toml`, and the data it left in the browser when both run on the same address. Bank transactions, import formats and cash balances are left out.

## Run it

```sh
npm ci
npm run dev
```

`/api/health` and `src/db` only serve the hosted preview. The app itself never calls them.

## Publish on GitHub Pages

Push to `main` with **Settings → Pages → Source** set to *GitHub Actions*. The workflow in `.github/workflows/pages.yml` builds plain static files. To build them yourself:

```sh
STATIC_EXPORT=true NEXT_PUBLIC_BASE_PATH=/budget-tracker npm run build   # result in out/
```

## Where things are

| Path | Content |
| --- | --- |
| `src/lib/budget.ts` | Data model and all calculations |
| `src/lib/draft.ts` | What the entry form does to a budget |
| `src/lib/flow-layout.ts` | Geometry of the diagram |
| `src/lib/file/` | File format, encryption, conversion of old files |
| `src/components/` | The page |
