# Chrome Web Store listing: Legacy Advanced Find for Dataverse 1.0.0

Copy these into the Chrome Web Store Developer Dashboard (https://chrome.google.com/webstore/devconsole). The same package and text work for Microsoft Edge Add-ons (https://partner.microsoft.com/dashboard/microsoftedge). `PUBLISHING.md` has the step-by-step checklist.

**Publisher:** Sudheer Reddy · **Contact email:** sudheerreddy66@gmail.com

## Package

Upload `dist/legacy-advanced-find-1.0.0.zip`. Rebuild it with `./build.sh` after any change, and raise `version` in `manifest.json` and the version in `index.html` together for each new upload.

## Store listing tab

**Name** (from the manifest): Legacy Advanced Find for Dataverse

**Summary** (from the manifest, 112 of 132 characters): The classic Dynamics 365 Advanced Find for Dataverse: build, run, save and share queries with Microsoft sign-in.

**Category:** Productivity › Tools

**Language:** English (United States)

**Homepage URL:** `https://<your-site>/` (the hosted `site/index.html`)

**Support URL:** `https://<your-site>/support.html`

**Description:**

Bring back the classic Advanced Find from Dynamics CRM and Dynamics 365, with the same ribbon, criteria editor and saved views, for any Microsoft Dataverse environment.

BUILD QUERIES THE CLASSIC WAY
• Look for any table and start from [new], a system view or one of your saved views
• Add conditions on fields and related tables, including many-to-one, one-to-many and many-to-many relationships, nested as deep as you need
• Select rows and group them with Group AND or Group OR, or use each row's menu to ungroup, switch AND/OR, add clauses and delete
• The full legacy operator list: Contains, Begins With, On or After, Last X Days, Older Than X Months, fiscal periods, Equals Current User, Equals Current User's Teams and more
• Pick lookup values in Look Up Records and choice values in Select Values
• Details collapses a saved view's criteria into a readable summary

SEE AND WORK WITH RESULTS
• Sort by any column, resize columns by dragging, page 50 records at a time and jump by first letter
• Open records and lookups in Dynamics 365
• Edit in Grid: change text, numbers, dates, choices, yes/no and lookup values right in the results, then save them all at once
• New, Edit, Activate, Deactivate, Delete, Assign, Share, Copy a Link, Email a Link and Run Workflow
• Export to Excel (.xlsx) for one page or every page, up to 10,000 records

SAVED VIEWS
• Save and Save As create personal views in Dataverse, so they also appear in your model-driven apps
• Edit Columns with Add Columns (including related tables), Configure Sorting and column widths
• Activate, Deactivate, Delete, Assign and Share saved views with Read, Write, Delete, Assign and Share permissions
• Set a default view per table, and copy or email links to views

SIGN-IN AND PRIVACY
• Sign in with Microsoft using the Dynamics 365 sign-in you already have in your browser. Nothing to set up
• Everything runs in your browser and talks only to your Dynamics 365 environment. There are no servers in between, no analytics and no tracking
• Every change uses your own Dataverse security roles, and deletions and status changes ask for confirmation first

Help and troubleshooting are on the support page.

Supports commercial environments on *.crm*.dynamics.com.

An independent tool. Not affiliated with or endorsed by Microsoft. Dynamics 365 and Dataverse are trademarks of Microsoft.

## Graphic assets

| Asset | File | Required size |
|---|---|---|
| Store icon | `icons/icon128.png` | 128 × 128 |
| Screenshots | `store/screenshot-1-query.png` … `screenshot-5-lookup.png` | 1280 × 800 |
| Small promo tile | `store/promo-tile-440x280.png` | 440 × 280 |

Suggested screenshot captions: 1 Build queries with the classic criteria editor · 2 Work with results from the ribbon · 3 Manage your saved views · 4 Share saved views with users and teams · 5 Look up records the familiar way

## Privacy practices tab

**Single purpose:** Query and manage Microsoft Dataverse (Dynamics 365) records using the classic Advanced Find interface.

**Permission justifications:**

- Host permission `https://*.dynamics.com/*` (optional): Requested at sign-in, for the single environment URL the user enters, so the extension can call that environment's Dataverse Web API. It is never requested in advance and covers only Dynamics 365 environments.

**Remote code:** No, I am not using remote code. All JavaScript is included in the package. The extension's Content Security Policy only allows scripts from the package and connections to *.dynamics.com.

**Data usage**, which you declare in the dashboard: tick the types the extension handles.

- Personally identifiable information: yes. Records shown from Dataverse, such as contact names and email addresses, are displayed to the signed-in user.
- Authentication information: no. Sign-in uses the browser's own Dynamics 365 session; the extension never sees passwords, cookies or tokens.
- Website content: yes. Dataverse records and metadata are displayed.
- All other types: no.

Certify all three statements: data is not sold to third parties, is not used or transferred for purposes unrelated to the single purpose, and is not used to determine creditworthiness or for lending.

**Privacy policy URL:** `https://<your-site>/privacy.html`. Host the `site/` folder first; `PUBLISHING.md` step 2 shows how.

## Test instructions for the reviewer

The extension needs a Microsoft Dynamics 365 environment. Fill in a test account before submitting (a free Dynamics 365 Sales trial works; don't give the reviewer a production account):

> Environment URL: `https://<your-trial>.crm.dynamics.com`
> Username: `<test user>` · Password: `<password>`
>
> Click the toolbar icon, enter the environment URL and choose Sign in with Microsoft, then sign in with the account above in the window that opens. In Advanced Find choose Select › Address 1: City, type a city and choose Results on the ribbon. Saved Views, Share, Assign, Edit Columns, Export to Excel and Edit in grid all work in that environment.

## Distribution tab

Visibility: Public, or Unlisted or Private (domain-restricted) if you want it only for your organization. Regions: all.
