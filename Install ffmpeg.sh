#!/usr/bin/env bash
set -euo pipefail

if command -v ffmpeg >/dev/null 2>&1 && command -v ffprobe >/dev/null 2>&1; then
  echo "ffmpeg and ffprobe are already installed."
  ffmpeg -version | head -n 1
  ffprobe -version | head -n 1
  exit 0
fi

export DEBIAN_FRONTEND=noninteractive

echo "Updating package lists..."
sudo apt-get update -y

echo "Installing ffmpeg (includes ffprobe)..."
sudo apt-get install -y --no-install-recommends ffmpeg

echo "Verifying installation..."
ffmpeg -version | head -n 1
ffprobe -version | head -n 1