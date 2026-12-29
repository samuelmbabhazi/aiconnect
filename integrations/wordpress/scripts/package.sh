#!/usr/bin/env bash
# Copies the scripts built by packages/elements into the plugin: the Web Components script, the MCP client, the PDF
# reader and the dictation script it loads from its own folder, and the script of the sign in return page. It writes
# assets/version.php, the version of the scripts' addresses, which changes with their content. Then zips
# the plugin into dist/aiconnect.zip, ready to upload in WordPress under Plugins, Add New. Build the SDK first with
# npm run build at the repository root.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
built="$here/../../packages/elements/dist"
scripts=(
  "$built/aiconnect-elements.js" "$built/aiconnect-elements.js.map" "$built/aiconnect-mcp.js"
  "$built/aiconnect-pdf.js" "$built/aiconnect-pcm-worklet.js" "$built/aiconnect-callback.js"
)

for script in "${scripts[@]}"; do
  if [[ ! -f "$script" ]]; then
    echo "Build the SDK first: npm run build at the repository root." >&2
    exit 1
  fi
done

mkdir -p "$here/aiconnect/assets" "$here/dist"
cp "${scripts[@]}" "$here/aiconnect/assets/"
# The version of the plugin's script addresses: a hash of the scripts it ships, the block editor's included.
version="$(cat "${scripts[@]}" "$here/aiconnect/blocks/chat/edit.js" | openssl dgst -sha256 -r | cut -c1-16)"
printf '<?php\n// Written by scripts/package.sh: a hash of the scripts in this release of the plugin.\nreturn %s;\n' \
  "'$version'" > "$here/aiconnect/assets/version.php"
rm -f "$here/dist/aiconnect.zip"
(cd "$here" && zip -qr dist/aiconnect.zip aiconnect)
echo "$here/dist/aiconnect.zip"
