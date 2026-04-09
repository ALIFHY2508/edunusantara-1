require("dotenv").config();
const path = require("path");

const http = require("http");
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

const { getDb, runMigrations } = require("./db");


const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
  },
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "edunusantara-lms/edunusantara-lms")));


function createToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      display_name: user.displayName || user.display_name,
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const token = authHeader.slice("Bearer ".length);
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }
}

function broadcastLeaderboardUpdate() {
  const db = getDb();
  db.all(
    `
    SELECT
      id,
      username,
      display_name,
      total_score,
      profile_data
    FROM users
    ORDER BY total_score DESC, id ASC
    LIMIT 50;
  `,
    (err, rows) => {
      if (!err) {
        const formatted = rows.map((row) => ({
          id: row.id,
          username: row.username,
          displayName: row.display_name,
          totalScore: row.total_score,
          profile: row.profile_data ? JSON.parse(row.profile_data) : null,
        }));
        io.emit("leaderboard:update", formatted);
      }
      db.close();
    }
  );
}

app.post("/api/register", (req, res) => {
  const { username, password, displayName, profile } = req.body || {};

  if (!username || !password || !displayName) {
    return res.status(400).json({ message: "username, password, dan displayName wajib diisi" });
  }

  const db = getDb();
  const passwordHash = bcrypt.hashSync(password, 10);
  const profileJson = profile ? JSON.stringify(profile) : null;

  db.run(
    `
    INSERT INTO users (username, password_hash, display_name, profile_data)
    VALUES (?, ?, ?, ?);
  `,
    [username, passwordHash, displayName, profileJson],
    function (err) {
      if (err) {
        if (err.message && err.message.includes("UNIQUE constraint failed")) {
          res.status(409).json({ message: "Username sudah digunakan" });
        } else {
          res.status(500).json({ message: "Gagal membuat user" });
        }
      } else {
        const user = {
          id: this.lastID,
          username,
          displayName,
          totalScore: 0,
          profile: profile || null,
        };
        const token = createToken(user);
        res.status(201).json({ token, user });
        broadcastLeaderboardUpdate();
      }
      db.close();
    }
  );
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ message: "username dan password wajib diisi" });
  }

  const db = getDb();
  db.get(
    `
    SELECT *
    FROM users
    WHERE username = ?;
  `,
    [username],
    (err, row) => {
      if (err) {
        db.close();
        return res.status(500).json({ message: "Gagal mengambil data user" });
      }

      if (!row) {
        db.close();
        return res.status(401).json({ message: "Username atau password salah" });
      }

      const isValid = bcrypt.compareSync(password, row.password_hash);
      if (!isValid) {
        db.close();
        return res.status(401).json({ message: "Username atau password salah" });
      }

      db.run(
        `
        UPDATE users
        SET last_login_at = CURRENT_TIMESTAMP,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?;
      `,
        [row.id],
        (updateErr) => {
          db.close();
          if (updateErr) {
            return res.status(500).json({ message: "Gagal mengupdate data login" });
          }

          const user = {
            id: row.id,
            username: row.username,
            displayName: row.display_name,
            totalScore: row.total_score,
            profile: row.profile_data ? JSON.parse(row.profile_data) : null,
          };

          const token = createToken(user);
          res.json({ token, user });
        }
      );
    }
  );
});

app.get("/api/profile", authMiddleware, (req, res) => {
  const db = getDb();
  db.get(
    `
    SELECT id, username, display_name, total_score, profile_data, created_at, last_login_at
    FROM users
    WHERE id = ?;
  `,
    [req.user.id],
    (err, row) => {
      db.close();
      if (err) {
        return res.status(500).json({ message: "Gagal mengambil profile" });
      }
      if (!row) {
        return res.status(404).json({ message: "User tidak ditemukan" });
      }

      res.json({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        totalScore: row.total_score,
        profile: row.profile_data ? JSON.parse(row.profile_data) : null,
        createdAt: row.created_at,
        lastLoginAt: row.last_login_at,
      });
    }
  );
});

app.post("/api/score", authMiddleware, (req, res) => {
  const { deltaScore, source } = req.body || {};

  const parsedDelta = Number(deltaScore);
  if (!Number.isFinite(parsedDelta)) {
    return res.status(400).json({ message: "deltaScore harus berupa angka" });
  }

  const db = getDb();

  db.serialize(() => {
    db.run("BEGIN TRANSACTION");

    db.run(
      `
      INSERT INTO score_events (user_id, delta_score, source)
      VALUES (?, ?, ?);
    `,
      [req.user.id, parsedDelta, source || null]
    );

    db.run(
      `
      UPDATE users
      SET total_score = total_score + ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?;
    `,
      [parsedDelta, req.user.id],
      function (err) {
        if (err) {
          db.run("ROLLBACK");
          db.close();
          return res.status(500).json({ message: "Gagal mengupdate skor" });
        }

        db.get(
          `
          SELECT id, username, display_name, total_score, profile_data
          FROM users
          WHERE id = ?;
        `,
          [req.user.id],
          (userErr, row) => {
            if (userErr || !row) {
              db.run("ROLLBACK");
              db.close();
              return res.status(500).json({ message: "Gagal mengambil user setelah update skor" });
            }

            db.run("COMMIT", (commitErr) => {
              db.close();
              if (commitErr) {
                return res.status(500).json({ message: "Gagal menyimpan update skor" });
              }

              broadcastLeaderboardUpdate();
              res.json({
                id: row.id,
                username: row.username,
                displayName: row.display_name,
                totalScore: row.total_score,
                profile: row.profile_data ? JSON.parse(row.profile_data) : null,
              });
            });
          }
        );
      }
    );
  });
});

app.get("/api/leaderboard", (req, res) => {
  const limit = Number(req.query.limit) || 50;

  const db = getDb();
  db.all(
    `
    SELECT
      id,
      username,
      display_name,
      total_score,
      profile_data
    FROM users
    ORDER BY total_score DESC, id ASC
    LIMIT ?;
  `,
    [limit],
    (err, rows) => {
      db.close();
      if (err) {
        return res.status(500).json({ message: "Gagal mengambil leaderboard" });
      }

      const formatted = rows.map((row) => ({
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        totalScore: row.total_score,
        profile: row.profile_data ? JSON.parse(row.profile_data) : null,
      }));

      res.json(formatted);
    }
  );
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// SPA fallback - serve index.html for all non-API routes
app.get("*", (req, res) => {
  if (!req.path.startsWith("/api/")) {
    res.sendFile(path.join(__dirname, "edunusantara-lms/edunusantara-lms/index.html"));
  } else {
    res.status(404).json({ error: "API endpoint not found" });
  }
});


io.on("connection", (socket) => {
  broadcastLeaderboardUpdate();

  socket.on("disconnect", () => {
    // no-op
  });
});

runMigrations((err) => {
  if (err) {
    // eslint-disable-next-line no-console
    console.error("Gagal menjalankan migrasi database:", err);
    process.exit(1);
  }

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`🚀 Edunusantara running on http://localhost:${PORT}`);
  console.log("🌐 Open your browser at: http://localhost:${PORT}");
});

});

