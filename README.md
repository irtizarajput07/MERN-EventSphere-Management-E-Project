# MERN-EventSphere-Management-E-Project

EventSphere Management is a full-stack expo and event management application built with the MERN stack. It provides separate, role-based portals for administrators, exhibitors and attendees, connected to a shared backend and MongoDB database.

Developed as an ADSE group eProject at Aptech Star Gate.

## Features

The application includes 33 modules across three responsive portals.

### Admin Portal — 13 modules

| Module | Functionality |
| --- | --- |
| Dashboard | Overview of users, expos, booths, registrations and other system statistics |
| Expo Management | Create, update, publish and manage expos |
| Booth Management | Manage booth availability, allocation and floor-plan positions |
| Exhibitors | View registered exhibitors and company details |
| Applications | Review exhibitor applications, supporting documents and application status |
| Attendees | View and manage attendee information |
| Sessions | Manage sessions, workshops and participant capacity |
| Speakers | Manage speaker information and session associations |
| Schedules | Manage expo schedules and activities |
| Locations | Manage venue locations and navigation details |
| Registrations | Review expo and session registrations |
| Feedback | Review and manage attendee feedback |
| Support Tickets | Manage support requests and update ticket status |

### Exhibitor Portal — 8 modules

- **Dashboard:** View company and participation statistics.
- **Company Profile:** Create and manage company information.
- **Explore Expos:** Discover published expos and participation opportunities.
- **My Applications:** Submit and track applications and supporting documents.
- **Products & Services:** Manage product and service listings.
- **Staff Management:** Manage company staff records.
- **Support Tickets:** Submit and track support requests.
- **Booth Reservation:** View floor plans and reserve available booths when eligible.

### Attendee Portal — 12 modules

- **Dashboard:** View personal expo and session activity.
- **Published Expos:** Browse published events and register.
- **My Registrations:** View and manage expo registrations.
- **Expo Schedule:** Explore scheduled event activities.
- **Exhibitor Directory:** Discover participating companies and their offerings.
- **Venue & Floor Plan:** View venue information and booth locations.
- **Sessions & Workshops:** Browse available sessions and workshops.
- **My Session Registrations:** View and manage session registrations.
- **My Bookmarks:** Save expos and sessions.
- **My Reminders:** Create and manage reminders.
- **My Feedback:** Submit and view expo feedback.
- **Support Tickets:** Submit and track support requests.

All three portals share a consistent black-and-gold interface, desktop sidebar navigation and a collapsible hamburger menu for smaller screens.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React, Vite, JavaScript (ES6+), JSX, CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Security | Helmet, CORS, express-rate-limit, input validation, role-based and ownership checks |
| File uploads | Multer |
| Configuration | dotenv |
| Email notifications | Configured email delivery service and reminder scheduler |
| Development and testing | VS Code, Thunder Client, Nodemon, npm, Oxlint |
| Database administration | mongosh, MongoDB Compass, MongoDB Database Tools |

## System Architecture

The system follows a three-tier architecture with a component-based React frontend, an Express REST API and a shared MongoDB database.

```mermaid
flowchart TD
    A[Admin Portal] --> API[Node.js / Express REST API]
    E[Exhibitor Portal] --> API
    T[Attendee Portal] --> API
    API --> SEC[Authentication, Authorization and Validation]
    SEC --> C[Controllers and Business Logic]
    C --> M[Mongoose Models]
    M --> DB[(MongoDB Replica Set)]
    C --> MAIL[Email Service]
    S[Reminder Scheduler] --> M
    S --> MAIL
```

### Core workflows

- **Exhibitor participation:** Submit an application → Admin review → Approval → Eligible booth reservation.
- **Attendee participation:** Browse published expos → Register for an expo or eligible session → View schedules, bookmarks and reminders.
- **Administration:** Manage events, schedules, exhibitors, bookings, registrations, feedback and support from one portal.

## Project Structure

The following is a simplified structure of the application.

```text
EventSphere-Management/
├── client/
│   ├── src/
│   │   ├── AdminApp.jsx
│   │   ├── ExhibitorPortal.jsx
│   │   ├── AttendeeSchedule.jsx
│   │   ├── PortalTheme.css
│   │   ├── ResetPassword.jsx
│   │   ├── services/
│   │   └── ...
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/
│   ├── package.json
│   └── server.js
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm compatible with the project's package files. Node.js 24 was used during local development.
- MongoDB with a working replica set (the verified local replica set is named `rs0`).
- MongoDB Shell (`mongosh`); MongoDB Compass and Database Tools are optional for database inspection and backups.
- A configured email service for password recovery and reminder notifications.
- The complete project source, including both `client` and `server` directories.

### 1. Obtain the source code

Clone this repository using its actual GitHub URL, or select **Code → Download ZIP** on GitHub and extract the source. Open the project root in VS Code or a terminal.

### 2. Prepare MongoDB

Start MongoDB and ensure the replica set is initialized and healthy. In `mongosh`, check:

```javascript
rs.status()
```

The local application uses the `eventsphere` database. Multi-document transactions require a compatible MongoDB deployment; use the configured replica set rather than a standalone server.

For a new database, use the team's approved admin initialization or provisioning process. Do not restore a private database dump or publish demo credentials. Never reinitialize or delete an existing working database simply to run the application.

### 3. Configure the backend

Create a private `server/.env` file in the local project. The following are example settings, not production credentials.

```dotenv
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/eventsphere?replicaSet=rs0
CLIENT_URL=http://localhost:5173
JWT_SECRET=REPLACE_WITH_A_UNIQUE_RANDOM_SECRET
```

Generate a new secret locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Replace the placeholder with the generated secret. The server requires a JWT secret of at least 32 UTF-8 bytes. Keep it private and consistent across restarts when preserving valid sessions.

Configure the additional mail and administrative initialization variables according to the actual `server/config/email.js` and existing provisioning code. Use your own authorized email-service credentials. The required mail and seed variable names depend on the source configuration and are not guessed here.

For a non-default frontend origin or backend base URL, check the client API configuration and update the backend's `CLIENT_URL` to match the frontend origin.

### 4. Start the backend

Open a terminal in the project root:

```bash
cd server
npm ci
npm run dev
```

Use `npm install` instead of `npm ci` if the corresponding lockfile is unavailable. Keep the server terminal running.

Visit [http://localhost:5000/](http://localhost:5000/) to confirm the API is running. Startup logs should report a successful MongoDB connection, replica-set compatibility, token revocation storage initialization and reminder scheduler startup.

### 5. Start the frontend

Open a second terminal in the project root:

```bash
cd client
npm ci
npm run dev
```

Use `npm install` if the corresponding lockfile is unavailable. Keep this terminal running as well.

### 6. Open the portals

| Portal | Local URL |
| --- | --- |
| Admin | [http://localhost:5173/](http://localhost:5173/) |
| Exhibitor | [http://localhost:5173/exhibitor](http://localhost:5173/exhibitor) |
| Attendee | [http://localhost:5173/attendee](http://localhost:5173/attendee) |

Use an authorized account for each role. Attendee and exhibitor registration is available through the relevant portal. Administrator access requires an account provisioned through the approved administrative setup, which should not be exposed through public credentials.

## REST API

**Local API base URL:** `http://localhost:5000/api`

The following are the main API route groups. Exact HTTP methods, subpaths, request fields and permissions are defined in the backend route and controller files.

| Route group | Purpose |
| --- | --- |
| `/api/auth` | Authentication, registration, logout and password recovery |
| `/api/users` | Users and profiles |
| `/api/admin` | Administrative dashboard and statistics |
| `/api/expos` | Expo management |
| `/api/booths` | Booth management and floor plans |
| `/api/exhibitors` | Exhibitor profiles and directory |
| `/api/applications` | Participation applications and supporting documents |
| `/api/exhibitor-booths` | Exhibitor booth reservations |
| `/api/products` | Products and services |
| `/api/staff` | Company staff management |
| `/api/registrations` | Expo registrations |
| `/api/sessions` | Sessions and workshops |
| `/api/session-registrations` | Session registrations |
| `/api/speakers` | Speaker management |
| `/api/schedules` | Event schedules |
| `/api/locations` | Venue locations |
| `/api/bookmarks` | Expo and session bookmarks |
| `/api/reminders` | Expo and session reminders |
| `/api/feedback` | Attendee feedback |
| `/api/support` | Support tickets |

Protected requests require a valid token in the authorization header.

```http
Authorization: Bearer <your_access_token>
```

Access is further restricted by role, ownership and relevant business rules.

## Database Design

The verified local database contains the following 20 collections:

```text
users
expos
booths
exhibitorprofiles
exhibitorapplications
products
staffs
exporegistrations
sessions
sessionregistrations
speakers
schedules
locations
bookmarks
sessionbookmarks
reminders
sessionreminders
feedbacks
supporttickets
revokedtokens
```

MongoDB indexes enforce important uniqueness constraints such as user emails, expo-specific booth numbers, booth floor positions and active exhibitor booth assignments. Transactions help maintain consistency between session registrations and participant counts. A TTL index removes expired token revocation records.

## Authentication and Security

- Password hashing with bcryptjs.
- Signed JWT authentication with role-based authorization.
- Protected resource ownership checks.
- Server-side token revocation on logout, with persistent MongoDB storage.
- Token-version validation to support session invalidation after password changes.
- Hashed password reset tokens with expiration.
- Restricted CORS, Helmet security headers and API rate limiting.
- Request size limits, input validation and centralized error handling.
- Database uniqueness constraints and transaction-based consistency checks.

These measures were tested in the local development environment. They do not replace a production security assessment. Production hosting requires HTTPS, secure configuration, an appropriate token-storage strategy, monitoring and deployment-specific security controls.

## Testing and Build

### Frontend verification

From the client directory:

```bash
npm run lint
npm run build
```

The production frontend build is generated in `client/dist/`.

Dependency audits can be run separately from the client and server directories:

```bash
npm audit
```

### Reported final local verification

| Test category | Result |
| --- | --- |
| Portal functionality | All 33 modules tested successfully |
| Responsive desktop, tablet and mobile UI | Passed for all three portals |
| Cross-portal integration | 7 tests passed |
| Database reference integrity | 29/29 checks passed |
| API access control | 15 tests passed |
| Resource ownership protection | 16 tests passed |
| Input validation and injection protection | 12 tests passed |
| Rate limiting | 7 tests passed |
| Logout and independent sessions | Passed |
| Revocation persistence after server restart | Passed |
| Frontend lint | 0 errors, 0 warnings |
| Production frontend build | Passed |
| Dependency audits | 0 known vulnerabilities reported at the time of testing |
| Source code and database backup verification | Passed |

A database verification snapshot reported 20 collections, 71 documents and 75 indexes. These counts may change as the application is used and expired records are cleaned up.

Results reflect the project team's local testing, not a continuous-integration pipeline, an independent penetration test or a production deployment certification.

## Troubleshooting

| Issue | Suggested check |
| --- | --- |
| Connection refused | Verify MongoDB and the backend are running; confirm port 5000 and the API base URL. |
| CORS error | Confirm the frontend origin matches `CLIENT_URL`. |
| Transaction error | Check MongoDB connectivity and replica-set status. |
| 401 Unauthorized | Sign in again; the token may be missing, expired or revoked. |
| 403 Forbidden | Confirm the account role and ownership permissions. |
| Email not received | Check private mail configuration, provider availability and server logs. |
| Port already in use | Stop the conflicting process or configure a different port and matching URLs. |

## Repository Safety

Keep actual environment files, secrets, dependency directories, generated builds, database dumps and private documents outside the public repository. The following are suggested entries for a root `.gitignore` file:

```gitignore
node_modules/
.env
.env.*
!.env.example
dist/
coverage/
*.log
dump/
backups/
uploads/
*.bson
```

Retain `package.json` and `package-lock.json` files. A sanitized `.env.example` may be committed, but it must not contain real secrets or account credentials. If upload storage contains required non-private source assets, review those separately rather than ignoring or publishing them indiscriminately.

Never publish existing user records, password hashes, JWT secrets, email credentials, MongoDB backups, private application documents or unredacted API testing exports.

## Documentation

The academic project documentation covers:

- Project introduction and objectives.
- Software Requirements Specification (SRS).
- System Design Document (SDD) and system diagrams.
- Database design and data dictionary.
- GUI and interface standards.
- Software testing and test cases.
- Installation and configuration guide.
- User manual.
- Conclusion, limitations and future enhancements.

Documentation and screenshots may be added to the repository after reviewing them for student IDs, personal information, credentials and sensitive database records.

## Future Enhancements

- Production deployment with HTTPS and monitoring.
- Automated regression and load testing.
- Verified backup restoration drills.
- Online payment integration.
- QR-code event check-in.
- Real-time notifications and enhanced analytics.

## Project Credits

**Project:** EventSphere Management  
**Developer:** Muhammad Irtiza and the EventSphere project team  
**Program:** ADSE — Group eProject  
**Institute:** Aptech Star Gate

This project was developed for academic purposes. No open-source license is specified here; contact the project team before redistributing or reusing the code.
