# Release notes

## 1.0.0: first Chrome Web Store release

The classic Dynamics 365 Advanced Find, rebuilt as a browser extension for Microsoft Dataverse.

**Advanced Find**
- Classic ribbon with Show, View, Query, Data and Debug groups, plus the FILE menu.
- Look for any table and Use Saved View to start from [new], a system view or one of your saved views.
- Criteria editor with a searchable list of fields and related tables (many-to-one, one-to-many and many-to-many, nested), a delete button and menu on every row, Group AND / Group OR, and the full legacy operator list. Operators and values line up in one column at every nesting level.
- Look Up Records and Select Values pickers. Details shows saved views as a read-only summary.
- Edit Columns with Add Columns (including related tables), Configure Sorting and column widths. New columns start wide enough for their header.
- Ctrl+Enter (⌘+Enter on Mac) runs the query; a hint explains an empty query; tooltips say why a command is unavailable.

**Results**
- Back to query returns to the criteria, as does the ADVANCED FIND tab.
- Sortable, resizable columns (drag, double-click to fit, or use the arrow keys), 50 records per page, first-letter filter.
- New, Edit, Activate, Deactivate, Delete, Assign, Share, Copy a Link, Email a Link, Run Workflow and Export to Excel.
- Edit in Grid: change text, numbers, dates, choices, yes/no and lookup values right in the results. Changed cells are marked, Save Changes updates the records through the Dataverse Web API, and Discard Changes undoes them. You're asked before unsaved changes are lost.

**Saved Views**
- Saved views are Dataverse personal views. Save, Save As, Edit Properties, Share, Assign, Activate, Deactivate, Delete and Set As Default View.

**Sign-in, look and reliability**
- Sign in with the Dynamics 365 sign-in you already have in your browser. If you aren't signed in, a Microsoft sign-in window opens and closes by itself; next time the extension reconnects on its own. Disconnect is at the top right and on the FILE menu.
- No permissions beyond access to the environment you sign in to. Connections are limited to *.dynamics.com by the extension's Content Security Policy.
- Looks the same on Windows and Mac: Segoe UI where installed, otherwise the bundled Selawik font (SIL Open Font License).
- Automatic retry when Dataverse service protection limits are reached.
