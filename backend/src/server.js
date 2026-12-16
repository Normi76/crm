import suppliersRouter from "./routes/suppliers.js";
import {startSupplierScheduler,stopSupplierScheduler} from "./services/supplierSync.js";
import prospectsRouter from "./routes/prospects.js";
import {startProspectScheduler,stopProspectScheduler} from "./services/prospectSync.js";
import outlookContactsRouter from "./routes/outlookContacts.js";
import {startOutlookScheduler,stopOutlookScheduler} from "./services/outlookContactsSync.js";
import followupsRouter from "./routes/offerFollowups.js";
import brandRouter, {publicBrand} from "./routes/companyBrand.js";
import campaignsRouter from "./routes/campaigns.js";
import modulesRouter from "./routes/modules.js";
import { requireModule } from "./middleware/requireModule.js";
import { requireRole } from "./middleware/auth.js";
import workplaceRouter from "./routes/workplace.js";
import offerCalculationRouter from "./routes/offerCalculation.js";
import visitsRouter from "./routes/visits.js";
import notificationsRouter from "./routes/notifications.js";
import customerTeamRouter from "./routes/customerTeam.js";
import backupRouter from "./routes/backup.js";
import customerActivityRouter from "./routes/customerActivity.js";
import serviceCockpitRouter from "./routes/serviceCockpit.js";
import reportsRouter from "./routes/reports.js";
import phoneRouter from "./routes/phone.js";
import activitiesRouter from "./routes/activities.js";
import express from "express";
import helmet from "helmet";

import pool from "./database/pool.js";

import opportunitiesRouter from "./routes/opportunities.js";
import tasksRouter from "./routes/tasks.js";
import customersRouter from "./routes/customers.js";
import contactsRouter from "./routes/contacts.js";
import notesRouter from "./routes/notes.js";
import dashboardRouter from "./routes/dashboard.js";
import usersRouter from "./routes/users.js";
import easytecRouter from "./routes/easytec.js";
import {startScheduler, stopScheduler} from './services/easytecScheduler.js';

import {
  authenticate,
  requireActive
} from "./middleware/auth.js";

const app = express();

const port = Number(
  process.env.PORT || 3000
);

app.disable("x-powered-by");

app.use(helmet());

app.use((req,res,next)=>{
  const large = req.method === "POST" && ["/api/campaigns/preview","/api/campaigns/import"].includes(req.path);
  return express.json({limit:req.method==="PUT" && req.path==="/api/company-brand"?"6mb":large?"2mb":"100kb"})(req,res,next);
});

// Healthcheck bleibt ohne Anmeldung erreichbar.

app.get("/api/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      status: "ok",
      application: "KH-CRM",
      database: "connected",
      authentication: "Microsoft Entra ID",
      version: "0.2.0",
      timestamp: new Date().toISOString()
    });

  } catch {
    res.status(503).json({
      status: "error",
      database: "disconnected"
    });
  }
});

// Alle folgenden API-Aufrufe benoetigen ein Token.

app.get("/api/public-brand", publicBrand);
app.use("/api", authenticate);

// Benutzerprofil ist auch fuer noch nicht
// freigeschaltete Benutzer erreichbar.

app.get("/api/auth/me", (req, res) => {
  res.json(req.user);
});

// Alle CRM-Daten benoetigen einen aktiven Benutzer.

app.use("/api", requireActive);
app.use("/api/outlook-contacts", outlookContactsRouter);
app.use("/api/prospects", prospectsRouter);
app.use("/api/suppliers", requireRole("admin","gf","purchase"), requireModule("suppliers"), suppliersRouter);
// Persistent CRM presence. A new presence period starts after 2 minutes without heartbeat.
app.post('/api/presence', async (req,res,next) => {
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.user.id]);
    const result=await client.query('SELECT last_seen FROM crm_login_stats WHERE user_id=$1',[req.user.id]);
    const fresh=!result.rowCount || Date.now()-new Date(result.rows[0].last_seen).getTime()>120000;
    await client.query(`INSERT INTO crm_login_stats(user_id,last_seen,last_login,login_count) VALUES($1,now(),now(),1)
      ON CONFLICT(user_id) DO UPDATE SET last_seen=now(),last_login=CASE WHEN $2 THEN now() ELSE crm_login_stats.last_login END,login_count=crm_login_stats.login_count+CASE WHEN $2 THEN 1 ELSE 0 END`,[req.user.id,fresh]);
    if(fresh) await client.query('INSERT INTO crm_login_history(user_id,login_at) VALUES($1,now())',[req.user.id]);
    if(fresh) await client.query("DELETE FROM crm_login_history WHERE login_at < now()-interval '90 days'");
    await client.query('COMMIT');res.sendStatus(204);
  } catch(e){await client.query('ROLLBACK');next(e)} finally{client.release()}
});
app.get('/api/presence', requireRole('admin'), async(req,res,next)=>{
 try{const r=await pool.query("SELECT user_id AS id,last_seen AS seen,last_login,login_count,last_seen>now()-interval '2 minutes' AS online FROM crm_login_stats");res.set('Cache-Control','no-store').json(r.rows)}catch(e){next(e)}
});
app.get('/api/login-history',requireRole('admin'),async(req,res,next)=>{
 try{const r=await pool.query("SELECT h.login_at,u.display_name,u.email FROM crm_login_history h JOIN users u ON u.id=h.user_id WHERE h.login_at>=now()-interval '90 days' ORDER BY h.login_at DESC");res.set('Cache-Control','no-store').json(r.rows)}catch(e){next(e)}
});
app.use("/api/company-brand", brandRouter);
app.use("/api/modules", modulesRouter);
app.use("/api/campaigns", requireRole("admin", "sales", "gf"), requireModule("sales_campaigns"));
app.use("/api/campaigns", campaignsRouter);
app.use("/api/offer-followups", requireRole("admin","sales","gf"), requireModule("offer_followups"), followupsRouter);
app.use("/api/workplace", workplaceRouter);
app.use("/api/offer-calculation",offerCalculationRouter);
app.use("/api/visits", visitsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/customer-team", customerTeamRouter);
app.use("/api/backup", backupRouter);
app.use("/api/reports", reportsRouter);
app.use("/api/service-cockpit", serviceCockpitRouter);
app.use("/api/customer-activity", customerActivityRouter);
app.use("/api/phone", phoneRouter);
app.use("/api/tasks", tasksRouter);
app.use("/api/opportunities", opportunitiesRouter);
app.use("/api/activities", activitiesRouter);
app.use("/api/easytec", easytecRouter);
app.use("/api", usersRouter);

app.use("/api/customers", customersRouter);
app.use("/api/contacts", contactsRouter);
app.use("/api/notes", notesRouter);
app.use("/api/dashboard", dashboardRouter);

app.use((req, res) => {
  res.status(404).json({
    error: "API-Endpunkt nicht gefunden"
  });
});

app.use((error, req, res, next) => {
  console.error(error);

  if (res.headersSent) {
    return next(error);
  }

  const status =
    error.status === 400 ||
    error.status === 413
      ? error.status
      : 500;

  res.status(status).json({
    error:
      status === 500
        ? "Interner Serverfehler"
        : "Ungueltige Anfrage"
  });
});

const server = app.listen(
  port,
  "0.0.0.0",
  () => {
    console.log("==============================");
    console.log(" KH-CRM Backend");
    console.log(" Entra ID Authentication");
    console.log(` Port: ${port}`);
    console.log("==============================");
  }
);

startScheduler();
startOutlookScheduler();
startSupplierScheduler();
startProspectScheduler();
async function shutdown() {
  await stopProspectScheduler();
  await stopSupplierScheduler();
  await stopOutlookScheduler();
  await stopScheduler();
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
