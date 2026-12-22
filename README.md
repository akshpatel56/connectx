# ConnectX

Modern WhatsApp-style real-time communication platform where users register with their mobile numbers, discover other registered users, exchange instant messages & media, and make peer-to-peer **WebRTC internet voice calls**.

## Features

- **Authentication**: Mobile number registration & login with JWT (`djangorestframework-simplejwt`) + refresh tokens
- **Contacts**: Search registered ConnectX users by mobile number or name and connect immediately
- **Real-time Messaging**: Instant 1-on-1 chat over WebSocket (Django Channels + Daphne) with typing indicators, unread counts, timestamps, and read receipts
- **Media Sharing**: Image previews (with lightbox modal) and document/file uploads (up to 20 MB)
- **WebRTC Voice Calling**: Browser-to-browser audio calling with SDP offer/answer & ICE candidate signaling over WebSocket
- **Call Management**: Incoming call overlay, accept/reject/end, mute toggle, minimize-to-floating-pill, live call timer, and persistent call history
- **Chat Management**: Delete messages in real time, copy message text, in-chat search, emoji quick picker
- **User Profile**: Editable display name, avatar upload, about bio, real-time online status & last seen
- **Notifications**: In-app toast alerts, synthesized Web Audio message chime & call ringtone, optional browser desktop notifications
- **Security**: JWT-protected REST & WebSocket access, conversation membership checks, and user blocking/unblocking (blocks both messaging and calling)
- **Appearance**: Sleek Obsidian Dark and Crisp Light themes with one-click toggle

> **Note:** ConnectX internet voice calls work between registered ConnectX users via WebRTC. Calling ordinary mobile numbers outside ConnectX requires a separate telephony service.

## Architecture

- **Frontend**: React 18 + Vite + Tailwind CSS + Lucide Icons
- **Backend**: Python Django 5.2 + Django REST Framework + SimpleJWT + Django Channels + Daphne ASGI
- **Database**: SQLite for instant zero-config local dev; PostgreSQL ready via `DB_ENGINE=postgresql` (or `docker-compose.yml`)
- **Real-Time Layer**: `InMemoryChannelLayer` locally; Redis ready via `REDIS_URL` (or `docker-compose.yml`)

### Database Tables

- `connectx_user` — `id`, `phone`, `name`, `password`, `profile_image`, `about`, `is_online`, `last_seen`
- `connectx_conversation` — `id`, `created_at`, `updated_at`
- `connectx_conversation_member` — `conversation_id`, `user_id`
- `connectx_message` — `id`, `sender_id`, `conversation_id`, `content`, `media`, `media_type`, `media_name`, `media_size`, `is_read`, `is_deleted`, `created_at`
- `connectx_call` — `id`, `caller_id`, `receiver_id`, `status`, `started_at`, `answered_at`, `ended_at`
- `connectx_blocked_user` — `blocker_id`, `blocked_id`

## Quick Start (Local)

1. Double-click `start_connectx.bat`, **or** run in two terminals:

   ```powershell
   # Terminal 1 — Backend (Daphne ASGI + WebSockets)
   cd backend
   .\.venv\Scripts\daphne.exe -b 127.0.0.1 -p 8000 connectx.asgi:application

   # Terminal 2 — Frontend (React + Vite)
   cd frontend
   npm run dev
   ```

2. Open `http://localhost:5173`.

### Demo Accounts (password: `password123`)

| Name | Mobile Number |
| --- | --- |
| Aksh Patel | `+919876543210` |
| Krish Sharma | `+919123456789` |
| Priya Nair | `+919988776655` |
| Rohan Verma | `+919000111222` |

Open two browser windows (e.g. normal + incognito), log in as **Aksh** in one and **Krish** in the other, and test instant chat, media sharing, and WebRTC voice calling!

## Production Stack (PostgreSQL + Redis)

Copy `.env.example` to `.env`, update `DJANGO_SECRET_KEY`, and run:

```bash
docker compose up --build
```
