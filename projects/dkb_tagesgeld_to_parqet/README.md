# DKB Tagesgeld → Parqet

Open `index.html` in a current browser, either directly from disk or through the static website. No build, installation, framework, or backend is needed.

1. Drop one DKB Tagesgeld transaction CSV onto the page, or select it with **Choose a CSV file**.
2. Paste the Holding ID of your target cash holding from Parqet into the dialog.
3. The browser downloads `basic_cash.csv` automatically. Import it into that cash holding in Parqet. A **Download again** link remains available until you clear or replace the statement or leave the page.

## Conversion

The rules in `mapping.txt` are implemented in `converter-core.js`. The output follows the supplied `basic_cash.csv` template:

```csv
date;amount;tax;fee;type;holding
2026-09-23;1234.56;0;0;TransferIn;your-holding-id
```

- `Buchungsdatum` becomes an ISO date. Both `DD.MM.YY` and `DD.MM.YYYY` are supported; two-digit years mean 2000–2099.
- `Betrag (€)` becomes a decimal amount with a period and two decimal places. German thousands separators are removed without floating point arithmetic.
- A payer (`Zahlungspflichtige*r`) of `DKB AG` produces `Interest`, taking priority over `Umsatztyp`.
- Otherwise, `Eingang` produces `TransferIn` and `Ausgang` produces `TransferOut`.
- Transfers use positive amounts, matching the template. Interest preserves its sign.
- `tax` and `fee` are `0`. Every row receives the supplied Holding ID.

The reader handles DKB account metadata before the header, quoted fields, multiline descriptions, UTF-8, Windows-1252, and BOM-marked UTF-16. Unsupported types, missing fields, malformed dates, or malformed amounts stop the entire conversion and show an error. Transactions retain their original order; rows are never combined or deduplicated.

The overview keeps the total transaction count and date range, lists activity counts by year and type, and shows the expected holding balance after import. The balance is transfers in minus transfers out plus signed interest, calculated in integer cents without rounding errors. It assumes a starting balance of €0.00; for an existing holding, it is the change to its current balance.

## Privacy

Files are read with the browser File API. CSV downloads use an in-memory Blob. There are no remote assets, analytics, external dependencies, network APIs, cookies, browser storage, or service workers. A Content Security Policy blocks connections with `connect-src 'none'` and form submissions with `form-action 'none'`. Data is cleared when the page is left or reloaded, and the Holding ID input is cleared when its dialog closes.

Local DKB statement files are excluded by the directory's `.gitignore`; they are not runtime assets and must not be published with the website.

## Checks

Run the conversion tests with Node.js (no dependencies):

```sh
node --test projects/dkb_tagesgeld_to_parqet/converter-core.test.cjs
```

The tests use synthetic transactions only.
