# Boutique Radar

UK graduate roles, internships and spring weeks taken straight from employers' own job boards, refreshed daily, scored out of 10 against your CV, with a cold-email writer.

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
- Many small firms publish no closing date. The site says "Not stated".
- The match score compares words and grades. It is a guide.

## Credits and licences

- Employer discovery uses [Feashliaa/job-board-aggregator](https://github.com/Feashliaa/job-board-aggregator) data, licensed CC BY-NC 4.0: **non-commercial use only**. If you ever charge money or run adverts, delete the last loop in `backend/discover.js`.
- [Common Crawl](https://commoncrawl.org), [PDF.js](https://mozilla.github.io/pdf.js/) (Apache 2.0) and [Mammoth](https://github.com/mwilliamson/mammoth.js) (BSD 2-Clause).
- Typeface: Plus Jakarta Sans (SIL Open Font License 1.1).
- Adverts and logos belong to their employers.
