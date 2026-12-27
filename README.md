# Boutique Radar

UK graduate roles, internships and spring weeks taken straight from employers' own job boards, refreshed daily, with your CV tailored to each one, a match score out of 10, and a cold-email writer.

**Running cost: £0.** GitHub hosts the site and runs the daily search free for public repositories. There is no server, database, card or paid key.

## Put it online (about 10 minutes, once)

1. Create a free account at github.com.
2. Press **+**, then **New repository**. Name it `boutique-radar`, choose **Public**, and press **Create repository**.
3. Unzip this folder. On the new repository page choose **uploading an existing file**, drag in everything inside the folder, and press **Commit changes**.
   - The `.github` folder must go up too, because it holds the daily timer. If it is hidden on a Mac, press Cmd+Shift+. in Finder. On Windows, turn on View, Show, Hidden items.
4. Open **Settings**, then **Pages**. Under **Source** choose **GitHub Actions**. (Uploading may already have started a run that shows a red cross. That is expected: it stops because Pages was not on yet.)
5. Open the **Actions** tab, choose **Boutique Radar**, and press **Run workflow**. The first search takes up to about an hour and a half because it meets thousands of employers for the first time.
6. Your site is at `https://YOUR-USERNAME.github.io/boutique-radar/`.

After that it runs by itself just after midnight UK time in winter and just after 1am in summer. GitHub can start scheduled jobs late when it is busy.

## Change the site later

1. Unzip the update. On your repository page press **Add file**, then **Upload files**.
2. Drag in everything **inside** the unzipped folder and press **Commit changes**. Files with the same name are replaced.
3. Wait for the green tick in **Actions**, usually a few minutes. An upload rechecks the roles already found instead of searching again. The full search still runs every night, or when you press **Run workflow**.
4. Refresh the site with Cmd+Shift+R (Ctrl+Shift+R on Windows).

## Switch on the AI writer (free, about 10 minutes, once)

Without it, the site still tailors a CV by reordering it, but it does not rewrite any wording.

1. Create a free account at cloudflare.com. No card is needed. Stay on the free plan.
2. Open **Workers & Pages**, press **Create**, choose the **Hello World** starter, name it `cv-writer` and press **Deploy**.
3. Open the Worker's **Bindings** (on some accounts it is under **Settings**), press **Add binding**, choose **Workers AI**, and name it `AI`, in capitals.
4. Press **Edit code**, delete everything there, paste in the whole of `worker/cv-writer.js`, and press **Deploy**.
5. Open the Worker's address, which ends in `workers.dev`. It should say "The CV writer is ready."
6. In your repository choose **Add file**, **Create new file**, name it `data/ai-url.txt`, paste the address in as the only line, and commit.

Cloudflare's free allowance covers roughly 30 full rewrites a day across all visitors. After that the site says so and uses the simpler version until midnight UTC. It cannot cost anything on the free plan. Only your own site's address can use it; if you move the site, change `SITES` at the top of the Worker.

## Run it on your own computer (optional)

Install Node.js 20 or newer, open a terminal in this folder, then:

    npm install
    npm run update     # search live job boards (SEARCH_MINUTES=5 npm run update for a quick go)
    npm run build
    npm start          # open http://localhost:4173

`npm run check` runs every test and then builds.

## How the search works

| Step | What happens | File |
| --- | --- | --- |
| Read | Opens every known employer's public feed on Greenhouse, Lever, Ashby, Workable, Teamtailor, Recruitee and Pinpoint | `backend/sources.js` |
| Discover | Finds new employers from Common Crawl (a free public index of the web) and an open list of job boards, and tries them | `backend/discover.js` |
| Filter | Keeps UK roles a new graduate can get. Looks for graduate, trainee, junior, analyst, associate, assistant and more, then reads the text for the experience required | `backend/classify.js` |
| Extract | Takes pay, closing date, grades, skills and sponsorship from the advert's own words. Missing facts stay blank | `backend/enrich.js` |
| Coding | Labels each role with the languages the advert needs or would like | `backend/coding.js` |
| Contacts | Reads each firm's own careers and contact pages every two weeks for the address it asks applicants to use, and what it says it values | `backend/firms.js` |
| De-duplicate | One card per vacancy, even when it is posted in several cities or on several sites | `backend/dedupe.js` |
| Re-check | Drops expired and removed adverts. If most boards fail to answer, yesterday's list stays up | `backend/update.js`, `backend/verify.js` |

## Make it wider (optional, free)

- **Reed** adds many UK roles that have closing dates: get a key at reed.co.uk/developers.
- **Adzuna** covers many other job sites: get a key at developer.adzuna.com.

In the repository open **Settings, Secrets and variables, Actions** and add `REED_API_KEY`, or `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`. Check each provider's terms for your use.

**Add an employer yourself:** add a line to `data/boards.json`, such as `{"ats":"ashby","slug":"zable"}`. The slug is the name in the address of their jobs page. For a role on a firm's own website, copy an entry in `data/manual.json`; it is re-checked daily and dropped once it closes.

**Larger firms** are hidden for now. To show them, open `.github/workflows/radar.yml` and change `INCLUDE_LARGER: 'no'` to `'yes'`. A firm counts as larger when it has more than 60 live adverts or is on the short list of big names at the top of `backend/update.js`.

**Programmes:** every role is sorted into graduate and early careers, internships, or spring weeks. Internships that only take penultimate-year students are left out. The brackets after a title come from the advert's own words, and say "check which years can apply" when the advert is silent.

## Limits worth knowing

- LinkedIn and Indeed forbid automated copying, so they are not scraped. The email tool links to a LinkedIn people search instead.
- A firm that posts only on its own website, with none of the hiring platforms above, has to be added by hand.
- Many small firms publish no closing date. The site says so.
- The AI writer sees the wording of a CV but never the name, email, phone number or the file. Every line it returns is checked against the original: new numbers, skills, names or bigger claims are thrown out and the original line is kept.
- A Word CV is edited in place, so its design is exact. A PDF cannot be edited like that, so it is rebuilt to match its fonts, colours, lines and spacing. Unusual designs (side columns, icons, photos) come out simpler.
- The ATS score is this site's own estimate. Every company's system is different.
- Contact emails come only from adverts and firms' own websites. Many firms publish none, and then the site points to LinkedIn instead. It never guesses.
- Emails open in the visitor's own account for them to send. The site never sends anything itself.
- The applications tracker is kept in the visitor's browser. It shows reminders on the site and can add dates to a calendar, but cannot send alerts.
- The coding label comes from the advert's wording. An advert that leaves coding out will say "No coding mentioned".
- The match score compares words and grades. It is a guide.

## Credits and licences

- Employer discovery uses [Feashliaa/job-board-aggregator](https://github.com/Feashliaa/job-board-aggregator) data, licensed CC BY-NC 4.0: **non-commercial use only**. If you ever charge money or run adverts, delete the last loop in `backend/discover.js`.
- [Common Crawl](https://commoncrawl.org), [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) and [pdf-lib](https://pdf-lib.js.org) (MIT).
- Typefaces: Plus Jakarta Sans, and for CVs trimmed copies of Carlito, Liberation Sans and Liberation Serif, renamed (all SIL Open Font License 1.1).
- Adverts and logos belong to their employers.

## Who to email

Each firm's own website is read about once a fortnight for the people it shows and the addresses it publishes. A chief executive or founder is picked first only when the firm clearly has 12 people or fewer. To add somebody yourself, open `data/people.csv` on GitHub, press the pencil, fill in a row and commit. They appear on the site after the next update, above anyone the search found. Put the page you found them on in the last column.

For very small firms that name nobody, the search can read the directors from Companies House. Get a free key at https://developer.company-information.service.gov.uk, then add it in Settings, Secrets and variables, Actions, as `COMPANIES_HOUSE_KEY`.

Nothing is guessed, and LinkedIn is linked to, never read, because it doesn't allow that.

If somebody asks to be taken off, create `data/hide.txt` and put their name, their email address or the firm's name on its own line.

## Accounts (optional)

People can make an account so their CV, saved roles and applications follow them. It uses Google Firebase's free plan.

1. In Firebase, create a project, switch on **Authentication > Email/Password** and create a **Firestore** database in London (`europe-west2`).
2. Paste `worker/accounts-rules.txt` into **Firestore > Rules** and publish it. This is what keeps each person's data private.
3. Add a web app, then paste the block it shows into a new file called `data/accounts.txt`. Add a line such as `contact: you@example.com` to show a contact address in the privacy note.

The two values in that file are public by design. Without the file, the site works as before and never mentions accounts.
