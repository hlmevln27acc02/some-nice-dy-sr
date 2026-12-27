#!/usr/bin/env bash
set -euo pipefail

CHUNK_BYTES=$((50 * 1024 * 1024)) # 52,428,800 bytes (50 MiB)
JSON_FILE="Large Files.json"
GITIGNORE_FILE=".gitignore"

if [[ ! -s "$JSON_FILE" ]]; then
  printf '[]\n' > "$JSON_FILE"
fi

touch "$GITIGNORE_FILE"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Error: python3 is required to read and update '$JSON_FILE' safely." >&2
  exit 1
fi

get_file_size() {
  local target="$1"
  if stat -c '%s' "$target" >/dev/null 2>&1; then
    stat -c '%s' "$target"
  else
    stat -f '%z' "$target"
  fi
}

get_md5() {
  local target="$1"
  if command -v md5sum >/dev/null 2>&1; then
    md5sum -- "$target" | awk '{print $1}'
  elif command -v md5 >/dev/null 2>&1; then
    md5 -q -- "$target"
  else
    python3 -c '
import hashlib, sys
h = hashlib.md5()
with open(sys.argv[1], "rb") as f:
    for block in iter(lambda: f.read(1024 * 1024), b""):
        h.update(block)
print(h.hexdigest())
' "$target"
  fi
}

split_path_parts() {
  local file_path="$1"
  local dir_name base_name stem ext base_no_ext
  dir_name=$(dirname "$file_path")
  base_name=$(basename "$file_path")
  if [[ "$base_name" == *.* && "$base_name" != .* ]]; then
    stem="${base_name%.*}"
    ext=".${base_name##*.}"
    base_no_ext="${dir_name}/${stem}"
  else
    ext=""
    base_no_ext="${dir_name}/${base_name}"
  fi
  printf '%s\n%s\n' "$base_no_ext" "$ext"
}

# Escapes special .gitignore characters while preserving path slashes
escape_gitignore_path() {
  local raw_path="$1"
  python3 - "$raw_path" <<'PY'
import sys

p = sys.argv[1]
if p.startswith("./"):
    p = p[2:]

# Escape leading '#' or '!' which have special meaning in .gitignore
# Escape glob/special characters: \ * ? [ ]
out = []
for idx, ch in enumerate(p):
    if ch in ("\\", "*", "?", "[", "]"):
        out.append("\\" + ch)
    elif idx == 0 and ch in ("#", "!"):
        out.append("\\" + ch)
    else:
        out.append(ch)

print("".join(out))
PY
}

ensure_in_gitignore() {
  local raw_path="$1"
  local escaped_entry
  escaped_entry=$(escape_gitignore_path "$raw_path")

  python3 - "$GITIGNORE_FILE" "$escaped_entry" <<'PY'
import os, sys

gitignore_path, entry = sys.argv[1:]
existing_lines = []
if os.path.exists(gitignore_path):
    with open(gitignore_path, "r", encoding="utf-8") as f:
        existing_lines = [line.rstrip("\r\n") for line in f]

if entry in existing_lines:
    sys.exit(0)

needs_leading_newline = False
if os.path.exists(gitignore_path) and os.path.getsize(gitignore_path) > 0:
    with open(gitignore_path, "rb") as f:
        f.seek(-1, os.SEEK_END)
        if f.read(1) != b"\n":
            needs_leading_newline = True

with open(gitignore_path, "a", encoding="utf-8") as f:
    if needs_leading_newline:
        f.write("\n")
    f.write(entry + "\n")
PY
}

# Returns 0 if JSON has a matching up-to-date record (orig md5 + all parts exist & md5 match), 1 otherwise
is_record_up_to_date() {
  local file_path="$1"
  local current_md5="$2"
  local expected_chunks_json="$3"

  python3 - "$JSON_FILE" "$file_path" "$current_md5" "$expected_chunks_json" <<'PY'
import hashlib, json, os, sys

json_path, orig_path, current_md5, expected_raw = sys.argv[1:]
expected_chunks = json.loads(expected_raw)

with open(json_path, "r", encoding="utf-8") as f:
    records = json.load(f)

matching = [r for r in records if r.get("original_file") == orig_path]
if not matching:
    sys.exit(1)

rec = matching[-1]
if rec.get("md5") != current_md5:
    sys.exit(1)

parts = rec.get("parts")
if not isinstance(parts, list) or len(parts) != len(expected_chunks):
    sys.exit(1)

def file_md5(path):
    h = hashlib.md5()
    with open(path, "rb") as pf:
        for chunk in iter(lambda: pf.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()

for idx, exp in enumerate(expected_chunks):
    part_rec = parts[idx]
    part_file = part_rec.get("file")
    exp_part_file = exp["file"]
    if part_file != exp_part_file or part_rec.get("part") != exp["part"]:
        sys.exit(1)
    if not os.path.isfile(part_file):
        sys.exit(1)
    if os.path.getsize(part_file) != exp["size_bytes"]:
        sys.exit(1)
    if not part_rec.get("md5") or file_md5(part_file) != part_rec["md5"]:
        sys.exit(1)

sys.exit(0)
PY
}

delete_existing_chunks() {
  local file_path="$1"
  local base_no_ext="$2"
  local ext="$3"

  python3 - "$JSON_FILE" "$file_path" <<'PY'
import json, os, sys

json_path, orig_path = sys.argv[1:]
with open(json_path, "r", encoding="utf-8") as f:
    records = json.load(f)

for r in records:
    if r.get("original_file") == orig_path:
        for p in r.get("parts", []):
            pf = p.get("file")
            if pf and os.path.isfile(pf):
                os.remove(pf)
PY

  shopt -s nullglob
  for candidate in "${base_no_ext}_Part_"*"${ext}"; do
    base_cand=$(basename "$candidate")
    stem_cand=$(basename "$base_no_ext")
    if [[ "$base_cand" =~ ^${stem_cand}_Part_[0-9]+${ext}$ ]]; then
      rm -f -- "$candidate"
    fi
  done
  shopt -u nullglob
}

upsert_record() {
  local orig_path="$1"
  local orig_size="$2"
  local orig_md5="$3"
  local chunk_size="$4"
  local parts_json="$5"

  python3 - "$JSON_FILE" "$orig_path" "$orig_size" "$orig_md5" "$chunk_size" "$parts_json" <<'PY'
import json, sys

json_path, orig, orig_bytes, orig_md5, chunk_bytes, parts_raw = sys.argv[1:]
with open(json_path, "r", encoding="utf-8") as f:
    data = json.load(f)

new_entry = {
    "original_file": orig,
    "original_size_bytes": int(orig_bytes),
    "md5": orig_md5,
    "chunk_size_bytes": int(chunk_bytes),
    "parts": json.loads(parts_raw),
}

updated = False
for i, item in enumerate(data):
    if item.get("original_file") == orig:
        data[i] = new_entry
        updated = True
        break
if not updated:
    data.append(new_entry)

with open(json_path, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)
    f.write("\n")
PY
}

while IFS= read -r -d '' file; do
  [[ "$file" == "./$JSON_FILE" || "$file" == "$JSON_FILE" ]] && continue

  base_check=$(basename "$file")
  if [[ "$base_check" =~ _Part_[0-9]+(\.[^.]+)?$ ]]; then
    continue
  fi

  # Ensure the large file path is escaped and added to .gitignore if missing
  ensure_in_gitignore "$file"

  file_size=$(get_file_size "$file")
  file_md5=$(get_md5 "$file")

  mapfile -t path_parts < <(split_path_parts "$file")
  base_no_ext="${path_parts[0]}"
  ext="${path_parts[1]}"

  expected_chunks_json=$(python3 - "$file_size" "$CHUNK_BYTES" "$base_no_ext" "$ext" <<'PY'
import json, math, sys

total_bytes = int(sys.argv[1])
chunk_bytes = int(sys.argv[2])
base_no_ext = sys.argv[3]
ext = sys.argv[4]

num_parts = math.ceil(total_bytes / chunk_bytes)
chunks = []
rem = total_bytes
for n in range(1, num_parts + 1):
    sz = min(chunk_bytes, rem)
    rem -= sz
    chunks.append({
        "part": n,
        "file": f"{base_no_ext}_Part_{n}{ext}",
        "size_bytes": sz,
    })
print(json.dumps(chunks))
PY
)

  if is_record_up_to_date "$file" "$file_md5" "$expected_chunks_json"; then
    echo "Skipping '$file': record and MD5 hashes (original + all chunks) are up to date."
    continue
  fi

  echo "Splitting '$file' (removing any previous chunks first)..."
  delete_existing_chunks "$file" "$base_no_ext" "$ext"

  prefix="${file}_Part_tmp_"
  split -b "$CHUNK_BYTES" -d -a 4 "$file" "$prefix"

  parts_entries=()
  part_num=1

  for tmp_chunk in "${prefix}"*; do
    [[ -e "$tmp_chunk" ]] || continue

    dest_name="${base_no_ext}_Part_${part_num}${ext}"
    mv -- "$tmp_chunk" "$dest_name"

    chunk_bytes=$(get_file_size "$dest_name")
    chunk_md5=$(get_md5 "$dest_name")

    entry=$(python3 -c 'import json, sys; print(json.dumps({"part": int(sys.argv[2]), "file": sys.argv[1], "size_bytes": int(sys.argv[3]), "md5": sys.argv[4]}))' \
      "$dest_name" "$part_num" "$chunk_bytes" "$chunk_md5")
    parts_entries+=("$entry")
    part_num=$((part_num + 1))
  done

  parts_json="["
  for i in "${!parts_entries[@]}"; do
    [[ $i -gt 0 ]] && parts_json+=","
    parts_json+="${parts_entries[$i]}"
  done
  parts_json+="]"

  upsert_record "$file" "$file_size" "$file_md5" "$CHUNK_BYTES" "$parts_json"
  echo "Updated '$JSON_FILE' with $((part_num - 1)) chunks for '$file'."

done < <(find . -type f -not -path '*/.*' -size +99M -print0)