# 🚀 Quick Start - Fullstack Edunusantara LMS (Fixed Auto-Launch)

## 🎯 One-Command Launch (Recommended)

```bash
npm run dev
```

**What happens:**
1. ✅ Auto-runs database init
2. ✅ Starts server on http://localhost:4000
3. ✅ **Auto-opens browser** to the dashboard
4. ✅ No more directory listing - direct to app!

## 📋 Manual Steps (if needed)

### 1. Install Dependencies
```bash
npm install
```

### 2. Initialize Database (auto-done in dev script)
```bash
npm run init-db
```

### 3. Development Mode (Recommended)
```bash
npm run dev
```
- Uses nodemon (auto-restart on changes)
- Auto-opens browser
- Perfect for development

### 4. Production Mode
```bash
npm start
```
- Visit http://localhost:4000 manually

## ✅ Expected Flow After Launch

1. **Browser opens → Login/Register page** (if not logged in)
2. **Register new account** → auto-redirect to dashboard
3. **Dashboard loads** → subjects, leaderboard, progress
4. **Play games, complete quizzes** → earn points
5. **Real-time leaderboard updates** via WebSocket

## 🧪 Quick Verification Test

After `npm run dev`:

```
✅ Server logs: "🚀 Edunusantara running on http://localhost:4000"
✅ Browser auto-opens (or manual: localhost:4000)
✅ No directory listing - index.html loads
✅ Register user → login success → dashboard
✅ Leaderboard shows registered users
✅ Fun Games & subjects accessible
```

## 🔧 Troubleshooting

| Problem | Solution |
|---------|----------|
| "Cannot find module 'open'" | `npm install` |
| Browser doesn't auto-open | Manual: `http://localhost:4000` |
| Directory listing still shows | Restart server (`Ctrl+C`, `npm run dev`) |
| Port 4000 busy | Kill process: `npx kill-port 4000` |
| Database errors | `npm run init-db` then restart |
| VSCode Live Server conflict | Stop Live Server (port 5500), use backend only |

## 📱 What You'll See

```
Hero Banner → Quick Stats → Subjects Grid → Leaderboard
   ↓             ↓              ↓              ↓
Dashboard    Progress    Matematika     Real-time 
with all     Overview    Bahasa Indo    rankings
features!    0% → 100%   English, PPKn
```

**Fixed Issues:**
- ✅ No more directory listing on launch
- ✅ Direct to app on `npm run dev`
- ✅ Static files + SPA routing working
- ✅ Auto browser open
- ✅ Database auto-init

---

**Ready to launch! 🚀 Run `npm run dev` now!**
