const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");
const path = require("path");

const app = express();

/* =======================
   MIDDLEWARE
======================= */
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(express.static("public"));

/* =======================
   DATABASE
======================= */
const dbPath = path.join(__dirname, "database.db");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error("❌ Failed to connect DB", err);
    process.exit(1);
  }
  console.log("✅ SQLite connected");
});

/* =======================
   DB INIT
======================= */
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS exams (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      duration INTEGER NOT NULL,
      formLink TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS sessions (
      sessionId TEXT PRIMARY KEY,
      examId TEXT NOT NULL,
      status TEXT NOT NULL
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS requests (
      sessionId TEXT PRIMARY KEY
    )
  `);
});

/* =======================
   TEACHER ROUTES
======================= */

// Create Exam
app.post("/createExam", (req, res) => {
  const { title, duration, formLink } = req.body;

  if (!title || !duration || !formLink) {
    return res.status(400).json({ error: "Missing required fields" });
  }

  const id = uuidv4();

  db.run(
    "INSERT INTO exams (id, title, duration, formLink) VALUES (?,?,?,?)",
    [id, title, duration, formLink],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to create exam" });
      }

      const baseUrl = `${req.protocol}://${req.get("host")}`;
      res.json({
        examId: id,
        studentLink: `${baseUrl}/student.html?exam=${id}`,
      });
    }
  );
});

// View pause requests
app.get("/requests", (req, res) => {
  db.all("SELECT * FROM requests", [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: "Failed to fetch requests" });
    }
    res.json(rows);
  });
});

// Approve / Terminate
app.post("/decision", (req, res) => {
  const { sessionId, action } = req.body;

  if (!sessionId || !["approve", "terminate"].includes(action)) {
    return res.status(400).json({ error: "Invalid request" });
  }

  const newStatus = action === "approve" ? "active" : "terminated";

  db.run(
    "UPDATE sessions SET status=? WHERE sessionId=?",
    [newStatus, sessionId],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to update session" });
      }

      db.run("DELETE FROM requests WHERE sessionId=?", [sessionId]);
      res.sendStatus(200);
    }
  );
});

/* =======================
   STUDENT ROUTES
======================= */

// Get exam details
app.get("/exam/:id", (req, res) => {
  db.get(
    "SELECT * FROM exams WHERE id=?",
    [req.params.id],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: "DB error" });
      }
      if (!row) {
        return res.status(404).json({ error: "Exam not found" });
      }
      res.json(row);
    }
  );
});

// Start exam session
app.post("/startExam", (req, res) => {
  const { examId } = req.body;
  if (!examId) {
    return res.status(400).json({ error: "examId required" });
  }

  const sessionId = uuidv4();

  db.run(
    "INSERT INTO sessions (sessionId, examId, status) VALUES (?,?,?)",
    [sessionId, examId, "active"],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to start session" });
      }
      res.json({ sessionId });
    }
  );
});

// Pause request
app.post("/pause", (req, res) => {
  const { sessionId } = req.body;
  if (!sessionId) {
    return res.status(400).json({ error: "sessionId required" });
  }

  db.run(
    "UPDATE sessions SET status='paused' WHERE sessionId=?",
    [sessionId],
    (err) => {
      if (err) {
        return res.status(500).json({ error: "Failed to pause session" });
      }

      db.run(
        "INSERT OR IGNORE INTO requests (sessionId) VALUES (?)",
        [sessionId]
      );

      res.sendStatus(200);
    }
  );
});

// Check session status
app.get("/status/:id", (req, res) => {
  db.get(
    "SELECT status FROM sessions WHERE sessionId=?",
    [req.params.id],
    (err, row) => {
      if (err) {
        return res.status(500).json({ error: "DB error" });
      }
      res.json(row || {});
    }
  );
});

/* =======================
   SERVER START
======================= */
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🔥 PRACTOR running on port ${PORT}`);
});
