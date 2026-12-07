import pool from "../database/pool.js";
export function requireModule(key) {
  return async (req, res, next) => {
    try {
      const { rows } = await pool.query("SELECT enabled FROM crm_modules WHERE module_key=$1", [key]);
      if (rows[0]?.enabled !== true) return res.status(403).json({error:"Modul deaktiviert."});
      next();
    } catch (error) { next(error); }
  };
}
