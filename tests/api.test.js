const assert = require("node:assert/strict");
const { mkdtempSync, rmSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");

const testDirectory = mkdtempSync(path.join(os.tmpdir(), "internship-board-test-"));
process.env.DATABASE_PATH = path.join(testDirectory, "test.db");

const { app, db } = require("../server");
let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = "http://127.0.0.1:" + server.address().port;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  db.close();
  rmSync(testDirectory, { recursive: true, force: true });
  delete process.env.DATABASE_PATH;
});

test("lists internships with secure headers", async () => {
  const response = await fetch(baseUrl + "/api/internships?limit=100");
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.data.length, 5);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.ok(response.headers.get("content-security-policy"));
  assert.ok(response.headers.get("ratelimit-policy"));
});

test("reports health and database readiness", async () => {
  const healthResponse = await fetch(baseUrl + "/api/health");
  const readyResponse = await fetch(baseUrl + "/api/ready");

  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), {
    status: "ok",
    service: "responsive-internship-board"
  });
  assert.equal(readyResponse.status, 200);
  assert.equal((await readyResponse.json()).database, "ok");
});

test("serves the board and application form", async () => {
  const response = await fetch(baseUrl + "/");
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /id="application-form"/);
  assert.match(html, /script\.js/);

  const scriptResponse = await fetch(baseUrl + "/script.js");
  assert.equal(scriptResponse.status, 200);
});

test("does not expose project files through static serving", async () => {
  const response = await fetch(baseUrl + "/internships.db");
  const result = await response.json();

  assert.equal(response.status, 404);
  assert.equal(result.error.code, "NOT_FOUND");
});

test("rejects invalid application data with field details", async () => {
  const response = await fetch(baseUrl + "/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ internshipId: "INT-101", name: "A", email: "not-an-email" })
  });
  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(result.error.code, "VALIDATION_ERROR");
  assert.ok(result.error.details.name);
  assert.ok(result.error.details.email);
  assert.ok(result.error.details.coverLetter);
});

test("stores valid applications without returning personal data", async () => {
  const application = {
    internshipId: "INT-101",
    name: "Alex Applicant",
    email: "alex@example.com",
    coverLetter: "I would love to contribute my frontend skills to your team."
  };
  const openingCountBefore = db.prepare(
    "SELECT openings FROM internships WHERE id = ?"
  ).get(application.internshipId).openings;
  const response = await fetch(baseUrl + "/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(application)
  });
  const result = await response.json();
  const stored = db.prepare(
    "SELECT internship_id, applicant_name, email, cover_letter FROM applications WHERE id = ?"
  ).get(result.data.id);

  assert.equal(response.status, 201);
  assert.deepEqual(Object.keys(result.data), ["id"]);
  assert.equal(stored.internship_id, application.internshipId);
  assert.equal(stored.applicant_name, application.name);
  assert.equal(stored.email, application.email);
  assert.equal(stored.cover_letter, application.coverLetter);
  assert.equal(
    db.prepare("SELECT openings FROM internships WHERE id = ?").get(application.internshipId).openings,
    openingCountBefore - 1
  );
});

test("rejects applications for unknown internships", async () => {
  const response = await fetch(baseUrl + "/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      internshipId: "missing",
      name: "Alex Applicant",
      email: "alex@example.com",
      coverLetter: "I would love to contribute my frontend skills to your team."
    })
  });
  const result = await response.json();

  assert.equal(response.status, 404);
  assert.equal(result.error.code, "NOT_FOUND");
});

test("returns JSON errors for malformed request bodies", async () => {
  const response = await fetch(baseUrl + "/api/applications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{"
  });
  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(result.error.code, "INVALID_JSON");
});

test("validates null JSON bodies instead of failing", async () => {
  const response = await fetch(baseUrl + "/api/internships", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "null"
  });
  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(result.error.code, "VALIDATION_ERROR");
});

test("rate limits application submissions", async () => {
  const application = {
    internshipId: "INT-101",
    name: "Alex Applicant",
    email: "alex@example.com",
    coverLetter: "I would love to contribute my frontend skills to your team."
  };

  const responses = [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    responses.push(await fetch(baseUrl + "/api/applications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(application)
    }));
  }

  assert.equal(responses[0].status, 201);
  assert.equal(responses[1].status, 201);
  assert.equal(responses[2].status, 429);
  assert.equal((await responses[2].json()).error.code, "RATE_LIMITED");
});
