import { Router } from "express";
import { requireRole } from "../middleware/auth.js";

import pool from "../database/pool.js";

import validateId
  from "../middleware/validateId.js";

const router = Router();

router.delete(
  "/:id",
  requireRole("admin", "sales", "gf", "service"),
  validateId,
  async (req, res) => {

    const result = await pool.query(
      `
      DELETE FROM notes

      WHERE id = $1

      AND (
        user_id = $2
        OR $3 = true
      )

      RETURNING id
      `,
      [
        req.recordId,
        req.user.id,
        req.user.role === "admin"
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error:
          "Notiz nicht gefunden oder keine Berechtigung."
      });
    }

    res.status(204).end();
  }
);

export default router;
