# DAL – Digital Afterlife Locker

A professional, production-ready cross-platform mobile app for secure digital legacy management. Built with Expo React Native + Express + PostgreSQL.

## Architecture

- **Frontend**: Expo Router (file-based), React Native Web, Inter font, @tanstack/react-query
- **Backend**: Express on port 5000, PostgreSQL via DATABASE_URL, sessions via connect-pg-simple
- **Auth**: bcryptjs + express-session (SESSION_SECRET env var)

## Running the App

- Backend: `npm run server:dev` (port 5000)
- Frontend: `npm run expo:dev` (port 8081)

## Key Features

1. **Auth** – Login/Register with session persistence
2. **Dashboard** – Activity timeline, Dead Man Switch status, alive check
3. **Vault** – Encrypted text items (Notes, Passwords, Bank, Messages) + Media (images/videos)
4. **Nominees** – Manage beneficiaries with email/phone
5. **Security** – Configurable security modes (Ghost, Fortress, Lockdown, Phantom)
6. **Profile** – Account management and inactivity settings

## Database Tables

- `users` – user accounts
- `otp_codes` – OTP verification
- `nominees` – beneficiary records
- `vault_items` – encrypted text items
- `vault_media` – base64-encoded images/videos (encrypted in cloud)
- `security_modes` – per-user security mode config
- `activity_logs` – user activity history
- `session` – connect-pg-simple session store

## API Endpoints

### Auth
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`

### Vault Text
- `GET /api/vault?type=note|password|bank|message`
- `POST /api/vault`, `PUT /api/vault/:id`, `DELETE /api/vault/:id`

### Vault Media
- `GET /api/vault/media` – list all (metadata + thumbnail, no file data)
- `POST /api/vault/media` – upload base64 file (limit: 100MB JSON)
- `GET /api/vault/media/:id/file` – fetch full file as data URI
- `DELETE /api/vault/media/:id`

### Other
- `GET/PUT /api/nominees`, etc.
- `GET/PUT /api/security`
- `GET /api/activity`
- `POST /api/alive-check`

## Theme

Dark cybersecurity theme — `DAL_COLORS` in `constants/colors.ts`:
- Background: `#050508`, Surface: `#0D0D14`, Card: `#12121C`
- Accent: `#00D4FF` (cyan), Purple: `#8B5CF6`, Success: `#00C896`, Warning: `#FF9500`, Danger: `#FF3B30`
- Media accent: `#FF6B9D` (pink)

## User Preferences

- User communicates in Telugu/English mix; wants professional production-ready code
- NativeTabs for iOS 26+ liquid glass, ClassicTabLayout for Android/web
- useSafeAreaInsets throughout; Platform.OS checks for web (67px top, 34px bottom)
