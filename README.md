<!-- Patternsmith · © 2026 Silverlight DevTech. All rights reserved. -->
# Patternsmith

A regular expression and JSON tester that runs entirely on this device.

Use it online: https://lance6x5.github.io/patternsmith/

## What it does

**Regex tester**
- Flags g, i, m, s and u, with live highlighted matches as you type.
- A table of every match: its position, the matched text, and each capture group (named groups included).
- Empty matches and Unicode (with the u flag) are handled as JavaScript handles them.
- Replacement preview using `$1`, `$&` and `$<name>`.
- An explanation that breaks the pattern into parts (groups, classes, quantifiers, anchors, alternation, back-references) with a plain-language note for each. Anything outside the common syntax is marked "not explained".
- A `catastrophic-risk` warning for nested repeats such as `(a+)+`.
- Matching runs in a Web Worker with a time limit (1.5 seconds). A pattern that runs too long is stopped with a clear message, and the page stays responsive.
- History of recent tests, kept on this device.

**JSON tool**
- Live validation that reports the exact line and column of the first error, with the line shown and a caret under the problem.
- Format (2 spaces) and minify, and copy the output.
- A tree view with collapsible nodes that expand with a stagger.
- A path query for values, such as `items[0].name` or `$.users["first name"]`. The found value is highlighted in the tree.

**Everywhere**
- Starter examples for both tools.
- Light and dark themes (follows the system; the toggle is remembered).
- An optional sound for successful matches, off by default. Turn it on with the Sound button.
- Motion is kept to a minimum when the system asks for reduced motion.

## Privacy

Patternsmith makes no network requests. Everything you type stays in the page, and the only thing saved is your history, theme and sound choice in this browser's local storage.

## Run it

- **Windows:** double-click `start.cmd`. It uses Node.js if installed, otherwise the PowerShell server that ships with Windows.
- **Mac or Linux:** double-click `start.command`, or run `./start.command`.
- **With Node.js 22 or later:** `node scripts/serve.mjs --open`. Add `--base=/patternsmith/` to serve it under a sub-path, as GitHub Pages does.

The app is then at http://localhost:5246/. Once it has loaded once, it also works offline.

## Test

```
npm test                 # unit tests: node --test "tests/unit/**/*.test.js"
npm run typecheck        # type check of src/ with the TypeScript copy that ships with VS Code
npm run test:browser     # headless Chrome or Edge: root and /patternsmith/ paths, reload, offline
```

No npm packages are needed. `npm` is only used to run the scripts in `package.json`.

## Layout

- `index.html`, `styles.css`: the page and its styling (colours for both themes are checked for contrast by a unit test).
- `fonts/`: the three typefaces (Playfair Display, Source Serif 4, JetBrains Mono), listed with their checksums and licence in `THIRD-PARTY-NOTICES.md`.
- `src/regex/`: tokenizer, matcher, risk check, time limit and worker.
- `src/json/`: parser with positions, tree model, path query.
- `src/ui/`: the page logic. `src/fx.js` holds the animations and sound.
- `sw.js`: the offline cache. Its `VERSION` matches `package.json`.
- `CHANGELOG.md`: what changed in each version.

## Licence

Proprietary. See `LICENSE`.
