# Internship Board: Frontend and REST API

This project contains the Task 2 responsive internship board and Task 3 REST API.

## Run locally

```powershell
npm install
npm start
```

Open <http://localhost:3000>. The API is available at <http://localhost:3000/api/internships>.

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
- `POST /api/internships` — create
- `PUT /api/internships/:id` — replace
- `PATCH /api/internships/:id` — partially update
- `DELETE /api/internships/:id` — delete

Example:

```powershell
curl http://localhost:3000/api/internships
curl -Method Post http://localhost:3000/api/internships `
  -ContentType "application/json" `
  -Body '{"title":"Backend Intern","domain":"Full Stack Development","mode":"Remote","location":"India","skills":["Node.js","SQL"],"openings":2}'
```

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
