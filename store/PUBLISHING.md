# Publishing checklist: Legacy Advanced Find for Dataverse 1.0.0

Everything in this folder is ready. These are the steps only you can do, in order. Website and dashboard screens may look slightly different from what's described here.

## 1. Test against a real environment (about 10 minutes)

Reload the extension in chrome://extensions, sign in to a sandbox or test environment, and check:

- [ ] a query and its Results
- [ ] Save As, then reopen the view from Use Saved View
- [ ] Share and Assign on that saved view in Saved Views
- [ ] deleting a test record

If anything shows an error in the yellow bar, fix it before submitting.

## 2. Put the website online (about 10 minutes)

The `site/` folder is a complete small website: `index.html` (overview), `privacy.html`, `terms.html` and `support.html`. Upload the whole folder, keeping its `images` subfolder and `site.css`. Any of these works:

**GitHub Pages (free)**
1. Sign in at github.com and create a new **public** repository, for example `advanced-find`.
2. Choose **Add file › Upload files**, drag in everything inside `site/` (not the folder itself), and commit.
3. Open **Settings › Pages**, set **Source** to *Deploy from a branch*, choose `main` and `/ (root)`, and save.
4. After a minute your site is at `https://<your-username>.github.io/advanced-find/`.

**Netlify Drop (free, no Git)**
1. Go to app.netlify.com/drop and drag the `site` folder onto the page.
2. Create a free account so the site stays online, and rename it under **Site configuration** to something like `legacy-advanced-find`.
3. Your site is at `https://legacy-advanced-find.netlify.app/`.

**Your own website**
Upload the contents of `site/` to a folder such as `/advanced-find/` on your web host.

Write down your three addresses:

| Page | Address |
|---|---|
| Homepage | `https://<your-site>/` |
| Privacy policy | `https://<your-site>/privacy.html` |
| Support | `https://<your-site>/support.html` |

Open each one in a private browser window to confirm it loads without signing in.

## 3. Create your developer account (once)

1. Go to https://chrome.google.com/webstore/devconsole and sign in with the Google account you'll publish under. Turn on 2-Step Verification if asked.
2. Accept the developer agreement and pay the one-time $5 registration fee.
3. In **Account**: set the publisher name to **Sudheer Reddy**, set and verify the contact email **sudheerreddy66@gmail.com**, and answer the trader question (choose *non-trader* if you publish as an individual, not as a business).

## 4. Upload the package

1. Choose **New item** and upload `dist/legacy-advanced-find-1.0.0.zip`.
2. The item opens with its tabs. Fill them using `LISTING.md`:
   - **Store listing**: description, category, language, icon, screenshots, promo tile, homepage URL and support URL.
   - **Privacy**: single purpose, permission justifications, remote code (No), data usage, certifications and your privacy policy URL.
   - **Distribution**: Public (or Unlisted to share by link only).
   - **Test instructions** (if shown): the reviewer note from `LISTING.md`.
3. Save the draft and check each tab shows no warnings.

## 5. Submit

Choose **Submit for review**. You can let it publish automatically after approval or publish it yourself. Review usually takes a few days, and can take longer for extensions that sign in to other services. Google emails you at the contact address if they need anything. Reply from the dashboard.

## 6. After approval

- [ ] Copy the store page link and add an **Add to Chrome** button to `site/index.html` (replace the *Get started* button's link), then upload the site again.
- [ ] Note the extension ID from the store page. Your organization's admins need it to allow or force-install the extension.
- [ ] Optionally submit the same zip to Microsoft Edge Add-ons (free) at https://partner.microsoft.com/dashboard/microsoftedge. 

## Releasing updates

1. Change the code, then raise the version in `manifest.json` and in `index.html` (`<span id="build">`), for example to 1.0.1.
2. Add a section to `CHANGELOG.md`.
3. Run `./build.sh`.
4. In the dashboard, open the item, choose **Package › Upload new package**, and submit for review. Installed copies update automatically once it's approved.
5. If what the extension accesses or stores changes, update `site/privacy.html` (and its effective date) before submitting.
