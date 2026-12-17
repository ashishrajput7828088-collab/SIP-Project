# AVEN — Academic Virtual Empowerment Network

Full-stack AI-powered student productivity platform built with **React + TypeScript + Vite** (Frontend), **Node.js + Express** (Backend), **MongoDB** (Database), and **Google Gemini AI**.

## Features
- **Dashboard**: Study Buddy, Today's Tasks with quick add, Completed History, Today's Schedule synced with Timetable, Red/Amber Deadline Urgency, and Recharts analytics.
- **Timetable & Reminders**: Upload college timetables (PDF, Image, DOCX, PPTX, TXT, CSV), review in Weekly Grid or Edit List, and get 15-minute Web Push class reminders.
- **Exams & Academic Calendar**: Upload exam date-sheets and full-year academic calendars with AI extraction.
- **Academic Planner**: Upload study materials to generate and save concise Markdown Smart Notes.
- **Focus Mode**: Drift-free Pomodoro timer with Web Audio alarm and session history.
- **AI Study Assistant**: Personalized Gemini chat with saved conversation history.

## Local Setup
1. **Backend** (`server/`):
   - Copy `server/.env.example` to `server/.env` and fill `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, and VAPID keys.
   - Run: `cd server && npm install && npm run dev`
2. **Frontend** (`client/`):
   - Copy `client/.env.example` to `client/.env` (`VITE_API_URL=http://localhost:5000`).
   - Run: `cd client && npm install && npm run dev`

## Live Deployment
- **Backend (Render)**: Root directory `server`, Build `npm install`, Start `npm start`, Health check `/api/health`. Set `MONGO_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `CLIENT_ORIGIN` (your frontend URL), and VAPID keys.
- **Frontend (Vercel / Netlify)**: Root directory `client`, Build `npm run build`, Output `dist`. Set `VITE_API_URL` to your deployed backend URL. `client/vercel.json` and `client/public/_redirects` are included for SPA routing.
