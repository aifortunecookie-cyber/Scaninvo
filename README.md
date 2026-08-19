<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1B2KC75Ac-bRmDmix246LhijP1ffrsmYC

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` and fill it with:
   - `VITE_GEMINI_API_KEY` (Gemini API key)
   - Firebase web config values (`VITE_FIREBASE_*`)
   - Optional: `VITE_MEMBERSHIP_VERIFY_URL`, admin emails, and password reset URLs for the admin panel
3. Run the app: `npm run dev`
