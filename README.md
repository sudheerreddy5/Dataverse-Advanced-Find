# Legacy Advanced Find for Dataverse 1.0.0

The classic Dynamics CRM / Dynamics 365 Advanced Find, rebuilt as a browser extension: the same ribbon, the same Look for / Use Saved View bar, the same criteria editor, Saved Views list, Share, Assign, Look Up Records and Edit Columns dialogs.

## Install for development

Open chrome://extensions or edge://extensions, enable Developer mode, choose Load unpacked and select this folder. Open Legacy Advanced Find for Dataverse from the toolbar and sign in to a Dynamics 365 environment. Use a sandbox or test environment while developing: the extension writes to Dataverse.

After changing files, reload the extension in chrome://extensions and reopen it from the toolbar. Reloading interrupts other open extension tabs, so finish work in them first.

## Build and publish

1. Raise `version` in `manifest.json` and the matching `<span id="build">` in `index.html`.
2. Run `./build.sh`. It checks the files and versions and writes `dist/legacy-advanced-find-<version>.zip`, containing only the files the extension needs.
3. Upload the zip in the Chrome Web Store Developer Dashboard. `store/LISTING.md` has the listing text, permission justifications, data disclosures and reviewer instructions. `store/` also holds the screenshots and promo tile.
4. Host the `store/site/` folder (overview, privacy policy, terms and support pages) and enter its addresses in the dashboard. `store/PUBLISHING.md` is the full step-by-step checklist, including free hosting options.

Release notes are in `CHANGELOG.md`.

The same zip can be submitted to Microsoft Edge Add-ons.

**This extension writes to Dataverse.** Save, Save As, Edit Properties, Share, Assign, Activate, Deactivate, Delete and Run Workflow act on your environment with your own security roles, exactly as the old Advanced Find did. Each destructive action asks for confirmation first. Requests that hit Dataverse service protection limits wait and retry automatically.

## Sign in

Enter your environment URL (for example `contoso.crm.dynamics.com`, or paste the full address from a Dynamics 365 tab) and choose **Sign in with Microsoft**. Allow access to that host when the browser asks.

- If you're already signed in to Dynamics 365 in this browser, Advanced Find opens straight away.
- If not, a Microsoft sign-in window opens. Sign in there; the window closes on its own and you're taken to Advanced Find.
- Next time, the extension reconnects on its own while your sign-in is still valid. **Disconnect** (top right, or FILE › Disconnect) returns you to the sign-in screen with your environment filled in.
- If the browser blocks third-party cookies, the extension says so. Allow third-party cookies for `[*.]dynamics.com` in the browser's cookie settings, then sign in again.

The last ten environment URLs are offered as suggestions. No passwords, cookies or access tokens are saved by the extension, and it needs no browser permissions other than access to the environment you sign in to.

## What's included

**Advanced Find tab.** Show: Query, Saved Views, Results. View: New, Save, Save As, Edit Columns, Edit Properties. Query: Clear, Group AND, Group OR, Details. Debug: Download Fetch XML.

- **Look for / Use Saved View.** Use Saved View lists [new], the table's System Views and your saved views (My Views). A new query starts with the columns of the table's Advanced Find View.
- **Criteria.** Choose Select to add a field or a related table. Related tables include many-to-one, one-to-many and many-to-many relationships, and can be nested. The field list is searchable. Every row has a × to delete it and an arrow menu: Select Row for conditions; Select Group, Ungroup, Change to OR/AND Group and Add Clause for groups. Operators and values line up in one column. Ctrl+Enter (⌘+Enter on Mac) runs the query. Select two or more rows in the same group, then choose Group AND or Group OR.
- **Operators.** The full legacy list: text (Contains, Begins With, Ends With and their negatives), numbers, dates (On, Today, Last 7 Days, This Month, Last X Days, Older Than X Months, fiscal year and period operators), lookups (Equals Current User, Equals Current User's Teams, Equals Current Business Unit), choices and Contains Data / Does Not Contain Data.
- **Values.** Lookups open Look Up Records (Look for, Look in, Search, multi-select with Selected records), or type a name and press Enter. Choices open Select Values. Two-option fields use a dropdown.
- **Details.** Saved views open with the criteria collapsed into a read-only summary, like the old UI. Choose Details to edit.
- **Edit Columns.** Common Tasks: Add Columns (including columns from related many-to-one tables), Configure Sorting (Sort By / Then By), Change Properties (column width) and Remove. Move columns with the arrows.

**Edit in Grid.** The checkbox on the ADVANCED FIND ribbon (Data) and the LIST TOOLS ribbon (Edit) turns updatable result cells into editors: text, memo, whole and decimal numbers, currency, dates (date-only and date-and-time, honoring the column's time zone behavior), choices, yes/no and lookups (bound through the lookup's navigation property, so customer lookups work for accounts and contacts). Changed cells are marked; Esc undoes a cell and Enter moves down. Save Changes (Ctrl+S) sends one PATCH per record with `If-Match: *`, so records are never created by accident; cleared lookups are removed with a DELETE on the reference. Rows that fail keep their changes and show the error. Leaving the results, paging or sorting with unsaved changes asks first. Related-table columns, status, owner, the record ID and multi-select choices are read-only.

**Results (LIST TOOLS tab).** Back to query returns to the criteria (so does the ADVANCED FIND tab). Records: New, Edit, Activate, Deactivate, Delete. Collaborate: Assign, Share, Copy a Link, Email a Link. Process: Run Workflow (on-demand workflows). Data: Export to Excel (this page, or all pages up to 10,000 records, as .xlsx). The grid sorts by header, pages 50 records at a time, filters by first letter and opens records or lookups in Dynamics.

**Saved Views (LIST TOOLS tab).** View: Record Type, Set As Default View. Records: Activate, Deactivate, Delete Saved View. Collaborate: Assign Saved Views, Share (Read, Write, Delete, Assign and Share per user or team), Copy a Link, Email a Link. Switch between Active and Inactive Saved Views from the title.

**FILE menu.** Save, Save As, Download Fetch XML, View Fetch XML, About, Disconnect. Disconnect is also at the top right.

## Left out

Follow, Unfollow, Start Dialog, Run Report, Book and Show As from the old ribbon aren't included. Activity feeds and dialogs are retired in Dataverse, and reports and charts aren't supported in the extension. Export to Excel offers only static worksheets.

## Notes

- Set As Default View is stored in this browser for each environment and table. It loads when you choose that table in Look for.
- Saved views are Dataverse personal views (userquery), so they also appear in model-driven apps.
- Activate and Deactivate on records change the status to the default status reason. Tables that need a special close action, such as resolving cases, return the platform's error.
- Queries are sent as GET requests with the FetchXML in the URL, so very large queries can hit URL length limits.
- Exports may contain business data.
- The extension only connects to `*.dynamics.com`; its Content Security Policy blocks everything else. No passwords, tokens or records are stored.
- Column widths you drag in Results are saved with the view.

## Development and tests

`mock.js` is an in-memory sample environment used only for development: open `index.html` directly from disk (not as an extension) and it runs against sample accounts, contacts, cases, users, teams and views. It is not included in the published package.
