#!/bin/bash
set -e

echo "========================================================"
echo "  Scaninvo iOS Build & Sync"
echo "========================================================"

echo "[1/3] Building Web Assets with Vite..."
npm run build

echo "[2/3] Syncing Capacitor iOS Project & CocoaPods..."
npx cap sync ios

echo "[3/3] Opening Xcode Workspace..."
echo "Opening ios/App/App.xcworkspace in Xcode..."
open ios/App/App.xcworkspace

echo "========================================================"
echo "  SYNC & PREPARATION COMPLETED SUCCESSFULLY!"
echo "  You can now Archive and Distribute to App Store in Xcode."
echo "========================================================"
