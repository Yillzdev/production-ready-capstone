const express = require("express");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const app = express();
const port = Number(process.env.PORT) || 3000;
const databasePath = process.env.DATABASE_PATH || path.join(__dirname, "internships.db");
const db = new DatabaseSync(databasePath);

app.use(helmet());
app.use(express.json({ limit: "10kb", strict: false }));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});
app.use((req, res, next) => {
  const startedAt = process.hrtime.bigint();
  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    if (req.path.startsWith("/api/")) {
      console.log(JSON.stringify({
        event: "api_request",
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2))
      }));
    }
  });
  next();
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/style.css", (req, res) => res.sendFile(path.join(__dirname, "style.css")));
app.get("/script.js", (req, res) => res.sendFile(path.join(__dirname, "script.js")));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "responsive-internship-board" });
});

app.get("/api/ready", (req, res) => {
  try {
    db.prepare("SELECT 1").get();
    res.json({ status: "ready", database: "ok" });
  } catch (error) {
    errorResponse(res, 503, "NOT_READY", "Database is unavailable");
  }
});

db.exec("PRAGMA foreign_keys = ON");

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => errorResponse(
    res,
    429,
    "RATE_LIMITED",
    "Too many API requests. Please try again later."
  )
});

db.exec(`
  CREATE TABLE IF NOT EXISTS internships (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    domain TEXT NOT NULL,
    mode TEXT NOT NULL,
    location TEXT NOT NULL,
    skills TEXT NOT NULL,
    openings INTEGER NOT NULL
  )
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY,
    internship_id TEXT NOT NULL,
    applicant_name TEXT NOT NULL,
    email TEXT NOT NULL,
    cover_letter TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )
`);

const seedInternships = [
  ["INT-101", "Frontend Intern", "Full Stack Development", "Remote", "India", ["HTML", "CSS", "JavaScript"], 3],
  ["INT-102", "API Engineering Intern", "Full Stack Development", "Hybrid", "Pune", ["Node.js", "SQL", "Testing"], 2],
  ["INT-103", "UI/UX Intern", "UI/UX", "Remote", "India", ["Figma", "Research", "Accessibility"], 1],
  ["INT-104", "Data Analyst Intern", "Data Analytics", "On-site", "Bengaluru", ["Excel", "SQL", "Data visualisation"], 2],
  ["INT-105", "Security Operations Intern", "Cyber Security", "Remote", "India", ["Linux", "Logs", "Networking"], 1]
];

const countRows = db.prepare("SELECT COUNT(*) AS count FROM internships").get();
if (countRows.count === 0) {
  const insert = db.prepare(
    "INSERT INTO internships (id, title, domain, mode, location, skills, openings) VALUES (?, ?, ?, ?, ?, ?, ?)"
  );
  seedInternships.forEach((row) => {
    insert.run(...row.slice(0, 5), JSON.stringify(row[5]), row[6]);
  });
}

function parseRow(row) {
  return { ...row, skills: JSON.parse(row.skills) };
}

function errorResponse(res, status, code, message, details) {
  const body = { error: { code, message } };
  if (details) body.error.details = details;
  return res.status(status).json(body);
}

app.use("/api", apiLimiter);

function validateInternship(body = {}, { partial = false } = {}) {
  const fields = ["title", "domain", "mode", "location", "skills", "openings"];
  const details = {};

  if (!partial) {
    fields.forEach((field) => {
      if (!Object.prototype.hasOwnProperty.call(body, field)) {
        details[field] = "This field is required";
      }
    });
  }

  if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim())) {
    details.title = "Must be a non-empty string";
  }
  if (body.domain !== undefined && (typeof body.domain !== "string" || !body.domain.trim())) {
    details.domain = "Must be a non-empty string";
  }
  if (body.mode !== undefined && (typeof body.mode !== "string" || !body.mode.trim())) {
    details.mode = "Must be a non-empty string";
  }
  if (body.location !== undefined && (typeof body.location !== "string" || !body.location.trim())) {
    details.location = "Must be a non-empty string";
  }
  if (body.skills !== undefined &&
      (!Array.isArray(body.skills) || body.skills.length === 0 ||
       body.skills.some((skill) => typeof skill !== "string" || !skill.trim()))) {
    details.skills = "Must contain at least one non-empty string";
  }
  if (body.openings !== undefined &&
      (!Number.isInteger(body.openings) || body.openings < 0)) {
    details.openings = "Must be a non-negative integer";
  }

  return details;
}

app.get("/api/internships", (req, res) => {
  const page = Number.parseInt(req.query.page ?? "1", 10);
  const limit = Number.parseInt(req.query.limit ?? "10", 10);

  if (!Number.isInteger(page) || page < 1 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return errorResponse(
      res,
      400,
      "INVALID_PAGINATION",
      "Page and limit must be positive integers; limit cannot exceed 100"
    );
  }

  const offset = (page - 1) * limit;
  const total = db.prepare("SELECT COUNT(*) AS count FROM internships").get().count;
  const rows = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships ORDER BY id LIMIT ? OFFSET ?"
  ).all(limit, offset);

  res.json({
    data: rows.map(parseRow),
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit)
  });
});

app.post("/api/applications", rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => errorResponse(
    res,
    429,
    "RATE_LIMITED",
    "Too many applications submitted. Please try again later."
  )
}), (req, res) => {
  const body = req.body;
  const details = {};
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim() : "";
  const coverLetter = typeof body?.coverLetter === "string" ? body.coverLetter.trim() : "";
  const internshipId = typeof body?.internshipId === "string" ? body.internshipId.trim() : "";

  if (!internshipId) details.internshipId = "Choose an internship";
  if (name.length < 2 || name.length > 100) {
    details.name = "Must be between 2 and 100 characters";
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    details.email = "Enter a valid email address";
  }
  if (coverLetter.length < 20 || coverLetter.length > 2000) {
    details.coverLetter = "Must be between 20 and 2000 characters";
  }
  if (Object.keys(details).length > 0) {
    return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid application data", details);
  }

  const internship = db.prepare(
    "SELECT id, openings FROM internships WHERE id = ?"
  ).get(internshipId);
  if (!internship) {
    return errorResponse(res, 404, "NOT_FOUND", "Internship not found");
  }
  if (internship.openings === 0) {
    return errorResponse(res, 409, "NO_OPENINGS", "This internship is no longer accepting applications");
  }

  let applicationId;
  db.exec("BEGIN");
  try {
    const reservation = db.prepare(
      "UPDATE internships SET openings = openings - 1 WHERE id = ? AND openings > 0"
    ).run(internshipId);
    if (reservation.changes === 0) {
      db.exec("ROLLBACK");
      return errorResponse(res, 409, "NO_OPENINGS", "This internship is no longer accepting applications");
    }

    const result = db.prepare(
      "INSERT INTO applications (internship_id, applicant_name, email, cover_letter) VALUES (?, ?, ?, ?)"
    ).run(internshipId, name, email, coverLetter);
    applicationId = Number(result.lastInsertRowid);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  console.log(JSON.stringify({
    event: "application_submitted",
    applicationId,
    internshipId
  }));
  res.status(201).json({ data: { id: applicationId } });
});

app.get("/api/internships/:id", (req, res) => {
  const row = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships WHERE id = ?"
  ).get(req.params.id);

  if (!row) {
    return errorResponse(res, 404, "NOT_FOUND", "Internship not found");
  }
  res.json({ data: parseRow(row) });
});

app.post("/api/internships", (req, res) => {
  const details = validateInternship(req.body);
  if (Object.keys(details).length > 0) {
    return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid internship data", details);
  }

  const id = req.body.id;
  if (id !== undefined && (typeof id !== "string" || !id.trim())) {
    return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid internship data", {
      id: "Must be a non-empty string"
    });
  }

  const newId = id?.trim() || `INT-${Date.now()}`;
  const existing = db.prepare("SELECT id FROM internships WHERE id = ?").get(newId);
  if (existing) {
    return errorResponse(res, 409, "CONFLICT", "An internship with this ID already exists");
  }

  db.prepare(
    "INSERT INTO internships (id, title, domain, mode, location, skills, openings) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(
    newId,
    req.body.title.trim(),
    req.body.domain.trim(),
    req.body.mode.trim(),
    req.body.location.trim(),
    JSON.stringify(req.body.skills.map((skill) => skill.trim())),
    req.body.openings
  );

  const row = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships WHERE id = ?"
  ).get(newId);
  res.status(201).json({ data: parseRow(row) });
});

app.put("/api/internships/:id", (req, res) => {
  const details = validateInternship(req.body);
  if (Object.keys(details).length > 0) {
    return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid internship data", details);
  }

  const result = db.prepare(
    "UPDATE internships SET title = ?, domain = ?, mode = ?, location = ?, skills = ?, openings = ? WHERE id = ?"
  ).run(
    req.body.title.trim(),
    req.body.domain.trim(),
    req.body.mode.trim(),
    req.body.location.trim(),
    JSON.stringify(req.body.skills.map((skill) => skill.trim())),
    req.body.openings,
    req.params.id
  );

  if (result.changes === 0) {
    return errorResponse(res, 404, "NOT_FOUND", "Internship not found");
  }

  const row = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships WHERE id = ?"
  ).get(req.params.id);
  res.json({ data: parseRow(row) });
});

app.patch("/api/internships/:id", (req, res) => {
  const details = validateInternship(req.body, { partial: true });
  if (Object.keys(details).length > 0) {
    return errorResponse(res, 400, "VALIDATION_ERROR", "Invalid internship data", details);
  }

  const existing = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships WHERE id = ?"
  ).get(req.params.id);
  if (!existing) {
    return errorResponse(res, 404, "NOT_FOUND", "Internship not found");
  }

  const current = parseRow(existing);
  const update = {
    title: req.body.title?.trim() ?? current.title,
    domain: req.body.domain?.trim() ?? current.domain,
    mode: req.body.mode?.trim() ?? current.mode,
    location: req.body.location?.trim() ?? current.location,
    skills: req.body.skills ? req.body.skills.map((skill) => skill.trim()) : current.skills,
    openings: req.body.openings ?? current.openings
  };

  db.prepare(
    "UPDATE internships SET title = ?, domain = ?, mode = ?, location = ?, skills = ?, openings = ? WHERE id = ?"
  ).run(
    update.title,
    update.domain,
    update.mode,
    update.location,
    JSON.stringify(update.skills),
    update.openings,
    req.params.id
  );

  const row = db.prepare(
    "SELECT id, title, domain, mode, location, skills, openings FROM internships WHERE id = ?"
  ).get(req.params.id);
  res.json({ data: parseRow(row) });
});

app.delete("/api/internships/:id", (req, res) => {
  const result = db.prepare("DELETE FROM internships WHERE id = ?").run(req.params.id);
  if (result.changes === 0) {
    return errorResponse(res, 404, "NOT_FOUND", "Internship not found");
  }
  res.status(204).send();
});

app.use((req, res) => {
  errorResponse(res, 404, "NOT_FOUND", "Route not found");
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return errorResponse(res, 400, "INVALID_JSON", "Request body must be valid JSON");
  }
  if (error.type === "entity.too.large") {
    return errorResponse(res, 413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  }
  console.error("Request failed:", error);
  return errorResponse(res, 500, "INTERNAL_ERROR", "An unexpected server error occurred");
});

if (require.main === module) {
  app.listen(port, () => {
    console.log(`Internship API running at http://localhost:${port}`);
  });
}

module.exports = { app, db };
