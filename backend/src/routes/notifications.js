import {Router} from 'express';
import pool from '../database/pool.js';
const router=Router();
router.use((req,res,next)=>{res.set('Cache-Control','no-store');next()});
router.get('/',async(req,res)=>{const [items,count]=await Promise.all([pool.query('SELECT id,customer_id,message,created_at,read_at FROM crm_notifications WHERE user_id=$1 ORDER BY (read_at IS NULL) DESC,id DESC LIMIT 100',[req.user.id]),pool.query('SELECT count(*)::int AS unread FROM crm_notifications WHERE user_id=$1 AND read_at IS NULL',[req.user.id])]);res.json({items:items.rows,unread:count.rows[0].unread})});
router.post('/read-all',async(req,res)=>{await pool.query('UPDATE crm_notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',[req.user.id]);res.sendStatus(204)});
router.post('/:id/read',async(req,res)=>{if(!/^[1-9]\d{0,17}$/.test(req.params.id))return res.sendStatus(400);await pool.query('UPDATE crm_notifications SET read_at=now() WHERE id=$1 AND user_id=$2 AND read_at IS NULL',[req.params.id,req.user.id]);res.sendStatus(204)});
export default router;
