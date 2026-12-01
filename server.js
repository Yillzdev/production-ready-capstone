const express = require("express");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const app = express();
const port = Number(process.env.PORT) || 3000;
const databasePath = path.join(__dirname, "internships.db");
const db = new DatabaseSync(databasePath);

app.use(express.json());
app.use(express.static(__dirname));
app.use((req, res, next) => {
  req.body ??= {};
  next();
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

app.listen(port, () => {
  console.log(`Internship API running at http://localhost:${port}`);
});
