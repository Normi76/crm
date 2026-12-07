import { Router } from "express";
import { requireRole } from "../middleware/auth.js";

import {
    testEasyTec
} from "../services/easytecReader.js";

import {
    previewEasyTec,
    syncEasyTec,
    getEasyTecStatus
} from "../services/easytecSync.js";

import pool from '../database/pool.js';
const router = Router();

router.use(requireRole("admin"));

function handle(action) {
    return async (req, res) => {
        try {
            res.json(await action(req));
        } catch (error) {
            console.error(
                "EasyTec:",
                error.message
            );

            res.status(500).json({
                error: "EasyTec-Vorgang fehlgeschlagen. " +
                    "Bitte Backend-Protokoll prüfen."
            });
        }
    };
}

router.get('/schedule', async (req,res) => {
    res.set('Cache-Control','no-store');
    res.json((await pool.query('SELECT * FROM easytec_schedule WHERE id=1')).rows[0]);
});
router.put('/schedule', async (req,res) => {
    const {enabled, interval_minutes} = req.body || {};
    if(typeof enabled !== 'boolean' || ![5,15,30,60,120,240,720,1440].includes(interval_minutes)) return res.status(400).json({error:'Ungültige Einstellungen'});
    res.json((await pool.query("UPDATE easytec_schedule SET enabled=$1, interval_minutes=$2, next_run=CASE WHEN $1 THEN now()+$2::int*interval '1 minute' ELSE NULL END WHERE id=1 RETURNING *",[enabled,interval_minutes])).rows[0]);
});
router.get("/status",
    handle(() => getEasyTecStatus())
);

router.get("/test",
    handle(() => testEasyTec())
);

router.get("/preview",
    handle(() => previewEasyTec())
);

router.post("/sync", async (req, res) => {
    if (req.body?.confirm !== true) {
        return res.status(400).json({
            error: "Bestätigung erforderlich"
        });
    }

    return handle(
        () => syncEasyTec(req.user.id)
    )(req, res);
});

export default router;
