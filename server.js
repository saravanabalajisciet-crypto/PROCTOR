const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static("public"));

const db = new sqlite3.Database("database.db");

// ===== DB INIT =====
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS exams (
    id TEXT PRIMARY KEY,
    title TEXT,
    duration INTEGER,
    formLink TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sessions (
    sessionId TEXT PRIMARY KEY,
    examId TEXT,
    status TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS requests (
    sessionId TEXT
  )`);
});

// ===== TEACHER =====
app.post("/createExam", (req, res) => {
  const { title, duration, formLink } = req.body;
  const id = uuidv4();

  db.run(
    "INSERT INTO exams VALUES (?,?,?,?)",
    [id, title, duration, formLink],
    () => res.json({ link: `http://localhost:5000/student.html?exam=${id}` })
  );
});

app.get("/requests", (req, res) => {
  db.all("SELECT * FROM requests", [], (err, rows) => {
    res.json(rows || []);
  });
});

app.post("/decision", (req, res) => {
  const { sessionId, action } = req.body;

  if (action === "approve") {
    db.run("UPDATE sessions SET status='active' WHERE sessionId=?", [sessionId]);
  } else {
    db.run("UPDATE sessions SET status='terminated' WHERE sessionId=?", [sessionId]);
  }

  db.run("DELETE FROM requests WHERE sessionId=?", [sessionId]);
  res.sendStatus(200);
});

// ===== STUDENT =====
app.get("/exam/:id", (req, res) => {
  db.get("SELECT * FROM exams WHERE id=?", [req.params.id], (err, row) => {
    res.json(row);
  });
});

app.post("/startExam", (req, res) => {
  const { examId } = req.body;
  const sessionId = uuidv4();

  db.run(
    "INSERT INTO sessions VALUES (?,?,?)",
    [sessionId, examId, "active"],
    () => res.json({ sessionId })
  );
});

app.post("/pause", (req, res) => {
  const { sessionId } = req.body;

  db.run("UPDATE sessions SET status='paused' WHERE sessionId=?", [sessionId]);
  db.run("INSERT INTO requests VALUES (?)", [sessionId]);

  res.sendStatus(200);
});

app.get("/status/:id", (req, res) => {
  db.get(
    "SELECT status FROM sessions WHERE sessionId=?",
    [req.params.id],
    (err, row) => res.json(row || {})
  );
});

// ===== START =====
app.listen(5000, () => {
  console.log("🔥 PRACTOR running on http://localhost:5000");
});
