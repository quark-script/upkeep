# Architecture

Upkeep is a single-page app (React and Vite) that keeps everything in the browser's
`localStorage`. Supabase is optional: signed in, the same values are backed up and synced between
devices.

## On the device

- Every value lives under one prefix, `upkeep:` ([`src/lib/storage.ts`](../src/lib/storage.ts)):
  lists such as sessions, medicines and measurements, plus one key per day for food, sleep,
  medicine and skincare ticks. Backup, export and reset find everything by that prefix.
- Screens read and write through that same file, so a value changed in one place redraws
  everywhere it's shown, and a save that fails because storage is full is reported.
- Data migrations ([`src/lib/migrations.ts`](../src/lib/migrations.ts)) run once at startup,
  before anything reads storage. Each records itself in `upkeep:migrations` and keeps a snapshot
  until you delete it in Settings, so an upgrade can be undone.
- Backups ([`src/lib/backup.ts`](../src/lib/backup.ts)) are a JSON copy of every key. Restoring
  merges into what's there or replaces it, and changes nothing if the result doesn't fit. Exports
  ([`src/lib/export.ts`](../src/lib/export.ts)) are for reading: a JSON report, CSV files and a
  weekly summary in Markdown.
- The app is a PWA (`vite-plugin-pwa`), so it installs and works offline. Fonts are bundled, so
  signed out it never contacts another site. Builds made by Vercel count page views, through the
  site's own address ([`src/main.tsx`](../src/main.tsx)).

## Sync

The cloud copy is one table, `public.upkeep_kv`: a row per key, with the raw value, the value as
JSON, a tombstone flag and a version the server bumps on every write
([`supabase/migrations`](../supabase/migrations)).

Each cycle is pull, merge, push ([`src/lib/sync.ts`](../src/lib/sync.ts)):

- **Pull** fetches rows changed since this device last looked and merges each into the local
  value ([`src/lib/merge.ts`](../src/lib/merge.ts)). Lists merge item by item (by `id`, or by
  `date` for measurements), objects field by field, against the cloud value this device last
  saw. So a medicine added on one phone and a workout logged on another both survive.
- **Push** writes changed values through `upkeep_kv_put`, which applies a write only if the row
  is still at the version this device last saw. Otherwise it's refused, and the device pulls,
  merges and tries again.
- A new device never pushes before its first full pull, so its empty starter lists can't
  overwrite real data. Deletions are tombstones that keep the last value.
- The app never waits for the network. A pull that changes something rebuilds the open screen in
  the same tick, so a tap can't save an old copy over the merge; a second tab's changes arrive
  the same way. Pulls happen at startup, on sign-in and on returning to the app.

## Sign-in and access

- Sign-in is a 6-digit code by email (`signInWithOtp` with `shouldCreateUser: false`). A link
  would open the browser, whose storage an installed iOS app can't see. Sign-ups are off for the
  project, so only accounts created in the dashboard can sign in.
- Row level security limits each account to its own rows, and signed-out visitors have no access
  to the table at all. The browser holds only the publishable key. Rows are never deleted by the
  app; deleting the account deletes them.

## Food

Search ([`src/lib/search.ts`](../src/lib/search.ts)) looks through your own foods and a built-in
table of common Indian foods with macros per 100 g ([`src/lib/foods.ts`](../src/lib/foods.ts)). It
forgives spelling, word order and a word no food has, and finds each of several foods, as in
"eggs + bread" or just "eggs bread". Each food has household servings ("1 bowl", "1 katori") as gram
weights. An entry stores its grams and macros when logged, so correcting a food later changes only
what comes after.

The numbers of plain foods are from the USDA's food table (Standard Reference 28, public domain),
each with the number it has there. A dish has none of its own: it's worked out from a typical home
recipe, which the app shows, because oil and water differ from kitchen to kitchen. To add one,
give it its ingredients in grams and what it weighs when it's done.

A recipe of your own ([`src/lib/recipe.ts`](../src/lib/recipe.ts)) works the same way, and what it
weighs can come from how many katoris it fills. Change a built-in food, or a dish to the way you
make it, and only what's different is stored (`upkeep:food-prefs`); the rest keeps up with the
table. The size of your katori, bowl, glass and teacup (`upkeep:kitchen`) goes for every built-in
food logged from then on.

What you usually eat at a meal, and how much, comes from the last 30 days of entries, so nothing
else is stored for it. A day counts towards averages once it has half of your calorie target, or
when you say it does (`upkeep:full-days`).

## What you burn

[`src/lib/burn.ts`](../src/lib/burn.ts) works this out from the log alone: the calories of an
average day, less 7,700 for each kilo a day that a straight line through the weights goes up. It
uses the last six weeks, or as few as four, and needs three weigh-ins and five full days of food a
week on average. The result is a range, from how much the weights and calories vary, and it isn't
shown while that's more than 400 kcal either way.

With made-up people whose burn is known, it's typically 80 kcal off after four weeks and 60 after
six, and the range holds the true number for at least nine in ten (`burn.test.ts` has a small
version). That matches [published work](https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505) on daily
weights, but it hasn't been checked on real people. Two things put it off in a way the range only
partly covers: food missing from the log, and the first weeks of a diet, when
[a kilo holds less than 7,700 kcal](https://pubmed.ncbi.nlm.nih.gov/22257646/).

It only ever suggests a target. That's never under 1,200 kcal, the low end of what the
[US guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC5819889/table/T4) gives women (for men it's 1,500, and the
app doesn't know which applies), and there's none at all when the estimate is less than a body burns
lying still, because then food must be missing.

## Design

The Vault theme: graphite with an oxblood accent, Newsreader for headings and JetBrains Mono for
numbers. The colours are in [`tailwind.config.ts`](../tailwind.config.ts) and
[`src/index.css`](../src/index.css), and the shared pieces in
[`src/components/ui.tsx`](../src/components/ui.tsx).
