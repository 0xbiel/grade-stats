# Grade Stats

**Parse, analyze and share UPV grades — entirely in your browser.**

Grade Stats turns a pasted grade table, spreadsheet export or plain-text list into statistics, charts and a shareable link. No account, no spreadsheet, no manual math.

![Grade Stats landing page in dark mode](public/screenshot.png)

## Why Grade Stats?

- **Paste and go** — drop in an HTML table, CSV-style rows, tab-separated text or a plain list.
- **Instant analysis** — averages, medians, pass rates, standard deviation and more.
- **Built for sharing** — send a link that opens the same stats, charts and table for anyone.
- **Private by default** — grades are parsed locally; short share links are encrypted with a key that never leaves your browser.
- **Looks good everywhere** — dark mode by default, light mode toggle, responsive on phones.

## Features

![Grade Stats dashboard with statistics, charts and student table](public/screenshot-dashboard.png)

### Parsing
- HTML tables
- CSV / semicolon / tab-separated rows
- Plain text lists
- Automatic header detection (`Nom Nota`, `Name Grade`, etc.)
- Clean name normalization

### Statistics
| Stat | Description |
| --- | --- |
| Average | Mean grade |
| Median | Middle grade |
| Max / Min | Highest and lowest grade |
| Pass Rate | Percentage at or above the pass threshold |
| Fail Rate | Percentage below the pass threshold |
| Standard Deviation | Spread of grades |
| Variance | Squared standard deviation |
| Range | Max minus min |
| Students | Number of parsed rows |

### Charts & table
- Grade distribution histogram (passing bins in green, failing in purple)
- Pass/fail donut chart with pass rate in the center
- Sortable table by name, grade or status
- First/last-name sorting toggle
- Multi-name search (`John, Maria, Smith`)
- Responsive horizontal scrolling on mobile

### Options
- Custom maximum grade (e.g. 10, 20, 100)
- Custom pass threshold
- Normalize grades to a 0–10 scale

### Sharing
- **Encrypted short links** (`?share=<uuid>#<key>`) backed by Supabase
- **Self-contained fallback links** (`?data=...`) that work without a backend
- **Link previews** for WhatsApp, iMessage, X, etc. with dynamic Open Graph metadata and a generated 1200×630 image
- **7-day expiry** for short links

## Tech stack

- [Next.js 15](https://nextjs.org/) (App Router, Turbopack)
- [React 19](https://react.dev/) + TypeScript
- [Tailwind CSS 4](https://tailwindcss.com/)
- [Radix UI](https://www.radix-ui.com/) primitives
- [Recharts](https://recharts.org/) for charts
- [lz-string](https://github.com/pieroxy/lz-string) + Web Crypto (AES-GCM)
- [Supabase](https://supabase.com/) (optional, for short share links)
- [Vercel Analytics](https://vercel.com/analytics)

## Getting started

Requires **Node.js 20+**.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build   # production build
npm run start   # run production server
npm run lint    # lint
```

## Environment variables

Create `.env.local` in the project root:

```bash
# Required for encrypted short share links
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Optional
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # server-only; recommended for production
NEXT_PUBLIC_SITE_URL=https://your-domain.com      # absolute URLs for link previews
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | For short links | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For short links | Supabase anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-only key; bypasses RLS and is preferred in production |
| `NEXT_PUBLIC_SITE_URL` | Optional | Public origin for Open Graph image URLs |

Without Supabase, sharing still works using self-contained `?data=` links. On Vercel, `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` are used automatically when `NEXT_PUBLIC_SITE_URL` is unset.

## Supabase setup

Run [`supabase/grade_shares.sql`](supabase/grade_shares.sql) in the Supabase SQL Editor. It creates:

- `grade_shares` table (`id`, `payload`, `summary`, `expires_at`, `created_at`)
- Expiry indexes
- Row Level Security policies

If you already have the table without link-preview support:

```sql
alter table public.grade_shares
  add column if not exists summary jsonb;
```

For production, set `SUPABASE_SERVICE_ROLE_KEY` server-side and drop the anon RLS policies (see comments in the SQL file) so only the API routes can read/write the table.

## How sharing works

```text
Browser                                    Supabase
   │                                          │
   ├─ compress grades (lz-string)             │
   ├─ encrypt with random AES-GCM key         │
   ├─ POST /api/share { payload, summary } ──►│ stores ciphertext + aggregate summary
   │◄──────────── { id } ─────────────────────┤
   │                                          │
   └─ share URL: ?share=<id>#<key>            │
      (key stays in URL fragment)             │
```

1. Grades and options are serialized, compressed with `lz-string`, and encrypted in the browser using AES-GCM with a random key and IV.
2. Only the ciphertext is uploaded via `/api/share`.
3. The link is `?share=<id>#<key>`. The fragment (`#<key>`) is never sent in HTTP requests or server logs.
4. A small aggregate summary (student count, average, pass rate, range) is stored separately for link previews — never names or individual grades.
5. When the link is opened, the browser fetches the ciphertext and decrypts it locally.
6. Short links expire after 7 days by default.
7. If Supabase isn’t configured or unavailable, the app falls back to `?data=` links. These are compressed but **not encrypted**, so anyone with the link can decode them.

## Privacy & security

- **Local parsing** — pasted grades never leave the browser unless you create a share link.
- **Encrypted shares** — AES-GCM 128-bit with random key/IV; key lives only in the URL fragment.
- **No indexing** — shared links return `noindex, nofollow`.
- **No referrer leaks** — `Referrer-Policy: no-referrer` on all responses.
- **Hardened API** — payload format/size validation, UUID validation, 7-day default TTL, `Cache-Control: no-store`, generic error responses.
- **Security headers** — `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`.
- **Minimal local storage** — only the table sort preference is saved in `localStorage`.
- **Link previews expose only aggregates** — student count, average, pass rate and range; never names or individual grades.

## Link previews

Shared links generate server-side Open Graph and Twitter Card metadata:

- **Title** — e.g. `Grade Stats — 6 students · Avg 6.57/10`
- **Description** — pass rate and grade range
- **Image** — dynamic 1200×630 PNG from `/api/og` showing students, average and pass rate

Works with WhatsApp, iMessage, X and other Open Graph crawlers once deployed to a public URL. Localhost links cannot be previewed externally.

## Project structure

```text
src/
├─ app/
│  ├─ api/
│  │  ├─ og/route.tsx        # Dynamic 1200×630 link-preview image
│  │  └─ share/route.ts      # Share create/read API
│  ├─ globals.css            # Theme tokens, dither effect, UI styles
│  ├─ layout.tsx             # Fonts, theme provider, metadata, analytics
│  ├─ page.tsx               # Server page + dynamic Open Graph metadata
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
└─ grade_shares.sql          # Database schema, summary column and RLS policies
public/
├─ screenshot.png            # Landing page screenshot
└─ screenshot-dashboard.png  # Dashboard screenshot
```

## Deployment

1. Push the repo and import it into Vercel.
2. Add the environment variables listed above.
3. Set `NEXT_PUBLIC_SITE_URL` to your public URL (custom domain if you have one).
4. Apply the Supabase SQL schema/migration.
5. Deploy — link previews and short share links will work on the public domain.

## License

[MIT](LICENSE.txt)
