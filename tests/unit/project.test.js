/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */
// Checks the project's own rules: header comments, matching versions, a
// changelog in the agreed shape, relative URLs for Pages, and the offline shell.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const HEADER = "/* Patternsmith · © 2026 Silverlight DevTech. All rights reserved. */";

/** @param {string} dir @returns {string[]} files under dir, relative to ROOT */
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

const pkg = JSON.parse(read("package.json"));
const swVersion = /const VERSION = "([^"]+)";/.exec(read("sw.js"))?.[1];

test("every first-party script carries the copyright header on its first line", () => {
  const files = [...walk("src"), ...walk("tests/unit"), ...walk("scripts"), ...walk("tests/browser")].filter((f) => /\.(m?js)$/.test(f));
  assert.ok(files.length > 10);
  for (const f of files) {
    assert.equal(read(f).split("\n")[0].trimEnd(), HEADER, `${f} has no header on line 1`);
  }
  for (const f of ["styles.css", "sw.js"]) {
    assert.equal(read(f).split("\n")[0].trimEnd(), HEADER, `${f} has no header on line 1`);
  }
});

test("package.json matches the project rules", () => {
  assert.equal(pkg.name, "patternsmith");
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, "module");
  assert.equal(pkg.license, "UNLICENSED");
  assert.equal(pkg.author, "Silverlight DevTech");
  assert.equal(pkg.dependencies, undefined, "no npm dependencies");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test("the service worker version equals the package version", () => {
  assert.equal(swVersion, pkg.version);
});

test("the newest changelog entry has the same version as the package", () => {
  const changelog = read("CHANGELOG.md");
  assert.ok(changelog.startsWith("# Changelog\n\n## "), "the changelog starts with its title");
  const top = /^## (\d+\.\d+\.\d+) — \d{4}-\d{2}-\d{2}\n- /m.exec(changelog);
  assert.ok(top, "the first entry has the form '## x.y.z — YYYY-MM-DD' followed by a list item");
  assert.equal(top[1], pkg.version);
});

test("every URL in the app is relative, so it works under a Pages sub-path", () => {
  const files = ["index.html", "manifest.webmanifest", "sw.js", "styles.css", ...walk("src").filter((f) => f.endsWith(".js"))];
  for (const f of files) {
    const text = read(f);
    assert.doesNotMatch(text, /(href|src)="\//, `${f} has an absolute href or src`);
    assert.doesNotMatch(text, /url\(\//, `${f} has an absolute url()`);
    assert.doesNotMatch(text, /(from|import\()\s*["']\//, `${f} imports from an absolute path`);
    assert.doesNotMatch(text, /["'](\/)(?!\/)[a-z]+\.(js|css|html|svg|webmanifest)["']/, `${f} has an absolute file path`);
  }
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(read("sw.js").includes("register("), false, "registration lives in src/ui/app.js");
  assert.match(read("src/ui/app.js"), /register\("sw\.js"\)/);
});

test("the page has a Content-Security-Policy that blocks everything but the app itself", () => {
  const html = read("index.html");
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
  for (const directive of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'self'", "worker-src 'self'", "object-src 'none'", "base-uri 'self'"]) {
    assert.ok(csp.includes(directive), `CSP lacks ${directive}`);
  }
  assert.doesNotMatch(html, / style="/, "inline style attributes are not allowed by the policy");
  assert.doesNotMatch(html, /<script(?! type="module" src=)/, "no inline scripts");
});

test("the offline shell lists every script the app loads, and every listed file exists", () => {
  const sw = read("sw.js");
  const list = /const SHELL = \[([\s\S]*?)\];/.exec(sw)?.[1] ?? "";
  const shell = [...list.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(shell.length > 10, "sw.js has a SHELL list");
  for (const f of walk("src").filter((x) => x.endsWith(".js"))) {
    assert.ok(shell.includes(f), `${f} is missing from the offline shell in sw.js`);
  }
  for (const entry of shell) {
    if (entry === "./") continue;
    assert.ok(fs.existsSync(path.join(ROOT, entry)), `${entry} is listed in sw.js but does not exist`);
  }
});

test("GitHub Pages needs an empty .nojekyll file and the README has the online address", () => {
  assert.ok(fs.existsSync(path.join(ROOT, ".nojekyll")));
  assert.equal(fs.statSync(path.join(ROOT, ".nojekyll")).size, 0);
  assert.match(read("README.md"), /^Use it online: https:\/\/lance6x5\.github\.io\/patternsmith\/$/m);
});

test("the launchers and fallback server use the project's own port", () => {
  assert.match(read("scripts/serve.mjs"), /DEFAULT_PORT = 5246/);
  assert.match(read("scripts/serve.ps1"), /\[int\]\$Port = 5246/);
});
