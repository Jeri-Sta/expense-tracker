#!/bin/bash
sleep 86400 # 24 hours
git branch -D backup/release-2026-12-15T18-50-47-070Z 2>/dev/null || true
echo "Backup branch backup/release-2026-12-15T18-50-47-070Z removed after 24h retention period"
