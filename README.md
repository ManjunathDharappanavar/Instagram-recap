# InstaWrapped 2026

> **Your Instagram. Your 2026. Unwrapped.**

A Spotify Wrapped / YouTube Recap-inspired Instagram year-in-review web application built with **privacy first**. Upload your official Instagram JSON export ZIP file and explore your 2026 activity through bold, animated, shareable 9:16 story cards — processed **100% locally in your browser**.

---

## Key Features

- **100% On-Device Privacy Architecture** — Zero backend, zero servers, zero uploads, zero tracking, and zero `localStorage` / `sessionStorage` writes for personal data.
- **Browser-Enforced Security** — Ships with a strict Content Security Policy (`connect-src 'none'`) preventing outbound network requests from transmitting uploaded data.
- **Flexible Instagram JSON Parser** — Handles modern Meta Accounts Center folder structures and legacy formats, split files, Unix second/millisecond timestamps, ISO timestamps, malformed JSON warnings, and Instagram's UTF-8 mojibake encoding (emojis & accented characters).
- **Honest Analytics Engine** — Unavailable stats are returned as `null` and never fabricated or displayed as zeros. Clearly labels snapshot totals vs. timestamped 2026 activity and partial-year exports.
- **Interactive 9:16 Story Cards (8–12 Dynamic Slides)**:
  1. Introduction & 2026 Coverage
  2. Your Instagram Numbers
  3. Your Social Circle (Followers, Following, Unfollowed)
  4. Most Interacted People (with a **Blur Names** toggle for safe public sharing!)
  5. Your Instagram Personality (transparent rule-based classification citing your real numbers)
  6. Your Most Active Month (with Chart.js chart)
  7. Your Busiest Day (with category breakdown)
  8. Your Content Journey (Posts, Reels, Stories + optional local photo thumbnails)
  9. Your Activity Rhythm (peak weekday & time-of-day vibe)
  10. Stories & Saved Gems (when available)
  11. Your 2026 Timeline (stacked monthly Chart.js breakdown + heatmap strip)
  12. Shareable Final Summary Card
- **High-Res Story Exports (1080×1920 PNG)** — Download individual cards, download all cards, bundle all cards into a single ZIP, or share directly using the Web Share API.
- **Data Sources Transparency Modal** — Inspect exactly which JSON files were detected in your archive and any non-fatal warnings.
- **Accessible & Mobile-First** — Responsive layouts, keyboard arrow navigation, touch swipe gestures, tap zones, focus outlines, and `prefers-reduced-motion` support.

---

## Technology Stack

- **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)** — No frameworks or build step required.
- **[JSZip](https://stuk.github.io/jszip/)** — Local in-memory ZIP extraction and export bundling.
- **[Chart.js](https://www.chartjs.org/)** — Clean, responsive dark-theme charts.
- **[html2canvas](https://html2canvas.hertzen.com/)** — Sharp 1080×1920 (9:16) PNG card exports.
- **Google Fonts** (`Space Grotesk`, `Inter`, `Poppins`) with local system fallbacks.

---

## Folder Structure

```text
InstaWrapped/
├── index.html
├── css/
│   ├── style.css
│   ├── animations.css
│   └── responsive.css
├── js/
│   ├── app.js
│   ├── fileHandler.js
│   ├── instagramParser.js
│   ├── analytics.js
│   ├── wrapped.js
│   └── export.js
├── assets/
│   ├── images/
│   └── icons/
│       └── logo.svg
└── README.md
```

---

## How to Run Locally

Because InstaWrapped uses classic ES6+ scripts without a bundler or backend, you can run it in either of two ways:

1. **Direct open**: Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari).
2. **Local static server** (recommended for testing Web Share & clean origins):
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.

> **Note:** An internet connection is only needed to load the external JSZip, Chart.js, html2canvas scripts and Google Fonts from their CDNs. Your uploaded ZIP file is **never** sent over the network.

---

## How to Download Your Instagram Data

Menu names occasionally change inside Instagram, so look for the closest matching option:

1. Open **Instagram** and go to your profile menu.
2. Open **Accounts Center**.
3. Navigate to **Your information and permissions**.
4. Select **Download your information** → **Download or transfer information**.
5. Choose your Instagram account.
6. Select **All available information** or **Some of your information** (recommended: Posts, Stories, Comments, Likes, Followers & following, Messages).
7. Choose **JSON** as the file format (required — HTML exports are not supported).
8. Set the date range to cover **January 1, 2026 – December 31, 2026**.
9. Request and download the `.zip` archive (do not unzip it before uploading).

*Tip: Choosing "Low" media quality keeps your download small and fast.*

---

## Which Stats Require Which Export Files

| Stat / Card | Potential Instagram JSON Paths |
| --- | --- |
| Followers & New Followers | `followers_and_following/followers_*.json`, `followers.json` |
| Following Activity | `followers_and_following/following.json` |
| Recently Unfollowed | `followers_and_following/recently_unfollowed_*.json` |
| Posts & Reels | `your_instagram_activity/media/posts_*.json`, `reels.json`, `content/posts_*.json`, `media.json` |
| Stories | `your_instagram_activity/media/stories.json`, `content/stories.json`, `archived_stories.json` |
| Comments Made | `your_instagram_activity/comments/post_comments_*.json`, `reels_comments.json`, `comments.json` |
| Likes Given | `your_instagram_activity/likes/liked_posts.json`, `liked_comments.json` |
| Story Interactions | `your_instagram_activity/story_sticker_interactions/*.json`, `story_likes.json` |
| Saved Posts | `your_instagram_activity/saved/saved_posts.json` |
| DM Counts (Metadata Only) | `your_instagram_activity/messages/inbox/*/message_*.json` |

---

## Privacy Architecture

1. All files are read in memory using the browser's `File.arrayBuffer()` API and `JSZip`.
2. Private DM message text (`content`), attachments, links, passwords, emails, and login records are **never stored or rendered**. Only timestamps, sender counts, and 1-on-1 thread display labels are used for interaction counts.
3. Temporary media preview Object URLs (when local images exist) are tracked and revoked on **Exit & Clear** or page unload.
4. No personal information is ever written to `localStorage`, `sessionStorage`, cookies, or IndexedDB.
5. `index.html` enforces `<meta http-equiv="Content-Security-Policy" content="... connect-src 'none';">`.

---

## Known Limitations

- **HTML Exports**: Only Instagram JSON exports are supported.
- **Snapshot vs. Historical Growth**: Instagram exports sometimes omit timestamps for older followers/following entries. When timestamps are missing, total snapshot counts are labeled honestly rather than guessing 2026 growth.
- **Very Large Archives**: Archives over ~500 MB (typically containing high-res videos) may approach browser memory limits. Setting media quality to *Low* when requesting your export avoids this.
- **Web Share API**: Direct sharing to Instagram Stories works on supported mobile browsers; desktop browsers automatically fall back to downloading the PNG.

---

## Deploying to GitHub Pages

1. Push this repository to GitHub (keep `index.html` at the repository root).
2. Open **Settings** → **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
4. Select branch `main` (or `master`) and folder `/ (root)`, then click **Save**.
5. Your privacy-first InstaWrapped 2026 app will be live at `https://<your-username>.github.io/<repo-name>/`.

---

*Independent project — not affiliated with or endorsed by Instagram or Meta.*
