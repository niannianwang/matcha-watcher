# Marukyu Koyamaen Matcha Restock Watcher

Sends a phone notification when matcha from Marukyu Koyamaen comes back in stock. It covers the 11 "Principal matcha" teas.

## What changed in November 2026

Until November 2026, the shop showed stock on its public product pages. Anyone could see it, so a script on GitHub Actions could check for restocks without an account.

Around November 10, 2026, the shop stopped showing stock to visitors who are not logged in. Public tracking no longer works, so this project is now a Chrome extension. It checks the pages in your own browser, using the shop login you already have there.

**If you subscribed to the `koyamaen-matcha` topic in ntfy:** that topic came from the old script, so do not expect restock alerts from it anymore. Use the extension below.

## Chrome extension

### Setup (about 5 minutes)

1. Download this repo (**Code**, then **Download ZIP**) and unzip it.
2. Log in to [the shop](https://www.marukyu-koyamaen.co.jp/english/shop/account) in Chrome.
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and pick the `extension` folder.
4. Install **ntfy** on your phone: [iOS](https://apps.apple.com/us/app/ntfy/id1625396347) or [Android](https://play.google.com/store/apps/details?id=io.heckel.ntfy). Subscribe to a new topic with a name that is hard to guess, since anyone who knows the name can read it.
5. Click the extension icon, enter that topic and pick your teas.
6. Press **Send test ping**, then **Check now**.

### How it works

1. Every 30 minutes, Monday to Friday from 9:00 to 18:00 Japan time, it loads the page of each tea you picked.
2. It reads the stock of every size and compares it to the last check.
3. If a size went from out of stock to in stock, it sends a notification through [ntfy](https://ntfy.sh) that names the tea and the size.
4. It also notifies you if the shop logs you out, or if the pages change and it cannot read stock.

Your password is never read or stored. Your topic, your teas and the last known stock stay in your browser. Only the notification text goes to ntfy.

### Good to know

- Your computer has to be awake with Chrome open.
- Some restocks sell out in less than 30 minutes, so it can miss them.
- It makes automated page loads with your own shop account. Read the shop's [terms](https://www.marukyu-koyamaen.co.jp/english/shop/terms) and decide if you are comfortable with that. Please keep the checks slow and pick only the teas you want.

### Customizing

- **Teas:** edit `TEAS` in `extension/stock.js`.
- **Frequency and hours:** edit the values at the top of `extension/background.js`.

## The original script (August to November 2026)

`check_stock.py` and the workflow in `.github/workflows` are the first version. The script looked for the shop's sold out message on each public page and sent a notification when it disappeared.

When the shop removed that message for logged out visitors, every tea looked in stock. The script now treats a page with no stock status as unknown. It is still here in case the shop makes stock public again.
