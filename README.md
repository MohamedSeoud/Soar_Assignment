# School Management System API

A RESTful API built on the [Axion](https://github.com/qantra-io/axion) template for managing schools, classrooms, and students with role-based access control.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [Authentication Flow](#authentication-flow)
- [RBAC — Roles & Permissions](#rbac--roles--permissions)
- [API Reference](#api-reference)
- [Error Codes](#error-codes)
- [Setup & Installation](#setup--installation)
- [Docker Deployment](#docker-deployment)
- [Environment Variables](#environment-variables)

---

## Architecture Overview

The project follows the Axion template's **manager-based architecture**:

```text
app.js                  → Entry point; wires MongoDB, Redis (Cortex/Cache), and managers
loaders/
  ManagersLoader.js     → Dependency-injection wiring for all managers
  MiddlewaresLoader.js  → Auto-loads all middleware from mws/
  ValidatorsLoader.js   → Auto-loads schema validators
managers/
  token/                → JWT generation & verification
  user/                 → Authentication & admin creation
  school/               → School CRUD (superadmin)
  classroom/            → Classroom CRUD (school admin)
  student/              → Student CRUD & transfer (school admin / superadmin)
  api/                  → HTTP routing via httpExposed pattern
  http/                 → Express server with rate limiting & security
models/
  User.model.js         → Mongoose schema for users
  School.model.js       → Mongoose schema for schools
  Classroom.model.js    → Mongoose schema for classrooms
  Student.model.js      → Mongoose schema for students
mws/
  __longToken.mw.js     → JWT validation middleware (auto-injected)
  __device.mw.js        → IP & user-agent detection
  __query.mw.js         → Query string injection
connect/mongo/          → MongoDB connection
scripts/seed.js         → Creates the initial superadmin
```

**Request lifecycle:**

```text
HTTP Request
  → Express (UserServer)
  → ApiHandler.mw (resolves module + function)
  → VirtualStack (builds middleware chain from function parameters)
  → Bolt (executes middlewares sequentially)
  → Manager handler (receives body + middleware results)
  → ResponseDispatcher (formats JSON response)
```

Handlers declare their middleware dependencies as function parameters prefixed with `__`. The framework auto-injects them:

```javascript
async v1_createSchool({ __longToken, name, address, res }) { ... }
//                        ^^^^^^^^^^^^ auto-injected from __longToken.mw.js
```

---

## Tech Stack

| Layer       | Technology                          |
|-------------|-------------------------------------|
| Runtime     | Node.js 20                          |
| Framework   | Express.js                          |
| Database    | MongoDB 7 (Mongoose ODM)            |
| Cache / Bus | Redis 7 (ion-cortex, cache layer)   |
| Auth        | JWT (jsonwebtoken)                  |
| Security    | helmet, express-rate-limit, bcrypt  |
| Template    | Axion (qantra-io/axion)             |

---

## Database Schema

### User

| Field    | Type     | Notes                             |
|----------|----------|-----------------------------------|
| username | String   | Unique, lowercase                 |
| email    | String   | Unique, lowercase                 |
| password | String   | bcrypt hashed (cost 12)           |
| role     | String   | `superadmin` \| `school_admin`    |
| schoolId | ObjectId | Ref: School (null for superadmin) |

### School

| Field    | Type     | Notes                         |
|----------|----------|-------------------------------|
| name     | String   | Required                      |
| address  | String   | Required                      |
| phone    | String   | Optional                      |
| email    | String   | Optional                      |
| adminId  | ObjectId | Ref: User (assigned admin)    |
| isActive | Boolean  | Default: true                 |

### Classroom

| Field     | Type     | Notes                      |
|-----------|----------|----------------------------|
| name      | String   | Required                   |
| capacity  | Number   | Required, min: 1           |
| resources | [String] | e.g. ["projector", "AC"]   |
| schoolId  | ObjectId | Ref: School, required      |

### Student

| Field       | Type     | Notes                        |
|-------------|----------|------------------------------|
| firstName   | String   | Required                     |
| lastName    | String   | Required                     |
| email       | String   | Optional                     |
| age         | Number   | Optional, 1–100              |
| grade       | String   | Optional                     |
| schoolId    | ObjectId | Ref: School, required        |
| classroomId | ObjectId | Ref: Classroom, optional     |

---

## Authentication Flow

```text
1. POST /api/user/v1_login
   → { username, password }
   ← { token }          ← long-lived JWT (3 years)

2. Use token in all protected requests:
   Header: token: <JWT>

3. (Optional) POST /api/token/v1_createShortToken
   Header: token: <long-JWT>
   ← { shortToken }     ← short-lived JWT (1 year, device-bound)
```

The JWT payload contains:

```json
{
  "userId":   "64abc...",
  "userKey":  "superadmin",
  "role":     "superadmin | school_admin",
  "schoolId": "64def... | null"
}
```

---

## RBAC — Roles & Permissions

| Resource            | superadmin | school_admin          |
|---------------------|------------|-----------------------|
| Create school       | ✅         | ❌                    |
| Read schools        | ✅         | ❌                    |
| Update school       | ✅         | ❌                    |
| Delete school       | ✅         | ❌                    |
| Create school admin | ✅         | ❌                    |
| Create classroom    | ✅         | ✅ (own school only)  |
| Read classrooms     | ✅ (all)   | ✅ (own school only)  |
| Update classroom    | ✅         | ✅ (own school only)  |
| Delete classroom    | ✅         | ✅ (own school only)  |
| Create student      | ✅         | ✅ (own school only)  |
| Read students       | ✅ (all)   | ✅ (own school only)  |
| Update student      | ✅         | ✅ (own school only)  |
| Delete student      | ✅         | ✅ (own school only)  |
| Transfer student    | ✅         | ❌                    |

---

## API Reference

All routes follow the pattern: `{METHOD} /api/{module}/{function}`

### Authentication

#### Login

```http
POST /api/user/v1_login
Content-Type: application/json

{
  "username": "superadmin",
  "password": "Admin@1234"
}
```

Response `200`:

```json
{
  "ok": true,
  "data": {
    "token": "<JWT>",
    "user": { "id": "...", "username": "superadmin", "role": "superadmin" }
  }
}
```

#### Create School Admin

```http
POST /api/user/v1_createAdmin
token: <superadmin-JWT>
Content-Type: application/json

{
  "username": "admin_westside",
  "email": "admin@westside.edu",
  "password": "Secure@2024",
  "schoolId": "64abc123..."
}
```

---

### Schools

#### Create School

```http
POST /api/school/v1_createSchool
token: <superadmin-JWT>

{ "name": "Westside High", "address": "123 Main St", "phone": "+1234567890", "email": "info@westside.edu" }
```

#### Get School

```http
GET /api/school/v1_getSchool?id=64abc123
token: <superadmin-JWT>
```

#### List Schools

```http
GET /api/school/v1_getSchools?page=1&limit=20
token: <superadmin-JWT>
```

#### Update School

```http
PUT /api/school/v1_updateSchool
token: <superadmin-JWT>

{ "id": "64abc123", "name": "Westside Academy", "isActive": true }
```

#### Delete School

```http
DELETE /api/school/v1_deleteSchool?id=64abc123
token: <superadmin-JWT>
```

---

### Classrooms

#### Create Classroom

```http
POST /api/classroom/v1_createClassroom
token: <school-admin-JWT>

{ "name": "Room 101", "capacity": 30, "resources": ["projector", "whiteboard"] }
```

> School admins: `schoolId` is taken from their JWT. Superadmin must provide `schoolId` in the body.

#### Get Classroom

```http
GET /api/classroom/v1_getClassroom?id=64def456
token: <school-admin-JWT>
```

#### List Classrooms

```http
GET /api/classroom/v1_getClassrooms?page=1&limit=20
token: <school-admin-JWT>
```

> Superadmin can filter by `?schoolId=...`

#### Update Classroom

```http
PUT /api/classroom/v1_updateClassroom
token: <school-admin-JWT>

{ "id": "64def456", "capacity": 35, "resources": ["projector", "AC"] }
```

#### Delete Classroom

```http
DELETE /api/classroom/v1_deleteClassroom?id=64def456
token: <school-admin-JWT>
```

---

### Students

#### Enroll Student

```http
POST /api/student/v1_createStudent
token: <school-admin-JWT>

{
  "firstName": "Jane",
  "lastName": "Doe",
  "email": "jane.doe@email.com",
  "age": 16,
  "grade": "10th",
  "classroomId": "64def456"
}
```

#### Get Student

```http
GET /api/student/v1_getStudent?id=64ghi789
token: <school-admin-JWT>
```

#### List Students

```http
GET /api/student/v1_getStudents?page=1&limit=20&grade=10th
token: <school-admin-JWT>
```

> Superadmin can filter by `?schoolId=...` or `?classroomId=...`

#### Update Student

```http
PUT /api/student/v1_updateStudent
token: <school-admin-JWT>

{ "id": "64ghi789", "grade": "11th", "classroomId": "64def789" }
```

#### Delete Student

```http
DELETE /api/student/v1_deleteStudent?id=64ghi789
token: <school-admin-JWT>
```

#### Transfer Student

```http
PUT /api/student/v1_transferStudent
token: <superadmin-JWT>

{
  "studentId": "64ghi789",
  "schoolId": "64newschool",
  "classroomId": "64newclassroom"
}
```

---

## Error Codes

| Code | Meaning               |
|------|-----------------------|
| 200  | Success               |
| 400  | Bad Request           |
| 401  | Unauthorized          |
| 403  | Forbidden             |
| 404  | Not Found             |
| 409  | Conflict              |
| 429  | Too Many Requests     |
| 500  | Internal Server Error |

Error response format:

```json
{
  "ok": false,
  "data": {},
  "errors": "descriptive error message",
  "message": ""
}
```

Rate limits:

- Global API: 100 requests per 15 minutes per IP
- Login endpoint: 20 requests per 15 minutes per IP

---

## Setup & Installation

### Prerequisites

- Node.js >= 18
- MongoDB >= 7
- Redis >= 7

### Local Setup

```bash
git clone <repository-url>
cd school-management-system

npm install

cp .env.example .env
# Edit .env with your secrets and connection URIs

npm run seed

npm start
```

---

## Docker Deployment

```bash
cp .env.example .env
# Set LONG_TOKEN_SECRET, SHORT_TOKEN_SECRET, NACL_SECRET

docker compose up -d

docker compose exec app node scripts/seed.js
```

The API will be available at `http://localhost:3000`.

---

## Environment Variables

| Variable           | Required | Description                         |
|--------------------|----------|-------------------------------------|
| SERVICE_NAME       | No       | Service identifier (default: axion) |
| USER_PORT          | No       | HTTP port (default: 3000)           |
| ENV                | No       | Environment (default: development)  |
| MONGO_URI          | No       | MongoDB connection string           |
| REDIS_URI          | No       | Redis URI (used as fallback)        |
| CORTEX_REDIS       | No       | Redis URI for Cortex pub/sub        |
| CORTEX_PREFIX      | No       | Cortex namespace prefix             |
| CORTEX_TYPE        | No       | Cortex service type                 |
| CACHE_REDIS        | No       | Redis URI for caching               |
| CACHE_PREFIX       | No       | Cache key prefix                    |
| LONG_TOKEN_SECRET  | **Yes**  | Secret for signing long JWT tokens  |
| SHORT_TOKEN_SECRET | **Yes**  | Secret for signing short JWT tokens |
| NACL_SECRET        | **Yes**  | Secret for encryption operations    |

---

## Assumptions

1. The system starts with a single superadmin created via the seed script. No public registration endpoint is exposed to prevent unauthorized admin creation.
2. School admins are scoped strictly to their assigned school — they cannot access or modify resources in other schools.
3. Student transfers across schools are a superadmin-only operation to maintain data integrity.
4. Pagination defaults to page 1, limit 20 for all list endpoints.
5. Soft deletion is not implemented — delete operations are permanent. Add an `isActive` flag extension if an audit trail is required.
6. The Axion template's Cortex (Redis pub/sub) is retained for future inter-service communication extensibility.
