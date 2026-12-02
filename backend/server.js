
const express = require('express');
const cors = require('cors');
const db = require('./db');

require('dotenv').config();

const app = express();

// Allow local development plus the deployed frontend origin(s).
// In Railway, set FRONTEND_URL to the exact HTTPS Vercel URL (no trailing slash).
const allowedOrigins = [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...(process.env.FRONTEND_URL || '')
        .split(',')
        .map(origin => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
];
app.use(cors({ origin: allowedOrigins }));

app.use(express.json());

// Local demo user only
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) throw new Error('Set JWT_SECRET in .env (at least 32 characters)');

const route = fn => async (req, res) => {
    try {
        await fn(req, res);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({
            error: 'Database error'
        });
    }
};

// HOME API

app.get('/', (req, res) => {
    res.send('SpendWise Backend is Running!');
});

function issueToken(user) {
    return jwt.sign({sub:String(user.user_id),ver:require('crypto').createHmac('sha256',secret).update(user.password).digest('hex')}, secret, {expiresIn:'8h',algorithm:'HS256'});
}
app.post('/api/auth/register', route(async (req,res) => {
    const {name,email,password} = req.body || {};
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100 || typeof email !== 'string' || email.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password)>72) return res.status(400).json({error:'Enter a valid name, email and password (8–72 bytes)'});
    const normalized=email.trim().toLowerCase();
    const [existing]=await db.execute('SELECT user_id FROM users WHERE email=?',[normalized]);
    if(existing.length) return res.status(409).json({error:'Email already registered'});
    const hash=await bcrypt.hash(password,12);
    try {
        const [result]=await db.execute('INSERT INTO users (name,email,password) VALUES (?,?,?)',[name.trim(),normalized,hash]);
        res.status(201).json({message:'Account created. Please log in.'});
    } catch(e) { if(e.code==='ER_DUP_ENTRY') return res.status(409).json({error:'Email already registered'}); throw e; }
}));
app.post('/api/auth/login', route(async (req,res) => {
    const {email,password}=req.body || {};
    if(typeof email!=='string'||typeof password!=='string'||Buffer.byteLength(password)>72) return res.status(400).json({error:'Invalid login'});
    const [rows]=await db.execute('SELECT user_id,name,email,password FROM users WHERE email=? LIMIT 1',[email.trim().toLowerCase()]);
    const user=rows[0];
    if(!user || !/^\$2[aby]\$/.test(user.password) || !(await bcrypt.compare(password,user.password))) return res.status(401).json({error:'Incorrect email or password'});
    res.json({token:issueToken(user),user:{id:user.user_id,name:user.name,email:user.email}});
}));
app.use('/api', async (req,res,next)=>{
    try {
        const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];
        const claims=jwt.verify(token,secret,{algorithms:['HS256']});
        req.userId=Number(claims.sub);
        if(!Number.isSafeInteger(req.userId)||req.userId<=0) throw new Error('Invalid user');
        const [accounts]=await db.execute('SELECT password FROM users WHERE user_id=?',[req.userId]);
        if(!accounts.length || claims.ver!==require('crypto').createHmac('sha256',secret).update(accounts[0].password).digest('hex')) throw new Error('Session expired');
        next();
    } catch(e) {res.status(401).json({error:'Please log in again'});}
});
app.get('/api/auth/me',route(async(req,res)=>{
    const [rows]=await db.execute('SELECT user_id AS id,name,email FROM users WHERE user_id=?',[req.userId]);
    if(!rows.length) return res.status(401).json({error:'Account not found'});
    res.json(rows[0]);
}));


app.put('/api/auth/profile', route(async(req,res)=>{
 const {name,email,currentPassword}=req.body||{};
 if(typeof name!=='string'||!name.trim()||name.trim().length>100||typeof email!=='string'||email.length>100||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email.trim())||typeof currentPassword!=='string'||Buffer.byteLength(currentPassword)>72) return res.status(400).json({error:'Enter valid profile details and current password'});
 const normalized=email.trim().toLowerCase();
 const [rows]=await db.execute('SELECT password FROM users WHERE user_id=?',[req.userId]);
 if(!rows.length||!await bcrypt.compare(currentPassword,rows[0].password)) return res.status(400).json({error:'Incorrect current password'});
 const [existing]=await db.execute('SELECT user_id FROM users WHERE email=? AND user_id<>?',[normalized,req.userId]);
 if(existing.length) return res.status(409).json({error:'Email already registered'});
 try {await db.execute('UPDATE users SET name=?,email=? WHERE user_id=? AND password=?',[name.trim(),normalized,req.userId,rows[0].password]);} catch(e){if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Email already registered'});throw e;}
 const [updated]=await db.execute('SELECT user_id AS id,name,email FROM users WHERE user_id=?',[req.userId]);
 res.json(updated[0]);
}));
app.put('/api/auth/password',route(async(req,res)=>{
 const {currentPassword,newPassword}=req.body||{};
 if(typeof currentPassword!=='string'||Buffer.byteLength(currentPassword)>72||typeof newPassword!=='string'||newPassword.length<8||Buffer.byteLength(newPassword)>72||newPassword===currentPassword) return res.status(400).json({error:'Choose a different password of at least 8 characters (maximum 72 bytes)'});
 const [rows]=await db.execute('SELECT password FROM users WHERE user_id=?',[req.userId]);
 if(!rows.length||!await bcrypt.compare(currentPassword,rows[0].password)) return res.status(400).json({error:'Incorrect current password'});
 const hash=await bcrypt.hash(newPassword,12);
 const [result]=await db.execute('UPDATE users SET password=? WHERE user_id=? AND password=?',[hash,req.userId,rows[0].password]);
 if(!result.affectedRows)return res.status(409).json({error:'Password changed elsewhere. Try again.'});
 res.json({message:'Password changed. Please log in again.'});
}));

// CATEGORIES

app.get('/api/categories', route(async (req, res) => {
    const [rows] = await db.query(
        'SELECT * FROM categories ORDER BY name'
    );

    res.json(rows);
}));

// TRANSACTIONS

app.get('/api/transactions', route(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT t.*, c.name AS category,
        DATE_FORMAT(t.transaction_date, '%Y-%m-%d')
        AS transaction_date
        FROM transactions t
        JOIN categories c
        ON t.category_id = c.category_id
        WHERE t.user_id = ?
        ORDER BY t.transaction_date DESC,
        t.transaction_id DESC
    `, [req.userId]);

    res.json(rows);
}));

function transaction(body) {
    const {
        title,
        amount,
        type,
        category_id,
        transaction_date
    } = body || {};

    const date = new Date(transaction_date);

    if (
        typeof title !== 'string' ||
        !title.trim() ||
        title.length > 100 ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0 ||
        Number(amount) > 99999999.99 ||
        !['income', 'expense'].includes(type) ||
        !Number.isInteger(Number(category_id)) ||
        Number(category_id) <= 0 ||
        typeof transaction_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(transaction_date) ||
        isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== transaction_date
    ) {
        return null;
    }

    return [
        Number(category_id),
        title.trim(),
        Number(amount),
        type,
        transaction_date
    ];
}

// ADD TRANSACTION

app.post('/api/transactions', route(async (req, res) => {
    const values = transaction(req.body);

    if (!values) {
        return res.status(400).json({
            error: 'Invalid transaction fields'
        });
    }

    const [categories] = await db.execute(
        'SELECT category_id FROM categories WHERE category_id=?',
        [values[0]]
    );

    if (!categories.length) {
        return res.status(400).json({
            error: 'Invalid category'
        });
    }

    const [result] = await db.execute(`
        INSERT INTO transactions
        (user_id, category_id, title, amount, type, transaction_date)
        VALUES (?, ?, ?, ?, ?, ?)
    `, [req.userId, ...values]);

    res.status(201).json({
        message: 'Transaction added',
        transaction_id: result.insertId
    });
}));

// UPDATE TRANSACTION

app.put('/api/transactions/:id', route(async (req, res) => {
    const values = transaction(req.body);

    if (!values) {
        return res.status(400).json({
            error: 'Invalid transaction fields'
        });
    }

    const [categories] = await db.execute(
        'SELECT category_id FROM categories WHERE category_id=?',
        [values[0]]
    );

    if (!categories.length) {
        return res.status(400).json({
            error: 'Invalid category'
        });
    }

    const [result] = await db.execute(`
        UPDATE transactions
        SET category_id=?, title=?, amount=?,
        type=?, transaction_date=?
        WHERE transaction_id=? AND user_id=?
    `, [...values, req.params.id, req.userId]);

    if (!result.affectedRows) {
        return res.status(404).json({
            error: 'Transaction not found'
        });
    }

    res.json({
        message: 'Transaction updated'
    });
}));

// DELETE TRANSACTION

app.delete('/api/transactions/:id', route(async (req, res) => {
    const [result] = await db.execute(`
        DELETE FROM transactions
        WHERE transaction_id=? AND user_id=?
    `, [req.params.id, req.userId]);

    if (!result.affectedRows) {
        return res.status(404).json({
            error: 'Transaction not found'
        });
    }

    res.json({
        message: 'Transaction deleted'
    });
}));

// DASHBOARD

app.get('/api/dashboard', route(async (req, res) => {
    const [[totals]] = await db.execute(`
        SELECT
        COALESCE(SUM(CASE WHEN type='income'
        THEN amount ELSE 0 END), 0) AS income,
        COALESCE(SUM(CASE WHEN type='expense'
        THEN amount ELSE 0 END), 0) AS expenses
        FROM transactions
        WHERE user_id=?
    `, [req.userId]);

    const [spending] = await db.execute(`
        SELECT c.name, SUM(t.amount) AS amount
        FROM transactions t
        JOIN categories c
        ON t.category_id=c.category_id
        WHERE t.user_id=?
        AND t.type='expense'
        GROUP BY c.category_id, c.name
        ORDER BY amount DESC
    `, [req.userId]);

    const income = Number(totals.income);
    const expenses = Number(totals.expenses);

    res.json({
        income,
        expenses,
        balance: Number((income - expenses).toFixed(2)),
        spending
    });
}));

// ================= BUDGET MANAGEMENT =================

// GET ALL BUDGETS

app.get('/api/budgets', route(async (req, res) => {
    const [rows] = await db.execute(`
        SELECT b.*,
        c.name AS category,
        DATE_FORMAT(b.month, '%Y-%m-%d') AS month,
        COALESCE((
            SELECT SUM(t.amount)
            FROM transactions t
            WHERE t.user_id = b.user_id
            AND t.category_id = b.category_id
            AND t.type = 'expense'
            AND YEAR(t.transaction_date) = YEAR(b.month)
            AND MONTH(t.transaction_date) = MONTH(b.month)
        ), 0) AS spent
        FROM budgets b
        JOIN categories c
        ON b.category_id = c.category_id
        WHERE b.user_id = ?
        ORDER BY b.month DESC
    `, [req.userId]);

    res.json(rows);
}));

// VALIDATE BUDGET

function budgetValues(body) {
    const { category_id, amount, month } = body || {};

    if (
        !Number.isInteger(Number(category_id)) ||
        Number(category_id) <= 0 ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0 ||
        Number(amount) > 99999999.99 ||
        typeof month !== 'string' ||
        !/^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(month) ||
        Number(month.slice(0, 4)) < 1000
    ) {
        return null;
    }

    return [
        Number(category_id),
        Number(amount),
        month.slice(0, 7) + '-01'
    ];
}

// ADD BUDGET

app.post('/api/budgets', route(async (req, res) => {
    const values = budgetValues(req.body);

    if (!values) {
        return res.status(400).json({
            error: 'Invalid budget details'
        });
    }

    const [categories] = await db.execute(
        'SELECT category_id FROM categories WHERE category_id=?',
        [values[0]]
    );

    if (!categories.length) {
        return res.status(400).json({
            error: 'Invalid category'
        });
    }

    const [existing] = await db.execute(`
        SELECT budget_id FROM budgets
        WHERE user_id=? AND category_id=?
        AND YEAR(month)=YEAR(?)
        AND MONTH(month)=MONTH(?)
    `, [req.userId, values[0], values[2], values[2]]);

    if (existing.length) {
        return res.status(409).json({
            error: 'Budget already exists for this month'
        });
    }

    const [result] = await db.execute(`
        INSERT INTO budgets
        (user_id, category_id, amount, month)
        VALUES (?, ?, ?, ?)
    `, [req.userId, ...values]);

    res.status(201).json({
        message: 'Budget added successfully',
        budget_id: result.insertId
    });
}));

// UPDATE BUDGET

app.put('/api/budgets/:id', route(async (req, res) => {
    const values = budgetValues(req.body);

    if (!values) {
        return res.status(400).json({
            error: 'Invalid budget details'
        });
    }

    const [categories] = await db.execute(
        'SELECT category_id FROM categories WHERE category_id=?',
        [values[0]]
    );

    if (!categories.length) {
        return res.status(400).json({
            error: 'Invalid category'
        });
    }

    const [existing] = await db.execute(`
        SELECT budget_id FROM budgets
        WHERE user_id=? AND category_id=?
        AND YEAR(month)=YEAR(?)
        AND MONTH(month)=MONTH(?)
        AND budget_id != ?
    `, [
        req.userId,
        values[0],
        values[2],
        values[2],
        req.params.id
    ]);

    if (existing.length) {
        return res.status(409).json({
            error: 'Budget already exists for this month'
        });
    }

    const [result] = await db.execute(`
        UPDATE budgets
        SET category_id=?, amount=?, month=?
        WHERE budget_id=? AND user_id=?
    `, [...values, req.params.id, req.userId]);

    if (!result.affectedRows) {
        return res.status(404).json({
            error: 'Budget not found'
        });
    }

    res.json({
        message: 'Budget updated successfully'
    });
}));

// DELETE BUDGET

app.delete('/api/budgets/:id', route(async (req, res) => {
    const [result] = await db.execute(`
        DELETE FROM budgets
        WHERE budget_id=? AND user_id=?
    `, [req.params.id, req.userId]);

    if (!result.affectedRows) {
        return res.status(404).json({
            error: 'Budget not found'
        });
    }

    res.json({
        message: 'Budget deleted successfully'
    });
}));

// ================= SAVINGS =================

app.get('/api/savings', route(async (req, res) => {
    const [rows] = await db.execute(
        'SELECT * FROM savings_goals WHERE user_id=?',
        [req.userId]
    );

    res.json(rows);
}));


function goalValues(body) {
    const {goal_name, target_amount, saved_amount = 0} = body || {};
    const target = Number(target_amount), saved = Number(saved_amount);
    if (typeof goal_name !== 'string' || !goal_name.trim() || goal_name.trim().length > 100 || !Number.isFinite(target) || target < 0.01 || target > 99999999.99 || !Number.isFinite(saved) || saved < 0 || saved > 99999999.99) return null;
    return [goal_name.trim(), target, saved];
}
app.post('/api/savings', route(async (req,res) => {
    const values = goalValues(req.body);
    if (!values) return res.status(400).json({error:'Invalid savings goal'});
    const [result] = await db.execute('INSERT INTO savings_goals (user_id,goal_name,target_amount,saved_amount) VALUES (?,?,?,?)',[req.userId,...values]);
    res.status(201).json({goal_id:result.insertId,message:'Goal added'});
}));
app.put('/api/savings/:id', route(async (req,res) => {
    const values = goalValues(req.body);
    if (!values) return res.status(400).json({error:'Invalid savings goal'});
    const [result] = await db.execute('UPDATE savings_goals SET goal_name=?,target_amount=?,saved_amount=? WHERE goal_id=? AND user_id=?',[...values,req.params.id,req.userId]);
    if (!result.affectedRows) return res.status(404).json({error:'Goal not found'});
    res.json({message:'Goal updated'});
}));
app.post('/api/savings/:id/contribute', route(async (req,res) => {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 99999999.99) return res.status(400).json({error:'Invalid savings amount'});
    const [result] = await db.execute('UPDATE savings_goals SET saved_amount=saved_amount+? WHERE goal_id=? AND user_id=? AND saved_amount+? <= 99999999.99',[amount,req.params.id,req.userId,amount]);
    if (!result.affectedRows) return res.status(400).json({error:'Goal not found or savings limit exceeded'});
    res.json({message:'Savings added'});
}));
app.delete('/api/savings/:id', route(async (req,res) => {
    const [result] = await db.execute('DELETE FROM savings_goals WHERE goal_id=? AND user_id=?',[req.params.id,req.userId]);
    if (!result.affectedRows) return res.status(404).json({error:'Goal not found'});
    res.json({message:'Goal deleted'});
}));

// START SERVER

async function startServer() {
    try {
        await db.query('SELECT 1');

        console.log('MySQL Connected Successfully!');

        const port = Number(process.env.PORT || 5000);

        // Railway needs a public interface. This still works on localhost.
        app.listen(port, '0.0.0.0', () => {
            console.log(`SpendWise backend listening on port ${port}`);
        });

    } catch (err) {
        console.error('Unable to start SpendWise:', err.message);
        process.exitCode = 1;
    }
}

module.exports = app;

if (require.main === module) {
    startServer();
}
