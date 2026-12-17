# AVEN — Academic Virtual Empowerment Network

Full-stack AI-powered student productivity platform built with **React + TypeScript + Vite** (Frontend), **Node.js + Express** (Backend), **MongoDB** (Database), and **Google Gemini AI**.

## Features
- **Dashboard**: Study Buddy, Today's Tasks with quick add, Completed History, Today's Schedule synced with Timetable, Red/Amber Deadline Urgency, and Recharts analytics.
- **Timetable & Reminders**: Upload college timetables (PDF, Image, DOCX, PPTX, TXT, CSV), review in Weekly Grid or Edit List, and get 15-minute Web Push class reminders.
- **Exams & Academic Calendar**: Upload exam date-sheets and full-year academic calendars with AI extraction.
- **Academic Planner**: Upload study materials to generate and save concise Markdown Smart Notes.
- **Focus Mode**: Drift-free Pomodoro timer with Web Audio alarm and session history.
- **AI Study Assistant**: Personalized Gemini chat with saved conversation history.

## Deploy on Vercel from GitHub (Zero Errors)
Deploy this single GitHub repository as **2 Vercel Projects**:

1. **Backend Project (Vercel)**:
   - Import your GitHub repo in Vercel → set **Root Directory** to `server`.
   - Framework Preset: **Other** (uses `server/vercel.json` + `server/api/index.js`).
   - Add Environment Variables:
     - `MONGO_URI`
     - `JWT_SECRET`
     - `GEMINI_API_KEY`
     - `GEMINI_MODEL` = `gemini-3.5-flash-lite`
     - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
     - `CLIENT_ORIGIN` = your frontend Vercel URL
   - Deploy and verify `https://<your-backend>.vercel.app/api/health` returns `"mongoConnected": true`.

2. **Frontend Project (Vercel)**:
   - Import the same GitHub repo in Vercel → set **Root Directory** to `client`.
   - Framework Preset: **Vite** (Build: `npm run build`, Output: `dist`).
   - Add Environment Variable:
     - `VITE_API_URL` = `https://<your-backend>.vercel.app` (no trailing slash)
   - Deploy! (`client/vercel.json` handles all SPA route refreshes automatically.)

## Local Setup
1. **Backend**: `cd server && npm install && npm run dev`
2. **Frontend**: `cd client && npm install && npm run dev`
