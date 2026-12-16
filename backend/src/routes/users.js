import { Router } from "express";
import pool from "../database/pool.js";
import { requireRole } from "../middleware/auth.js";

const router = Router();

const roles = [
  { id: "admin", name: "Administrator" },
  { id: "sales", name: "Vertrieb" },
  { id: "gf", name: "Geschäftsführung" },
  { id: "service", name: "Service" },
  { id: "purchase", name: "Einkauf" },
  { id: "reader", name: "Leser" }
];

router.use(["/users", "/roles", "/audit"], requireRole("admin"));

router.get("/roles", (req, res) => {
  res.json(roles);
});

router.get("/users", async (req, res) => {
  const result = await pool.query(`
    SELECT id, display_name, email,
           role, active, created_at
    FROM users
    ORDER BY display_name
  `);

  res.json(result.rows);
});

router.get("/users/:id", async (req, res) => {
  if (!/^[1-9]\d{0,17}$/.test(req.params.id)) {
    return res.status(400).json({
      error: "Ungültige Benutzer-ID."
    });
  }

  const result = await pool.query(`
    SELECT id, display_name, email,
           role, active, created_at
    FROM users
    WHERE id = $1
  `, [req.params.id]);

  if (!result.rowCount) {
    return res.status(404).json({
      error: "Benutzer nicht gefunden."
    });
  }

  res.json(result.rows[0]);
});

router.patch("/users/:id", async (req, res) => {
  const id = req.params.id;
  const { role, active } = req.body || {};

  if (
    !/^[1-9]\d{0,17}$/.test(id) ||
    !roles.some(item => item.id === role) ||
    typeof active !== "boolean"
  ) {
    return res.status(400).json({
      error: "Ungültige Rolle, ID oder Status."
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Gleichzeitige administrative Änderungen
    // werden serialisiert.
    await client.query(
      "SELECT pg_advisory_xact_lock(812026)"
    );

    const actor = await client.query(`
      SELECT role, active FROM users
      WHERE id = $1 FOR UPDATE
    `, [req.user.id]);

    if (
      !actor.rows[0]?.active ||
      actor.rows[0]?.role !== "admin"
    ) {
      await client.query("ROLLBACK");
      return res.status(403).json({
        error: "Keine Administratorberechtigung."
      });
    }

    const result = await client.query(`
      SELECT id, display_name, email, role, active
      FROM users
      WHERE id = $1
      FOR UPDATE
    `, [id]);

    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        error: "Benutzer nicht gefunden."
      });
    }

    const oldUser = result.rows[0];

    if (
      oldUser.role === "admin" &&
      oldUser.active &&
      (role !== "admin" || !active)
    ) {
      const admins = await client.query(`
        SELECT COUNT(*)::integer AS count
        FROM users
        WHERE role = 'admin' AND active = true
      `);

      if (admins.rows[0].count <= 1) {
        await client.query("ROLLBACK");

        return res.status(409).json({
          error: "Der letzte aktive Administrator darf nicht gesperrt oder herabgestuft werden."
        });
      }
    }

    const updated = await client.query(`
      UPDATE users
      SET role = $1, active = $2
      WHERE id = $3
      RETURNING id, display_name, email, role, active
    `, [role, active, id]);

    const newUser = updated.rows[0];

    await client.query(`
      INSERT INTO audit_log (
        user_id, action, entity_type,
        entity_id, old_values, new_values
      )
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [
      req.user.id,
      "USER_UPDATED",
      "user",
      id,
      JSON.stringify(oldUser),
      JSON.stringify(newUser)
    ]);

    await client.query("COMMIT");

    res.json(newUser);

  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

router.get("/audit", async (req, res) => {
  const result = await pool.query(`
    SELECT
      a.id,
      a.action,
      a.entity_type,
      a.entity_id,
      a.old_values,
      a.new_values,
      a.created_at,
      u.display_name AS actor
    FROM audit_log a
    LEFT JOIN users u ON u.id = a.user_id
    ORDER BY a.created_at DESC, a.id DESC
    LIMIT 200
  `);

  res.json(result.rows);
});

export default router;
