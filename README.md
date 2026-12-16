# SkillLoop V2

Students find peers, compare wishlists and agree on a two-way learning session. This branch is a release candidate. The [AIRICE ’26 release](https://github.com/axrbruh-prog/SkillLoop/releases/tag/v1.0.0) and [original video](https://github.com/axrbruh-prog/SkillLoop/releases/download/v1.0.0/SkillLoop.mp4) describe V1.

## Run locally

Use Node.js 24 and npm. The server uses built-in SQLite and Sharp's platform-specific image decoder. Install with optional dependencies enabled. Use `npm.cmd` and `npx.cmd` if PowerShell restricts scripts.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). Use that exact host. Stop development before running `npm run build` followed by `npm start` on the same port. The optimized server still defaults to local HTTP. See [deployment and recovery](DEPLOYMENT.md) before public hosting.

No credentials are required for email registration or the demo. Google is optional and disabled until configured. Copy the relevant settings from `.env.example` to an ignored `.env` for local development. The server reads it at startup.

### Try a swap

1. Choose **Explore demo** and Zara Malik. Search for Python and open Ali Raza. Zara teaches Graphic Design and wants Python Programming. Ali covers the other direction.
2. Choose **Swap**, select the two skills, enter the goal, proposed time and message, then review and send.
3. Under Exchanges choose **Try as Ali Raza**, accept and confirm the simulated lesson. Switch back to Zara on that exchange and confirm. Check the completed agreement in Passport.

Each demo space starts with 32 fictional profiles. It is temporary, private to the browser and expires after one hour or a server restart. Signing out ends browser access. Demo changes never write to the persistent directory. Separate browsers get separate spaces. Use fictional information only.

For real synchronization, create two email accounts in separate browser profiles. Each needs a name, department, semester, availability, introduction, level and 1–8 different skills on each side. The first offer sets the main discipline. A new installation starts with no registered peers. Registered accounts see other registered profiles. Hide a profile from discovery in Profile. Existing exchange partners retain access to the profile and photo. Emails stay out of the directory. Skill levels and campus affiliation are self-reported.

## Discover and Radar

Both views use the same filtered, relevance-ranked results. **Teaches** searches a student's offers. **Wants to learn** searches their wishlist. **Search all** also searches names, departments and disciplines. A discipline filter checks any offered skill in that group. A contradictory scope returns no results. Select a suggestion with arrow keys and Enter or dismiss with Escape. Remove individual filters or reset them together.

| Try | Meaning |
| --- | --- |
| `Pyhton`, `python pro` | Typo or word prefix |
| `Graphic Designing`, `JS`, `UIUX` | Search aliases |
| `Raza Ali`, `CS`, `BSCS` | Name or department |
| `Someone who can teach Python` | Python teachers |
| `Students teaching Python who want Graphic Design` | Both directions required on the same profile |

The parser supports common English teaching and learning phrases. All remaining terms are required. It normalizes case, accents and punctuation and permits a single edit or adjacent transposition on words at least four characters long. Exact terms rank above prefixes and typos. Names and offers carry more weight than wishlist hits of similar quality. Ties retain the existing reciprocal-first compatibility order. The 160-character query limit, fixed skill catalogue and supported grammar bound the search.

Compatibility remains the rounded mean percentage of the two wishlists covered by the other person's offers. Each skill counts once. An empty wishlist contributes zero. A reciprocal match needs coverage in both directions. For example, half of one wishlist and all of the other gives 75%. Search aliases do not change agreements or the formula in `client/model.js`.

Radar maps the first 18 results, or six on a small screen. Placement groups disciplines within each rank band. Select a node by touch, click or keyboard. Zoom with the buttons or + and −, pan by dragging or using the arrows, and fit with 0 or Reset view. Escape exits the expanded canvas. **Show list** includes every filtered result. Bright paths indicate reciprocal coverage. One-way connections show a single transfer. Unconnected students have no direct transfer. The circle view traces three real teaching directions and creates no group agreement. Motion can be paused and follows the system setting.

Changes apply to the saving session immediately. Other visible sessions refresh on focus and approximately every four seconds. Swap Studio rechecks eligibility as profiles change. The server validates both skills again on submission. Only one active agreement is allowed per pair. The recipient decides on pending proposals, and both students independently confirm completion. Passport retains the original agreement and planned minutes after edits.

## Verification

```sh
npm test
npm run build
npx playwright install chromium firefox webkit
npm run test:browser
npm run test:engines
npm audit
```

Set `TEST_BROWSER` to an installed Chrome executable to use it for Chromium tests. Node tests use temporary data and ports 5398 and 5401. The Chrome lifecycle suite uses port 5297. The cross-engine suite uses 5399, runs axe checks in Chromium and samples frame intervals. Both use in-memory stores and put screenshots under ignored `.local/v2/`. Keep these ports available. Google tests use locally signed fixtures and exercise the authorization request and rejection paths without contacting Google. Real Google sign-in and hosted persistence still require separate verification.

See [security and deployment notes](DEPLOYMENT.md) for configuration, privacy limits, backup and rollback.
