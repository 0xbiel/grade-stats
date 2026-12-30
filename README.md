# Grade Stats

A fast, private way to parse, analyze and share UPV grades. Paste a grade table, spreadsheet export or plain text — Grade Stats turns it into statistics, charts and a shareable link, entirely in your browser.

## Features

- **Paste & parse** — supports HTML tables, spreadsheet/CSV-style rows, tab-separated lists and plain text.
- **Statistics** — average, median, min/max, pass rate, fail rate, standard deviation, variance, range and student count.
- **Charts** — grade distribution histogram and pass/fail donut chart, styled for light and dark mode.
- **Student table** — sort by name, grade or status; switch between first/last-name sorting; search by one or more names.
- **Options** — custom max grade, pass threshold and optional 0–10 normalization.
- **Share links**
  - Encrypted short links (`?share=<uuid>#<key>`) backed by Supabase when configured.
  - Self-contained fallback links (`?data=...`) that work without any backend.
- **Link previews** — dynamic Open Graph/Twitter metadata and a generated 1200×630 preview image showing aggregate stats (student count, average, pass rate).
- **Privacy-minded** — grades are parsed locally; short-link decryption keys stay in the URL fragment (`#`) and are never sent to the server. Shared pages are marked `noindex, nofollow`.
- **Mobile friendly** — responsive cards, charts and horizontally scrollable table.
- **Themes** — dark mode by default, with a light mode toggle.

## Tech stack

- [Next.js 15](https://nextjs.org/) (App Router, Turbopack)
- [React 19](https://react.dev/) and TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Radix UI](https://www.radix-ui.com/) primitives
- [Recharts](https://recharts.org/) for charts
- [lz-string](https://github.com/pieroxy/lz-string) + Web Crypto (AES-GCM) for compression/encryption
- [Supabase](https://supabase.com/) (optional, for short share links)
- [Vercel Analytics](https://vercel.com/analytics)

## Getting started

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Environment variables

Create `.env.local` in the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Optional
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # server-only; recommended for production
NEXT_PUBLIC_SITE_URL=https://your-domain.com      # used for absolute OG image URLs
```

- `NEXT_PUBLIC_SUPABASE_URL` and a Supabase key enable encrypted short share links.
- If Supabase is not configured, sharing still works using self-contained `?data=` links.
- On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` are used automatically when `NEXT_PUBLIC_SITE_URL` is not set.

## Supabase setup

Run [`supabase/grade_shares.sql`](supabase/grade_shares.sql) in the Supabase SQL Editor. It creates the `grade_shares` table, indexes, the `summary` column for link previews, and RLS policies.

If you already created the table before link previews were added, run:

```sql
alter table public.grade_shares
  add column if not exists summary jsonb;
```

For production hardening, set `SUPABASE_SERVICE_ROLE_KEY` server-side and drop the anon policies as described in the SQL file so only your API routes can read/write the table.

## How sharing works

1. Grades and options are serialized, compressed with `lz-string`, and encrypted with a random AES-GCM key generated in the browser.
2. The ciphertext is stored through `/api/share`; only the share `id` is returned.
3. The share URL is `?share=<id>#<key>`. The decryption key is in the fragment, so it is not sent in HTTP requests or server logs.
4. A small aggregate summary (student count, average, pass rate, range) is stored alongside the ciphertext solely to build link previews — never student names or individual grades.
5. Opening the link fetches the ciphertext and decrypts it locally in the browser.
6. Short links expire after 7 days by default.
7. If the share backend is unavailable, the app falls back to a `?data=` link. Those links are compressed but **not encrypted**, so anyone with the link can read the grades.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Start the production server |
| `npm run lint` | Run ESLint |

## Project structure

```text
src/
├─ app/
│  ├─ api/
│  │  ├─ og/route.tsx        # Dynamic 1200×630 link-preview image
│  │  └─ share/route.ts      # Share create/read API
│  ├─ globals.css            # Theme tokens, dither/UI styling
│  ├─ layout.tsx             # Fonts, theme provider, metadata
│  ├─ page.tsx               # Server page + dynamic OG metadata
│  ├─ icon.svg               # Favicon
│  └─ apple-icon.png         # Apple touch icon
├─ components/
│  ├─ grade-app.tsx          # Landing form, URL state, theme toggle
│  ├─ grade-view.tsx         # Stats, charts, options, share modal, table
│  ├─ dither-background.tsx  # Top-right dither canvas
│  └─ ui/                    # Radix/Tailwind UI primitives
└─ lib/
   ├─ crypto.ts              # AES-GCM + base64url helpers
   ├─ parser.ts              # Grade parser (HTML/CSV/text)
   ├─ summary.ts             # Pure stats/summary helpers
   ├─ share-summary.ts       # Server-side preview summary lookup
   ├─ site.ts                # Site URL resolution
   └─ supabase.ts            # Lazy Supabase client
supabase/
└─ grade_shares.sql          # Database schema and RLS policies
```

## Deployment

1. Push the repository and import it into Vercel (or any Next.js host).
2. Add the environment variables from the section above.
3. Set `NEXT_PUBLIC_SITE_URL` to your public URL if you use a custom domain.
4. Make sure the Supabase SQL migration has been applied.

Link previews (WhatsApp, iMessage, X, etc.) only work on a publicly reachable deployment, not on `localhost`.

## License

MIT
