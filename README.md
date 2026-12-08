This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

This project uses [pnpm](https://pnpm.io) (version pinned in `package.json` → `packageManager`).

```bash
pnpm install
pnpm dev
```

### Code quality

| Command          | What it does                                                |
| ---------------- | ----------------------------------------------------------- |
| `pnpm lint`      | Biome lint + format check                                   |
| `pnpm format`    | Biome: apply formatting, import sorting and safe lint fixes |
| `pnpm typecheck` | Generate Next.js route types, then `tsc --noEmit`           |
| `pnpm test`      | Vitest: payment and pricing logic (in-memory Postgres)      |
| `pnpm knip`      | Find unused files, exports and dependencies                 |
| `pnpm check`     | All of the above (no writes)                                |

Git hooks (Husky, installed automatically by `pnpm install`):

- **pre-commit** — Biome formats and lints staged files; fixes are re-staged, errors block the commit.
- **pre-push** — `pnpm typecheck` and `pnpm knip`.

### Brand assets

Regenerate favicon, app icons, OG/Twitter images and web logos from `brand/`:

```bash
pnpm brand
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Database (Neon + Prisma)

Copy `.env.example` to `.env` and fill it in. The app connects through the pooled
`DATABASE_URL`; the Prisma CLI uses the direct `DIRECT_URL`.

Each environment has its own Neon branch (project `million-goats`):

| Environment | Neon branch | Where the URLs live          |
| ----------- | ----------- | ---------------------------- |
| Production  | `main`      | Vercel → Production env vars |
| Preview     | `preview`   | Vercel → Preview env vars    |
| Local       | `dev`       | `.env.local`                 |

`preview` and `dev` started as copies of production. To start one over with
today's production data, use **Reset from parent** on that branch in the Neon
console.

- Change the schema in `prisma/schema.prisma`, then create a migration with
  `pnpm db:migrate --name <change>` (applies it to the `dev` branch).
- **Migrations run automatically on Vercel**: production and preview builds run
  `prisma migrate deploy` (`scripts/migrate-on-deploy.mjs`) before `next build`,
  each against its own branch. A failed migration fails the build and the
  previous deployment stays live. Local builds skip this step.
- Migrations run while the old deployment still serves traffic, so keep them
  backward-compatible: add columns/tables first, remove old ones in a later release.
- `pnpm db:seed` adds the Trading Lab (83 seats: Tokyo 27, London 28, New York 18, Sydney 10) and the merch T-shirt with sizes S–XXL (run it by hand).
- `pnpm db:studio` opens a table editor.

## Admin emails (/admin/email)

Admins write an email (subject, heading, text, optional button), preview it,
send a test to themselves, then send it to an audience: everyone, verified
emails, buyers, Premium balances due, or non-buyers. It goes out through WeSend
(10₮ per email), one email per person, greeted by name.

- People who clicked **Мэдээлэл авахаа болих** (`/unsubscribe`, a signed link at
  the bottom of every admin email) get no admin emails. Account emails (payments,
  password reset) still reach them.
- Each recipient is a row in `email_delivery`, claimed before its email is sent:
  a double click, an overlapping run or **дахин илгээх** never emails anyone twice.
- Without `WESEND_API_KEY` (local, preview) the page only previews.

## Sales notifications

- **Telegram alerts:** the signal bot messages the team when a payment arrives
  (seats, merch, each installment part), when a late payment needs a refund
  (🚨 БУЦААЛТ ХЭРЭГТЭЙ) and when a balance goes unpaid. They go to
  `TELEGRAM_SALES_CHAT_IDS`, or to the `TELEGRAM_ADMIN_IDS` (each must have
  pressed Start in the bot). Test accounts are marked 🧪 ТЕСТ.
- **Payment confirmed email:** sent once when an order is PAID (the
  `payment-confirmed` layout, `src/lib/order-emails.ts`). One that failed is
  retried by the 10:00 cron for 3 days. Orders booked by hand get none.
- **Abandoned checkout:** unpaid orders are marked expired an hour after the hold
  ends and kept a week (purge cron, 03:00). The 10:00 cron sends one reminder
  per person for orders that expired in the last 2 days, saying whether their
  seats are still free. Skipped for people who unsubscribed, ordered again, got
  one this week, or when the Lab is sold out.

## Telegram signal bot

Admins write a signal to the bot in a private chat (text, or a photo with a
caption). The bot copies that exact message to the private channel straight
away and replies with a link to the post. Each signal is a row in the `signal`
table: a redelivered update or a double tap never posts twice, and a failed send
is reported with a **🔁 Дахин илгээх** button.

**Focus list:** `/focus XAUUSD EURUSD GBPJPY` posts "🎯 Focusing" with the
pairs to the channel, then leaves the admin one card per pair with **🟢 BUY /
🔴 SELL** buttons. A press posts "🟢 BUY XAUUSD" to the channel at once and the
card shows the last send. The same button again within 30 seconds is ignored as
a double tap; a newer `/focus` retires the older cards.

1. Create the bot with @BotFather and add it to the channel as an admin with
   "Post messages".
2. Set the `TELEGRAM_*` variables from `.env.example` in `.env` and on Vercel
   (Production). Send `/start` to the bot to see your Telegram id for
   `TELEGRAM_ADMIN_IDS`.
3. Deploy, then run `pnpm telegram:setup` — it checks the bot can post to the
   channel and registers the webhook (`/api/telegram/webhook`).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
