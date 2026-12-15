# SkillLoop

**[Watch the two-minute demo · MP4](https://github.com/axrbruh-prog/SkillLoop/releases/download/v1.0.0/SkillLoop.mp4)** · [Release page](https://github.com/axrbruh-prog/SkillLoop/releases/tag/v1.0.0)

A local university marketplace where students teach one another without money changing hands. Discover a peer, see the overlap between two wishlists, negotiate a session and record what both students learned.

## Run locally

Use Node.js 24 with npm. The competition build was tested on Windows with Node 24.22.2. From the folder containing package.json, run

```sh
npm ci
npm run dev
```

Open [SkillLoop](http://127.0.0.1:5173). The Node process serves both the app and API. No separate SQLite installation, environment file, API keys or external services are required. Stop the running server with Ctrl+C. In a PowerShell environment that restricts npm scripts, use `npm.cmd` in place of `npm`.

To run the optimized local build instead, stop the development server first, then run

```sh
npm run build
npm start
```

## Judges’ quick start

Use the moon or sun on the sign-in screen or navigation bar to switch themes. The browser remembers your choice. Reduced-motion preferences are respected.

Use **Zara Malik** in a normal window and **Ali Raza** in a private window. Side by side, these show two independent sessions sharing the same database. Two tabs in one browser profile share a cookie. Alternatively, sign out using the exit icon and select the other account.

| Featured demo | Teaches | Wants |
| --- | --- | --- |
| Zara Malik | Graphic Design, Branding | Python Programming |
| Ali Raza | Python Programming, Web Development | Graphic Design |

Open **Explore demo** on the sign-in page and select a name. The two featured accounts and the fictional students under **View all** are intentionally public demos. No passwords are needed for them. Demo changes are shared and persistent. Use fictional information and images in demo accounts.

To try a private account, choose **Create account**, enter an email and a password of 8–128 characters, then complete the student profile. Select 1–8 offered skills and 1–8 different desired skills. The first offered skill sets the primary discipline. Students can edit their profile, upload a picture, replace it or remove it. Save to persist the changes.

## Two-minute video walkthrough

Prepare both windows before recording. Keep Ali on Exchanges and start with Zara signed out.

| Time | What to show |
| --- | --- |
| 0:00–0:15 | Choose Zara, open Profile, and show the skills she offers and wants. Mention the upload preview and initials fallback. |
| 0:15–0:35 | In Discover, search Python and select Developers and Reciprocal only. Open Ali's profile. Explain how they cover each other's entire wishlist. |
| 0:35–0:55 | Open Radar, select Ali, expand, then zoom in and reset. Highlight the two teaching directions. Exit expanded view. If time permits, show Skill circles and return to the radar. |
| 0:55–1:20 | Choose Propose swap. Keep Graphic Design and Python Programming. Enter “Make a poster and write a Python loop”, “Friday at 3 pm” and “Meet at the library?” Review and send. |
| 1:20–1:40 | Show Zara’s outgoing pending request. Switch to Ali, refresh if needed, accept, then confirm completion as a simulation of the finished session. |
| 1:40–2:00 | Return to Zara, refresh and confirm. Open Passport. Show the completed agreement, duration, skills taught and learned. Reload to demonstrate persistence. |

If a practice request is pending, the recipient can reject it before recording. If it is already accepted, both students must confirm completion to close it. The server allows only one active agreement per pair. Completed sessions remain in the history.

## How it works

- **Interface.** React and TypeScript render the application. Vite handles development and packaging. CSS, inline SVG, Lucide and Motion provide layout, custom discipline marks, controls and animation. Arial Narrow uses local fonts with fallbacks. The chain artwork and student covers are original illustrations. They do not represent student portfolios.
- **Data.** Express in `server.mjs` checks each request and uses Node's built-in SQLite driver. The local database is `.local/skillloop.sqlite`. It holds accounts, profiles, pictures, session digests and exchanges. Fresh installations start with 32 fictional students. A one-time upgrade adds up to 16 new profiles to earlier installations, skipping existing names and preserving exchange history. Saves update the current session immediately. Other active sessions refresh on focus, when visible again and approximately every four seconds.
- **Access.** Registration stores a salted scrypt hash. Random session cookies are HttpOnly and SameSite Strict with a seven-day lifetime. The database stores the SHA-256 digest of the session token. Logout revokes it. The server resolves the current student from the session, checks the submitted actor, and restricts exchange reads and actions to participants. The demo endpoint accepts only rows marked as fictional. Profiles and pictures are visible to signed-in students. Emails and password hashes are excluded from the directory.
- **Photos.** A JPG, PNG or WebP source up to 5 MB and 40 megapixels is center-cropped in the browser to 256 × 256. The server checks the WebP container, encoded size and dimensions, stores the image in SQLite and changes its URL on replacement. The original file is not retained.
- **Agreements.** Swap Studio requires each student to offer a skill the other currently wants. The server rechecks both directions on submission. Include a goal, duration, proposed time and message. Only the recipient can accept or reject a pending request. Both participants independently confirm completion. Dashboard counts follow the direction filter. Passport retains completed agreements and their original skills even when profiles change. Duration is the agreed time, not measured attendance.
- **Matching.** `client/model.js` canonicalizes names, removes duplicates and intersects each wishlist with the other student's offers. Divide each intersection size by its corresponding wishlist size, with zero for an empty wishlist. Average the two fractions, multiply by 100 and round. Reciprocal matches require both intersections and sort first. For example, one of two wishes met in one direction and one of one in the other yields 75%. The score measures coverage, not expertise.
- **Radar.** The center is the signed-in student. The outer nodes are the top 18 filtered results. Lime indicates reciprocal coverage, white one-way coverage and gray no direct overlap. Curves between peers represent actual skill overlap. Select a node by mouse, touch, Enter or Space. Zoom and drag to pan. Escape leaves expanded view. Show list gives access to every filtered student. Skill circles looks for directed three-person cycles starting with the current student. These are suggestions only.

## Verification

Run the following from the project root. Playwright's Chromium install is needed only for browser automation. Set `TEST_BROWSER` to an existing Chromium executable to use that instead.

```sh
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

The browser script launches its own production server on port 5297 and uses in-memory SQLite, so testing does not change the demonstration database. Screenshots are written under the ignored `.local` directory.

Verified locally on 15 December 2026

- Four Node tests passed, covering the official reciprocal scenario, skill aliases, duplicate removal, unequal coverage, one-way matches, missing skills and directed cycles.
- The browser suite checked theme persistence, moving artwork and search for a newly seeded student. Editing Ali's skills changed both students' match from 100% to 50%, back to 100%, then 50% and 100% after restoration. It also checked the live recommendation, Circle count, Radar pulses, swap eligibility and reload persistence.
- TypeScript and the production Vite build passed. Vite printed non-blocking warnings about ignored Motion module directives.
- Chromium passed registration, profile creation and edits, invalid and valid login, session reload, logout, demo restrictions, photo validation, upload, replacement, authenticated retrieval and removal.
- Browser tests passed the directory filters, empty state, keyboard entry, touch emulation, map and list selection, expansion, zoom, pan, directional animation, reduced motion, circles and proposal validation.
- Independent student sessions passed sending, accepting, rejecting and mutual completion. API checks blocked self-requests, duplicate active pairs, forged actors, unrelated accounts and invalid transitions. Dashboard, persistence and Passport checks passed. No unexpected console errors were recorded.
- Inspected rendered desktop and mobile screenshots at 1440 × 900 and 390 × 844. Mobile testing used emulated Chromium. Other engines, physical phones and screen readers were not tested.

## Scope

This is a loopback-only competition demo. It has no campus identity verification, password reset, OAuth, email delivery or public hosting. Skill levels are self-reported. The directory uses a fixed skill catalogue. All users sharing a running server see its data. Separate installations have separate databases.

The release video uses actual browser interactions against isolated demonstration data. The two confirmations simulate the end of a lesson. The repository excludes databases, test images, dependencies, builds, logs and environment files.
