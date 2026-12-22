#!/bin/sh
# Starts the website on macOS and Linux:  sh start.sh          (change the settings: sh start.sh settings)
# Uses Node.js 24 or newer. Without it, a copy from nodejs.org is placed in the folder ".node" here.
set -eu
cd "$(dirname "$0")"
version=24.24.0
[ -f server/main.mjs ] || { echo "Files are missing here. Download the whole folder again."; exit 1; }
new_enough() { "$1" -e 'process.exit(parseInt(process.versions.node) >= 24 ? 0 : 1)' >/dev/null 2>&1; }

node=node
if ! new_enough node; then
  node="$PWD/.node/bin/node"
  if ! new_enough "$node"; then
    case "$(uname -s)-$(uname -m)" in
      Darwin-arm64)               name=darwin-arm64; sum=a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14 ;;
      Darwin-x86_64)              name=darwin-x64;   sum=584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272 ;;
      Linux-aarch64|Linux-arm64)  name=linux-arm64;  sum=b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8 ;;
      Linux-x86_64)               name=linux-x64;    sum=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937 ;;
      *) echo "Install Node.js 24 or newer from https://nodejs.org, then start this again."; exit 1 ;;
    esac
    echo "Downloading Node.js $version (only the first time)..."
    new=$(mktemp -d ./.node-new-XXXXXX)
    trap 'rm -rf "$new"' EXIT
    url="https://nodejs.org/dist/v$version/node-v$version-$name.tar.gz"
    if command -v curl >/dev/null 2>&1; then curl -fL --progress-bar -o "$new/node.tar.gz" "$url"; else wget -O "$new/node.tar.gz" "$url"; fi
    if command -v sha256sum >/dev/null 2>&1; then got=$(sha256sum "$new/node.tar.gz"); else got=$(shasum -a 256 "$new/node.tar.gz"); fi
    [ "${got%% *}" = "$sum" ] || { echo "The download is not the expected file. Nothing was installed."; exit 1; }
    mkdir "$new/node"
    tar -xzf "$new/node.tar.gz" -C "$new/node" --strip-components 1
    rm -rf .node
    mv "$new/node" .node
    rm -rf "$new"
    trap - EXIT
  fi
  new_enough "$node" || { echo "Node.js does not run here. Install version 24 or newer from https://nodejs.org"; exit 1; }
fi
exec "$node" --disable-warning=ExperimentalWarning server/main.mjs "${1:-go}"
