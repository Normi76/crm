import { registerCustomerService } from "./customerService.js";
import { registerCustomerBusiness } from "./customerBusiness.js";
import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import pool from "../database/pool.js";
import validateId from "../middleware/validateId.js";

import { withPhone } from "./phoneNumbers.js";
const router = Router();

const customerQuery = `
  SELECT
    c.id,
    COALESCE((SELECT json_agg(json_build_object('user_id',m.user_id::text,'kind',m.kind,'name',u.display_name)) FROM customer_team m JOIN users u ON u.id=m.user_id WHERE m.customer_id=c.id AND u.active),'[]'::json) AS team,
    c.customer_number AS number,
    c.company_name AS name,
    c.street,
    c.zip_code AS zip,
    c.city,
    c.country,
    c.phone,
    c.easytec_data->>'phone_extension' AS "phoneExtension",
    c.email,
    c.website,
    c.source,
    c.easytec_data->>'company_name2' AS name2,
    c.easytec_data->>'company_name3' AS name3,
    c.easytec_data->>'match_code' AS match_code,
    CASE c.status
      WHEN 'active' THEN 'Aktiv'
      WHEN 'prospect' THEN 'Interessent'
      WHEN 'inactive' THEN 'Inaktiv'
      ELSE c.status
    END AS status,
    c.revenue::double precision AS revenue,
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id', ct.id, 'easytec_inactive_at', ct.easytec_inactive_at,
            'name', COALESCE(
              ct.display_name,
              concat_ws(' ', ct.first_name, ct.last_name)
            ),
            'position', COALESCE(ct.crm_position,ct.position),
            'crm_position',ct.crm_position, 'easytec_position',ct.position,
            'email', ct.email,
            'phone', ct.phone,
            'mobile', ct.mobile,
            'department', ct.department,
            'phoneExtension', ct.easytec_data->>'phone_extension'
          )
          ORDER BY COALESCE(ct.display_name, concat_ws(' ', ct.first_name, ct.last_name))
        )
        FROM contacts ct
        WHERE ct.customer_id = c.id
      ),
      '[]'::json
    ) AS contacts
  FROM customers c
`;

function normalizeCustomer(row, role) {
  return {
    ...withPhone(row),
    contacts: (row.contacts || []).map(withPhone),
    id: Number(row.id),
    revenue: ["admin", "sales", "gf"].includes(role)
      ? Number(row.revenue || 0) : null
  };
}

router.get("/", async (req, res) => {
  const search = String(req.query.search || "")
    .trim()
    .slice(0, 200);

  const result = await pool.query(
    customerQuery + `
      WHERE (
        $1 = ''
        OR c.company_name ILIKE '%' || $1 || '%'
        OR c.customer_number ILIKE '%' || $1 || '%'
        OR c.easytec_data->>'company_name2' ILIKE '%' || $1 || '%'
        OR c.easytec_data->>'company_name3' ILIKE '%' || $1 || '%'
        OR c.easytec_data->>'match_code' ILIKE '%' || $1 || '%'
        OR c.city ILIKE '%' || $1 || '%'
      )
      ORDER BY c.company_name
    `,
    [search]
  );

  res.json(result.rows.map(row => normalizeCustomer(row, req.user.role)));
});

router.get("/:id", validateId, async (req, res) => {
  const result = await pool.query(
    customerQuery.replace("FROM customers c", " , c.easytec_data AS erp, c.updated_at AS updated_at FROM customers c") + " WHERE c.id = $1",
    [req.recordId]
  );

  if (result.rowCount === 0) {
    return res.status(404).json({
      error: "Kunde nicht gefunden"
    });
  }

  res.json(normalizeCustomer(result.rows[0], req.user.role));
});

router.get(
  "/:id/contacts",
  validateId,
  async (req, res) => {
    const result = await pool.query(
      `
      SELECT
        id, easytec_inactive_at,
        COALESCE(display_name, concat_ws(' ', first_name, last_name)) AS name,
        COALESCE(crm_position,position) AS position, crm_position, position AS easytec_position,
        department,
        phone,
        easytec_data->>'phone_extension' AS "phoneExtension",
        mobile,
        email
      FROM contacts
      WHERE customer_id = $1
      ORDER BY last_name, first_name
      `,
      [req.recordId]
    );

    res.json(result.rows.map(withPhone));
  }
);

router.get(
  "/:id/notes",
  validateId,
  async (req, res) => {
    const result = await pool.query(
      `
      SELECT
        n.id,
        n.content AS text,
        n.created_at AS date,
        n.user_id AS "userId",
        u.display_name AS author
      FROM notes n
      LEFT JOIN users u ON u.id = n.user_id
      WHERE n.customer_id = $1
      ORDER BY n.created_at DESC, n.id DESC
      `,
      [req.recordId]
    );

    res.json(result.rows);
  }
);

router.post(
  "/:id/notes",
  requireRole("admin", "sales", "gf", "service"),
  validateId,
  async (req, res) => {
    const text =
      typeof req.body?.text === "string"
        ? req.body.text.trim()
        : "";

    if (!text || text.length > 10000) {
      return res.status(400).json({
        error: "Die Notiz muss 1 bis 10000 Zeichen enthalten."
      });
    }

    const result = await pool.query(
      `
      INSERT INTO notes (
        customer_id,
        content,
        user_id
      )
      SELECT id, $2, $3
      FROM customers
      WHERE id = $1
      RETURNING
        id,
        content AS text,
        created_at AS date
      `,
      [req.recordId, text, req.user.id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        error: "Kunde nicht gefunden"
      });
    }

    res.status(201).json({
      ...result.rows[0],
      author: req.user.display_name,
      userId: req.user.id
    });
  }
);

registerCustomerBusiness(router);
registerCustomerService(router);
export default router;
