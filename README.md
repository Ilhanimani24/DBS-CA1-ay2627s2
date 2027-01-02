# HydroMax Shop

This ST0525 Database Systems project uses Express and PostgreSQL. Members can
review completed purchases and reply to comments. Administrators can filter,
group, sort and export sales data.

## Run locally

The app uses Node.js, npm and PostgreSQL. The SQL files can be run in pgAdmin
or psql. All commands below start from the repository root.

1. Install the dependencies in PowerShell.

   ```powershell
   Set-Location ecommerce
   npm ci
   ```

2. Keep your existing `ecommerce/.env` if the app is already configured.
   For a fresh installation, create it with your PostgreSQL `DB_USER` and
   `DB_PASSWORD`, plus `DB_HOST=localhost`, `DB_PORT=5432`, `DB_NAME=ecommerce`
   and `JWT_EXPIRES_IN=1h`. Put each setting on its own line. Use the command
   below to generate a private value for `JWT_SECRET` and add it to the file.
   Keep `.env` out of Git and source code ZIPs.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
   ```

3. For a fresh installation, create an empty database named `ecommerce`.
   Connect to it and run these scripts from the `ecommerce` folder in order.

   | Script | Purpose |
   | --- | --- |
   | `CreateDbTable.sql` | Creates the five original tables. **Drops existing shop tables. Use only on an empty database.** |
   | `SeedData.sql` | Inserts the starter accounts, products, orders and items. |
   | `Review.sql` | Adds the review and comment tables and review functions. |
   | `Comment.sql` | Adds the comment deletion flag, replies index and comment functions. |
   | `SalesOrderSummary.sql` | Adds the dashboard summary and date range functions. |
   | `SampleDiscussions.sql` | Optionally adds example reviews and conversations. |

   If you restored a full database backup, skip the setup scripts. If the shop
   is already set up and you only want the examples, run `SampleDiscussions.sql`
   alone.

4. From the `ecommerce` folder, run `npm start` and open
   [the login page](http://localhost:3000/). Use your configured port if you
   changed `PORT`.

## Try the demo

The login page shows the starter credentials. On a fresh installation,
`lisamei` uses the same demo password as `johnsmith`.

- Sign in as `johnsmith` and open **View reviews** on **HydroMax Classic 500ml**.
  Under `lisamei`'s review, the question about the lid has a reply and a follow-up.
- Sign in as `lisamei` to see how the available actions change. The review
  author can reply to other members. Only the writer of a comment can delete it.
  Open **My Reviews** to update a rating or review text.
- Sign in as `admin`, select **Products**, filter for completed orders, sort by
  highest amount and export the results as CSV. The order items view shows
  one row per item, so a single order can appear several times.

The optional script adds eight reviews, eight top-level comments and nine
replies to a fresh shop. It uses the app's SQL functions and skips any existing
review for the same member and product, preserving that whole discussion.
Running it again after deleting a sample review recreates that review and its
sample thread.
