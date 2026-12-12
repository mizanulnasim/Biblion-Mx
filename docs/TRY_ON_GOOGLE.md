# Putting Biblion on Google, and what to try there

Everything here is free. It takes about an hour the first time. Use the Google account that should own Biblion's data: the app runs as that account, and the spreadsheets and Drive folders are made in it.

You need Node.js 22 or newer on your computer (the same one `./install.sh` uses).

---

## Part 1. Put the server on Google (once)

1. **Allow tools to reach Apps Script.** Open https://script.google.com/home/usersettings and turn on **Google Apps Script API**.
2. **Install Google's upload tool** and sign in with Biblion's Google account:
   ```bash
   npm install -g @google/clasp
   ```
   ```bash
   clasp login
   ```
3. **Make the project.** In the project folder:
   ```bash
   clasp create --type webapp --title "Biblion" --rootDir dist/gas
   ```
   It prints the new script's address. (The file `.clasp.json` it makes stays on your computer; it is not uploaded to GitHub.)
4. **Build and upload.** The first build doesn't know the addresses yet; that's fine:
   ```bash
   npm run build
   ```
   ```bash
   clasp push
   ```
5. **Deploy it as a web app.** Open the script (`clasp open`), then **Deploy → New deployment → Web app**: *Execute as:* Me; *Who has access:* Anyone. Copy the address ending in `/exec`.
6. **The one-time setup code.** In the script: **Project Settings → Script Properties → Add**: name `SETUP_CODE`, value a code only you know (for example 8 random letters and digits). It is deleted once the first owner is made.
7. **Optional: Gemini** (reading handwriting and hard photos). Make a free key at https://aistudio.google.com/apikey and add it as the Script Property `GEMINI_KEY`. It stays there; the app never shows it or sends it to phones.
8. **Run `initialize` once.** In the script editor choose `initialize` and press Run. Google asks for permission once (spreadsheets, Drive, documents, sending email, reading the Gmail label for papers sent by email, outside requests, and making the hourly job). Because the app reads your Gmail for papers by email, Google shows a warning that the app is unverified: choose Advanced, then go to the project, as it is your own script. It makes the spreadsheets, the Drive folders and the hourly job, then runs the self test. Its report is in the execution log: every line should start with ✓.

## Part 2. Put the app on GitHub Pages (once)

1. In GitHub, **Settings → Pages → Source: GitHub Actions**.
2. **Settings → Secrets and variables → Actions → Variables → New repository variable**: name `BIBLION_API_URL`, value the `/exec` address from Part 1, step 5.
3. Once the pull request is merged into `main`, the **Publish app** action runs every check and test, then publishes the app at `https://mizanulnasim.github.io/Biblion-Mx/`. (To publish before merging, open **Actions → Publish app → Run workflow** and choose the branch.)
4. **Give the server the same addresses**, so the Apps Script address can open the app too:
   ```bash
   node tools/build.mjs --api <the /exec address> --pages https://mizanulnasim.github.io/Biblion-Mx/
   ```
   ```bash
   clasp push
   ```
   Then **Deploy → Manage deployments → Edit → Version: New version → Deploy**. The `/exec` address stays the same.

Each later update: build with the two addresses, `clasp push`, and make a new version of the same deployment, as in step 4. The app on Pages updates itself when `main` changes.

## Part 3. First sign-in

1. Open the Pages address on your phone. It shows **Set up Biblion**: type the setup code and make the first shareholder account (you).
2. Sign in. As an owner, a 6-digit code is emailed to you the first time on each device: check that it arrives.
3. Follow **Getting started** on Home (business details, users, lists, policies).

---

## Part 4. What to try on real Google

These can't be checked on the computer stand-in: please try each and tell me what happens. Use made-up entries, not real customers' details, until you're happy.

| # | Try | It should |
|---|---|---|
| 1 | **Speed:** open Home, Money in & out and Books on a phone on mobile data | Each opens within a few seconds; a second visit is quicker |
| 2 | **Owner device code:** sign in on a second phone | The code email arrives within a minute; a wrong code is refused |
| 3 | **A4 PDFs:** print a payslip, a letter, a report (Download → PDF), tickets and an event poster | Each PDF is A4 (in a PDF viewer: page size 210 × 297 mm), with the letterhead |
| 4 | **Ticket email:** register yourself for a free event with your own email | The ticket arrives with the event's picture and, at the top of the card, the title band as a picture in the title lettering (open the event's page once after saving the event, so the band is drawn). An event with co-hosts shows their line in the band and their logos beside Biblion's. The other titles show in a plain font in Gmail (expected) |
| 5 | **Reading papers:** upload a photo of a real bill and a Loyverse shift slip | The figures are filled in for you to check; nothing is saved until you confirm |
| 6 | **Gemini** (if you added the key): a handwritten card or a blurry bill | It reads more than without Gemini |
| 7 | **GPS punching:** punch in at the shop, then 500 m away | Inside: accepted. Outside: refused or flagged, by your setting |
| 8 | **Offline:** turn on flight mode, enter an expense, turn it off | "Saved on this phone", then sent within a minute, once only |
| 9 | **Install:** "Add to Home screen" on Android and iPhone | Opens full screen with Biblion's icon |
| 10 | **Hourly job:** wait two hours, then **Backup** | A backup is listed with its rows and size |
| 11 | **Backup and restore:** Backup now, then Restore that backup (owner, password) | Everyone signs in again and everything is as it was; a shop punch device is set up again once (a manager signs in on it) |
| 12 | **Customer events page:** switch on the public pages in Setup → Event pages and payments, open it on a phone in light and dark mode | The list and an event show; the title reads on the picture |
| 13 | **Emails in general:** the shareholders' daily warnings and the Saturday digest | They arrive at the set times |
| 14 | **Lettering in the files Google makes:** on Customers press "Print as PDF" and open the file | The title and column headings are in the same lettering as the app's titles (Roboto Mono; Anek Bangla for Bangla). If they are in a typewriter font (Courier New), Google ignored the fonts sent with the page: say so, nothing else is wrong |

If something goes wrong, the script's **Executions** page (left side of the script editor) shows each error. A screenshot of it, or of the app, is all I need.

## If you need to start again

Owners can reset parts of the data in **Backup → Reset** (in the Setup group of the menu) (password asked; a backup is taken first). To start completely fresh, delete the spreadsheets and the Biblion folder in Drive, clear the Script Properties except `SETUP_CODE`, and run `initialize` again.
