# Charlotte's Macro Tracker

A mobile-first macro tracking app built with React + Vite. Designed for iPhone use via Safari Add to Home Screen.

## Goals (from Healthline calculator)
- Calories: 1,200 kcal
- Protein: 68g
- Fats: 37g
- Carbs: 165g

## Deploy to Vercel (5 minutes)

### Option A — Drag and drop (easiest)

1. Go to [vercel.com](https://vercel.com) and sign up / log in (free)
2. On the dashboard, click **Add New > Project**
3. Click **"deploy without a Git repository"** or look for the drag-and-drop import
4. Drag the entire `charlotte-macros` folder onto the Vercel dashboard
5. Vercel auto-detects Vite. Click **Deploy**
6. Done — you get a URL like `charlotte-macros.vercel.app`

### Option B — GitHub (recommended for updates)

1. Create a free GitHub account at [github.com](https://github.com)
2. Create a new repository called `charlotte-macros`
3. Upload all files from this folder to the repository
4. Go to [vercel.com](https://vercel.com), click **Add New > Project**
5. Import from GitHub, select your repository
6. Click **Deploy**
7. Any future changes you push to GitHub auto-redeploy

## Add to Charlotte's iPhone Home Screen

1. Open the deployed URL in **Safari** on her iPhone
2. Tap the **Share** button (box with arrow pointing up)
3. Scroll down and tap **"Add to Home Screen"**
4. Name it "Macros" and tap **Add**
5. It will appear as a full-screen app with no browser chrome

## Local development

```bash
npm install
npm run dev
```

## Data storage

Uses `localStorage` — data persists on the device across sessions. Each day is stored as a separate key (`cmacros_day_YYYY_M_D`). The week view shows the last 7 days.
