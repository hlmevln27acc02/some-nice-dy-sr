#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

let ROOT_DIR = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
let DRY_RUN = process.argv.includes("--dry-run");
let IGNORED_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage"]);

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

function isIdentStart(ch) {
  return /[A-Za-z_$]/.test(ch);
}

function isIdentPart(ch) {
  return /[A-Za-z0-9_$]/.test(ch);
}

// Returns character index ranges [start, end] for `const` declaration keywords
function findConstDeclarationSpans(code) {
  let spans = [];
  let len = code.length;
  let i = 0;

  // Tracks brace depth inside template literal ${...} expressions: { braceDepth, returnToTemplate: true }
  let exprBraceStack = [];
  let lastSignificantToken = null; // e.g., { type: "punct" | "ident" | "keyword", value }

  function canStartRegex() {
    if (!lastSignificantToken) return true;
    if (lastSignificantToken.type === "punct") {
      return !["}", ")", "]"].includes(lastSignificantToken.value);
    }
    if (lastSignificantToken.type === "keyword") {
      return ["return", "throw", "case", "typeof", "void", "delete", "in", "of", "yield", "await"].includes(
        lastSignificantToken.value
      );
    }
    return false;
  }

  function skipString(quote) {
    i += 1; // skip opening quote
    while (i < len) {
      let ch = code[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) {
        i += 1;
        break;
      }
      i += 1;
    }
    lastSignificantToken = { type: "punct", value: quote };
  }

  function skipTemplateLiteral() {
    i += 1; // skip opening `
    while (i < len) {
      let ch = code[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "`") {
        i += 1;
        lastSignificantToken = { type: "punct", value: "`" };
        return;
      }
      if (ch === "$" && code[i + 1] === "{") {
        i += 2; // skip ${
        exprBraceStack.push({ depth: 1 });
        lastSignificantToken = { type: "punct", value: "{" };
        return; // resume normal scanning inside ${...} until matching }
      }
      i += 1;
    }
    lastSignificantToken = { type: "punct", value: "`" };
  }

  function skipRegexLiteral() {
    i += 1; // skip opening /
    let inCharClass = false;
    while (i < len) {
      let ch = code[i];
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "[" && !inCharClass) {
        inCharClass = true;
        i += 1;
        continue;
      }
      if (ch === "]" && inCharClass) {
        inCharClass = false;
        i += 1;
        continue;
      }
      if (ch === "/" && !inCharClass) {
        i += 1;
        while (i < len && /[a-zA-Z]/.test(code[i])) {
          i += 1;
        }
        break;
      }
      i += 1;
    }
    lastSignificantToken = { type: "punct", value: "/" };
  }

  while (i < len) {
    let ch = code[i];

    // Whitespace
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Line comment
    if (ch === "/" && code[i + 1] === "/") {
      i += 2;
      while (i < len && code[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    // Block comment
    if (ch === "/" && code[i + 1] === "*") {
      i += 2;
      while (i < len && !(code[i] === "*" && code[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }

    // Single- or double-quoted strings
    if (ch === "'" || ch === '"') {
      skipString(ch);
      continue;
    }

    // Template literal
    if (ch === "`") {
      skipTemplateLiteral();
      continue;
    }

    // Regex literal vs division operator
    if (ch === "/") {
      if (canStartRegex()) {
        skipRegexLiteral();
      } else {
        i += 1;
        lastSignificantToken = { type: "punct", value: "/" };
      }
      continue;
    }

    // Track braces inside template expressions ${...}
    if (exprBraceStack.length > 0) {
      let top = exprBraceStack[exprBraceStack.length - 1];
      if (ch === "{") {
        top.depth += 1;
      } else if (ch === "}") {
        top.depth -= 1;
        if (top.depth === 0) {
          exprBraceStack.pop();
          i += 1; // consume closing }
          // Continue scanning the rest of the template literal after ${...}
          while (i < len) {
            let tCh = code[i];
            if (tCh === "\\") {
              i += 2;
              continue;
            }
            if (tCh === "`") {
              i += 1;
              lastSignificantToken = { type: "punct", value: "`" };
              break;
            }
            if (tCh === "$" && code[i + 1] === "{") {
              i += 2;
              exprBraceStack.push({ depth: 1 });
              lastSignificantToken = { type: "punct", value: "{" };
              break;
            }
            i += 1;
          }
          continue;
        }
      }
    }

    // Identifiers and keywords
    if (isIdentStart(ch)) {
      let start = i;
      i += 1;
      while (i < len && isIdentPart(code[i])) {
        i += 1;
      }
      let word = code.slice(start, i);

      // Ignore property names after '.' (e.g. obj.const)
      let isPropertyAccess =
        lastSignificantToken?.type === "punct" && lastSignificantToken.value === ".";

      if (word === "const" && !isPropertyAccess) {
        // Look ahead past whitespace/comments to confirm it's a declaration
        let look = i;
        while (look < len) {
          if (/\s/.test(code[look])) {
            look += 1;
          } else if (code[look] === "/" && code[look + 1] === "/") {
            look += 2;
            while (look < len && code[look] !== "\n") look += 1;
          } else if (code[look] === "/" && code[look + 1] === "*") {
            look += 2;
            while (look < len && !(code[look] === "*" && code[look + 1] === "/")) look += 1;
            look += 2;
          } else {
            break;
          }
        }

        let nextCh = code[look];
        // A `const` declaration is followed by an identifier, `{` (object destructuring), or `[` (array destructuring)
        if (nextCh && (isIdentStart(nextCh) || nextCh === "{" || nextCh === "[")) {
          spans.push({ start, end: i });
          lastSignificantToken = { type: "keyword", value: "let" };
          continue;
        }
      }

      lastSignificantToken = { type: "ident", value: word };
      continue;
    }

    // Punctuation / operators
    i += 1;
    lastSignificantToken = { type: "punct", value: ch };
  }

  return spans;
}

function getLineNumber(text, index) {
  let line = 1;
  for (let idx = 0; idx < index; idx += 1) {
    if (text[idx] === "\n") line += 1;
  }
  return line;
}

function replaceConstWithLet(text, spans) {
  let sorted = [...spans].sort((a, b) => b.start - a.start);
  let updated = text;
  for (let { start, end } of sorted) {
    updated = updated.slice(0, start) + "let" + updated.slice(end);
  }
  return updated;
}

let jsFiles = findJsFiles(ROOT_DIR);
let changedFiles = 0;
let totalChanges = 0;

for (let filePath of jsFiles) {
  let original = fs.readFileSync(filePath, "utf8");
  let spans = findConstDeclarationSpans(original);
  if (spans.length === 0) continue;

  let rel = path.relative(ROOT_DIR, filePath);
  for (let { start } of spans) {
    console.log(`${rel}:${getLineNumber(original, start)} -> const to let`);
  }

  if (!DRY_RUN) {
    let updated = replaceConstWithLet(original, spans);
    fs.writeFileSync(filePath, updated, "utf8");
  }

  changedFiles += 1;
  totalChanges += spans.length;
}

console.log(
  `${DRY_RUN ? "[Dry run] " : ""}Updated ${totalChanges} declaration(s) across ${changedFiles} file(s).`
);