# Prototypes

Work tried outside the Biblion Mx app. None of it is part of the app, and the app's build, checks and tests do not
read this folder. Every book, person, publisher and price in it is made up.

| Folder | What it is | How to make it again |
| --- | --- | --- |
| `website-mockup/` | The shop's website as one file, English and Bangla | `node build.mjs`, then `node examples-build.mjs` for the examples file |
| `events-design/assets/` | The fonts and logo the mock-up builds in | |
| `examples/` | Pictures of several books in one top view, made by `stills/comp.py` | `python3 comp.py` in `stills/` |
| `for-owner/` | The example pages last shown to the owner (10 Dec 2026) | |

Decisions are in `docs/WEBSITE_DECISIONS.md` and `docs/INTAKE_DECISIONS.md`; the state of everything is in
`docs/STATUS.md`.
