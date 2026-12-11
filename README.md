# Internship Board: Secure Application Integration

# Production-Ready Capstone

This project demonstrates the complete internship-board user journey across desktop
and mobile, from filtering roles through submitting an application.

## Submission checklist

- [x] Responsive internship listing and application form
- [x] API-backed filtering and validated application submission
- [x] SQLite persistence and transactional opening reservation
- [x] Security headers, JSON limits, and rate limiting
- [x] Automated API integration tests
- [x] Health and readiness endpoints
- [x] Privacy-safe structured operational logging
- [x] Public deployment: https://production-ready-capstone.onrender.com
- [x] Walkthrough video: [walkthrough.mp4](./walkthrough.mp4)

This project contains a responsive internship board, an Express/SQLite API, and an application form.

## Run locally

```powershell
npm install
npm start
```

Open <http://localhost:3000>. Internship data is loaded from the API at <http://localhost:3000/api/internships>.

Run the API integration tests with:

```powershell
npm test
```

## API model

```json
{
  "id": "INT-106",
  "title": "Backend Intern",
  "domain": "Full Stack Development",
  "mode": "Remote",
  "location": "India",
  "skills": ["Node.js", "SQL"],
  "openings": 2
}
```

SQLite persists records in `internships.db`.

## Endpoints

- `GET /api/internships?page=1&limit=10` — paginated list
- `GET /api/internships/:id` — internship detail
- `POST /api/applications` — submit an application
- `POST /api/internships` — create
- `PUT /api/internships/:id` — replace
- `PATCH /api/internships/:id` — partially update
- `DELETE /api/internships/:id` — delete

Applications require an internship ID, a name, a valid email address, and a 20–2000 character cover letter. The server validates every field and checks that the internship exists and still has openings.

Example:

```powershell
curl http://localhost:3000/api/internships
curl -Method Post http://localhost:3000/api/applications `
  -ContentType "application/json" `
  -Body '{"internshipId":"INT-101","name":"Alex Applicant","email":"alex@example.com","coverLetter":"I would love to contribute my frontend skills to your team."}'
curl -Method Post http://localhost:3000/api/internships `
  -ContentType "application/json" `
  -Body '{"title":"Backend Intern","domain":"Full Stack Development","mode":"Remote","location":"India","skills":["Node.js","SQL"],"openings":2}'
```

## Security notes

- Helmet sets security response headers.
- API requests are limited to 100 per 15 minutes; application submissions are limited to 5 per 15 minutes per client. The limiter uses in-memory storage, suitable for this single-process demo but not a multi-instance deployment.
- JSON request bodies are limited to 10 KB. Database statements use parameterized queries.
- Application submission and opening reservation use one SQLite transaction.
- Internship create/update/delete endpoints do not yet have admin authentication; do not expose them as publicly writable in production.
- Application records contain personal information and are stored locally in SQLite. Do not expose this demo database publicly without adding appropriate access controls, retention rules, and production-grade data protection.

## Operations

- `GET /api/health` — basic process liveness
- `GET /api/ready` — database readiness check

For deployment, set `PORT` to the hosting platform's port and `DATABASE_PATH` to a persistent writable SQLite file. Run `npm test` before release and retain the generated application database in persistent storage.

Errors use:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid internship data",
    "details": {
      "title": "Must be a non-empty string"
    }
  }
}
```
