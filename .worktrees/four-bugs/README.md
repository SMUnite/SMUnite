# SMUnite — Internationalization Hub

A MERN stack portal for SMU's Office of Internationalization & Linkages.

---

## Project Structure

```
SMUnite/
├── backend/          # Node.js + Express API
│   ├── models/       # Mongoose schemas
│   ├── routes/       # Express route handlers
│   ├── middleware/   # JWT auth middleware
│   ├── uploads/      # Uploaded document files
│   ├── .env          # Backend environment variables
│   └── server.js     # Entry point
│
└── frontend/         # React (Vite) app
    ├── src/
    │   ├── api/          # Axios instance
    │   ├── context/      # AuthContext
    │   ├── components/   # Sidebar, TopBar, Layout
    │   └── pages/        # All page components
    ├── .env          # Frontend environment variables
    └── index.html
```

---

## Prerequisites

- Node.js v18+
- MongoDB (local or MongoDB Atlas)
- npm

---

## Setup & Run

### 1. Backend

```bash
cd backend
npm install
```

Edit `backend/.env` and set your MongoDB URI:
```
PORT=5000
MONGO_URI=mongodb://localhost:27017/smunite
JWT_SECRET=your_secret_key_here
NODE_ENV=development
```

Start the backend:
```bash
npm run dev     # development (nodemon)
npm start       # production
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend runs on **http://localhost:3000** and proxies `/api` requests to the backend on port 5000.

---

## Create First Admin User

Use Postman or curl to register the first user:

```http
POST http://localhost:5000/api/auth/register
Content-Type: application/json

{
  "name": "SMUnite",
  "email": "admin@smu.edu",
  "password": "Admin@1234",
  "role": "admin",
  "title": "Administrator"
}
```

Then log in at **http://localhost:3000/login** with those credentials.

---

## Modules

| Module        | Route           | Description                                              |
|---------------|-----------------|----------------------------------------------------------|
| Login         | `/login`        | JWT auth with SSO placeholder                            |
| Dashboard     | `/dashboard`    | Stats, global map preview, recent activity, quick actions|
| GlobalMap     | `/globalmap`    | Interactive Leaflet map with partner pins                |
| Partners      | `/partners`     | Full CRUD for partner institutions (MOU, Exchange, etc.) |
| DocuHub       | `/docuhub`      | Document upload/management with school year & mobility   |
| ActivityLogs  | `/activitylogs` | Audit trail of all portal actions                        |
| Applicants    | `/applicants`   | Global mobility applicant tracking (inbound/outbound)    |
| Reports       | `/reports`      | Charts, pre-built templates, scheduled reports           |

---

## Key Data Fields Covered

- **Partners:** date signed, expiration, days before expiry, contact details, nature of cooperation, activity code, activities, school year
- **DocuHub:** repository by year, accomplishment report, inbound/outbound, MOU DB
- **Applicants:** student name, course & year, student leadership, pre/during/after mobility, mobility requirements, date of arrival, inbound/outbound, faculty, foreign visitors, Global Mobility Award qualifier, summary per person
- **Reports:** all of the above aggregated with charts

---

## Tech Stack

- **Frontend:** React 18, Vite, React Router v6, Axios, Recharts, Leaflet / React-Leaflet
- **Backend:** Node.js, Express 4, Mongoose, JWT, Multer, bcryptjs
- **Database:** MongoDB
