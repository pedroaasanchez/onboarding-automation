# Onboarding Automation

A Google Workspace prototype that automates the onboarding of interns and volunteers at a small NGO. It was built as the practical part of my bachelor thesis (written in German, so the UML diagrams in this repo are in German too).

A new hire is registered through a Google Form. From there the system creates the onboarding case, generates and sends the volunteer agreement, collects the required documents through an upload page, assigns review tasks with calendar reminders to the responsible admins, and sends timed emails before the intern arrives. Admins follow every case on a small web dashboard.

## Features

- **Case intake from Google Forms.** A form submission creates a case in a Google Sheet and starts the workflow.
- **Admin dashboard.** An overview of all cases and a detail page per case with status, documents and tasks.
- **Document upload for interns.** Interns sign in with Google and upload PDFs (bank details, learning agreement, signed volunteer agreement) to their own case.
- **Review workflow.** Every upload creates a review task for the responsible office, with a Google Calendar entry and an email. Admins approve or reject documents from the dashboard.
- **Generated documents and emails.** Agreements and emails are filled in from Google Docs templates.
- **Daily check.** A time-driven trigger sends the pre-arrival email two weeks before the start date.
- **Inventory hooks (Podio).** Prototype code for assigning IT devices and logistics items through the Podio API, with OAuth 2.0.

## Architecture

![Component diagram](out/uml/onboarding_intern_components_final/onboarding_intern_components_final.png)

The app runs entirely on Google Apps Script (GAS) and uses a Google Sheet as its database.

| Layer | Location | What it does |
| --- | --- | --- |
| Frontend | `clasp_project/src/frontend` | Three HTML pages (overview, case details, document upload) bundled into single files with Vite and served by `HtmlService`. They talk to the backend through `google.script.run`. |
| Entry points | `src/backend/WebApp.js`, `Code.js`, `Triggers.js` | `doGet` routes web requests, `onFormSubmit` and `dailyOnboardingCheck` run as triggers. `Triggers.js` declares the global functions GAS needs. |
| Business logic | `src/backend/Controller.js` | Case lifecycle, document checklist, tasks and notifications. |
| Access control | `src/backend/Auth.js` | Every function the browser can call checks the caller first (admin, case owner, or a trigger). |
| Data access | `src/backend/Database.js` | Generic read/write helpers for the `OnboardingCases` and `Tasks` sheets. |
| Integrations | `src/backend/APIs.js`, `PodioAuthService.js` | Gmail, Drive, Docs, Calendar, Groups and Podio. |
| Configuration | `src/backend/Config.js` | Group addresses and the development switch, read from Script Properties. |

The backend is written as ES modules, bundled into one `Code.js` with Rollup, and pushed to Apps Script with [clasp](https://github.com/google/clasp).

More diagrams (use case, activity, components) are in [`uml/`](uml) as PlantUML sources and in [`out/uml/`](out/uml) as PNG and SVG.

## Repository layout

```
clasp_project/
  src/backend/     Apps Script code (bundled with Rollup)
  src/frontend/    HTML, CSS and browser JS (bundled with Vite)
  tests/           Jest unit tests, mirroring src/
  appsscript.json  Apps Script manifest
uml/               PlantUML sources
out/uml/           Rendered diagrams
```

## Running it

### Option A: copy the ready-made project (no build needed)

1. Open the [project folder in Google Drive](https://drive.google.com/drive/folders/1Gi5tXjHX47PDRp91On5iDrs35O76zMQu?usp=share_link) and choose **Make a copy**.
2. [Copy the database spreadsheet](https://docs.google.com/spreadsheets/d/1-f25Zub__-3T4yYJc3aPPO2SZGu4ucrzOoqxfLkZFAg/template/preview) into the copied folder. The copy includes the Apps Script code.
3. Continue with **Configure the Apps Script project** below.

### Option B: build and push from source

Requirements: Node.js 20 or later and a Google account with the [Apps Script API enabled](https://script.google.com/home/usersettings).

```bash
cd clasp_project
npm install
(cd src/frontend && npm install)

npx clasp login
npx clasp create --type sheets --title "Onboarding Automation" --rootDir dist
# or: npx clasp clone <scriptId> --rootDir dist   (to use an existing project)

npm run push        # builds backend + frontend into dist/ and runs clasp push
```

`clasp` writes `.clasp.json` with your script ID. It is listed in `.gitignore`, so keep it out of commits.

### Configure the Apps Script project

1. **Script Properties** (Project Settings > Script Properties):
   - `ADMIN_EMAIL`: your Google address. You become the admin.
   - `DEVELOPMENT_MODE`: `true`. All notifications then go to `ADMIN_EMAIL` instead of the organisation's Google Groups in `Config.js`.
   - Optional, for Podio: `podio.clientId` and `podio.clientSecret`.
2. **Form.** In the spreadsheet, choose **Tools > Create a new form** and add these questions with exactly these titles: `First Name`, `Last Name`, `Private Email Address`, `Starting Date`, `Office`, `Supervisor`.
3. **Triggers** (Apps Script editor > Triggers):
   - `onFormSubmit`, from spreadsheet, on form submit.
   - `dailyOnboardingCheck`, time-driven, once a day.
4. **Templates.** Create a Drive folder named `templates_onboarding_bachelor_thesis` with the Google Docs templates the code expects (the ready-made copy in option A already has it).
5. **Deploy** as a web app: execute as *me*, access *anyone with a Google account*, so interns can reach the upload page with a private Google account. Pages other than the upload page are limited to admins by the code.
6. **Podio (optional).** Register `https://script.google.com/macros/d/<SCRIPT_ID>/usercallback` as the redirect URI in your Podio app, run `showAuthorizationUrl` from the editor and open the logged link. The Podio app and field IDs in `APIs.js` are placeholders to fill in.

## Development

Run these in `clasp_project`:

| Command | What it does |
| --- | --- |
| `npm test` | Runs the Jest suite with coverage (report in `docs/coverage`). |
| `npx jest --coverage=false` | Runs the tests without coverage. |
| `npm run build` | Builds backend and frontend into `dist/`. |
| `npm run push` | Builds and pushes to Apps Script. |
| `npm run docs:code` | Generates API docs with TypeDoc into `docs/code`. |

Generated folders (`dist/`, `docs/`) are not committed.

## Security notes

- The web app executes as the deploying user, so every server function checks its caller (`Auth.js`).
- Values from forms and the sheet are rendered as text, never as HTML, and are written to the sheet as text so they can't become formulas.
- Uploads must be real PDFs (checked by file signature) of at most 10 MB.
- Known limits of the prototype: the OAuth scopes are broad (full Drive, Calendar, Groups), and Tailwind CSS is loaded from its CDN. For production use, narrow the scopes and bundle the CSS.

## License

[MIT](LICENSE) © 2025 Pedro Sanchez
