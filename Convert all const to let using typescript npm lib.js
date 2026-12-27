#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

let require = createRequire(import.meta.url);
let tsModule = require("typescript");
let ts = tsModule?.ScriptTarget ? tsModule : tsModule?.default;

if (!ts?.ScriptTarget) {
  throw new Error(
    "Failed to load typescript module. Install a classic `typescript` build (e.g. `npm i -D typescript@5`) in the project root."
  );
}

let args = process.argv.slice(2);
let DRY_RUN = args.includes("--dry-run");
let VERBOSE = args.includes("--verbose");
let targetArg = args.find((arg) => !arg.startsWith("--"));
let ROOT_DIR = targetArg ? path.resolve(targetArg) : process.cwd();

let IGNORED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "coverage",
  "HTTPParty-HTTPServer",
]);

function findJsFiles(dir, results = []) {
  let entries = fs.readdirSync(dir, { withFileTypes: true });
  for (let entry of entries) {
    if (entry.name.startsWith(".") && entry.name !== ".") continue;
    let fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        findJsFiles(fullPath, results);
      }
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      results.push(fullPath);
    }
  }
  return results;
}

function getConstKeywordSpans(sourceText, filePath) {
  let sourceFile = ts.createSourceFile(
    filePath,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS
  );

  let declarationLists = [];

  function visit(node) {
    if (ts.isVariableDeclarationList(node) && (node.flags & ts.NodeFlags.Const) !== 0) {
      declarationLists.push(node);
    }
    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  let replacements = [];

  for (let declList of declarationLists) {
    let scanner = ts.createScanner(
      ts.ScriptTarget.Latest,
      false,
      ts.LanguageVariant.Standard,
      sourceText
    );
    scanner.setTextPos(declList.getStart(sourceFile));

    let token = scanner.scan();
    if (token === ts.SyntaxKind.ConstKeyword) {
      let start = scanner.getTokenStart();
      let end = scanner.getTokenEnd();
      if (sourceText.slice(start, end) === "const") {
        let line = sourceFile.getLineAndCharacterOfPosition(start).line + 1;
        replacements.push({ start, end, line });
      }
    }
  }

  return replacements;
}

function applyReplacements(sourceText, replacements) {
  let sorted = [...replacements].sort((a, b) => b.start - a.start);
  let updated = sourceText;
  for (let { start, end } of sorted) {
    updated = updated.slice(0, start) + "let" + updated.slice(end);
  }
  return updated;
}

let jsFiles = findJsFiles(ROOT_DIR);
let totalFilesChanged = 0;
let totalReplacements = 0;

for (let filePath of jsFiles) {
  let originalText = fs.readFileSync(filePath, "utf8");
  let spans = getConstKeywordSpans(originalText, filePath);

  if (spans.length === 0) continue;

  let relPath = path.relative(ROOT_DIR, filePath);

  if (VERBOSE) {
    for (let span of spans) {
      console.log(`${relPath}:${span.line} -> const to let`);
    }
  } else {
    console.log(`${relPath}: ${spans.length} const -> let`);
  }

  if (!DRY_RUN) {
    let updatedText = applyReplacements(originalText, spans);
    fs.writeFileSync(filePath, updatedText, "utf8");
  }

  totalFilesChanged += 1;
  totalReplacements += spans.length;
}

console.log(
  `${DRY_RUN ? "[Dry run] " : ""}Updated ${totalReplacements} declaration(s) across ${totalFilesChanged} file(s).`
);