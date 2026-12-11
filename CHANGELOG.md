# Changelog

## 0.2.0 — 2026-12-11
- A new look: Patternsmith now reads like a galley proof. Black type on bright white (or white on true black in the dark theme), a newspaper-style masthead, and one proofing red used only for marks.
- Matches in your test text are bracketed, underlined and numbered in red, the way an editor marks copy. An empty match shows as a proofreader's insertion caret.
- Capture groups appear as numbered margin notes beside each match, and the explanation sets your pattern with footnote numbers, followed by one note per part, like a style guide.
- A JSON error now shows a red caret under the exact column and an editor's note; other problems are flagged as an editor's "Query".
- The first match or the first valid document is circled once in red pen. Everything still settles at once when your system asks for reduced motion.
- Set in Playfair Display, Source Serif 4 and JetBrains Mono, which ship with the app and work offline.

## 0.1.1 — 2026-11-30
- Published online at https://lance6x5.github.io/patternsmith/ (GitHub Pages), as well as running from this folder.
- The source is kept on GitHub and synced automatically after every change.

## 0.1.0 — 2026-12-04
- First version: a regular expression tester with flags, live highlighted matches, a table of every match with its groups, a replacement preview, a plain-language explanation of each part of the pattern, and saved history; and a JSON tool with validation that gives the exact line and column, formatting, minifying, a collapsible tree and a path query. Starter examples for both, light and dark themes, and an app that works offline.
