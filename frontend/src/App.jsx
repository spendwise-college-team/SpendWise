import { useState, useEffect } from "react";
import {
  Wallet, LayoutDashboard, ArrowLeftRight,
  Target, ChartPie, Settings, Bell, Plus,
  ArrowDownLeft, ArrowUpRight, Search,
  Sparkles, Moon, Sun, CreditCard
} from "lucide-react";
import "./App.css";

const money = (value) =>
  "₹" + Number(value).toLocaleString("en-IN");

// Set VITE_API_URL on Vercel to https://YOUR-RAILWAY-DOMAIN/api.
// Vite embeds this public URL at build time. Local development keeps working.
const API = (import.meta.env.VITE_API_URL || "http://localhost:5000/api").replace(/\/+$/, "");
async function request(path, options) {
  const token = sessionStorage.getItem('spendwise_token');
  const res = await fetch(API + path, {...options, headers:{...options?.headers,...(token ? {Authorization:`Bearer ${token}`} : {})}});
  if(res.status===401 && !path.startsWith('/auth/login')) { sessionStorage.removeItem('spendwise_token'); window.dispatchEvent(new Event('spendwise-logout')); }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}
const emptyForm = () => ({
  title: "", amount: "", category: "Food", type: "expense",
  date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
});

function Analytics({ transactions }) {
  const current = emptyForm().date.slice(0, 7);
  const [year, setYear] = useState(current.slice(0, 4));
  const [month, setMonth] = useState('all');
  const [active, setActive] = useState(null);
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const years = [...new Set([current.slice(0,4), ...transactions.map(t => t.date.slice(0,4))])].sort().reverse();
  const rows = transactions.filter(t => t.date.slice(0,4) === year && (month === 'all' || t.date.slice(5,7) === month));
  const totals = rows.reduce((a,t) => { a[t.type] += Number(t.amount); return a; }, {income:0,expense:0});
  const categories = Object.entries(rows.filter(t=>t.type==='expense').reduce((a,t)=>{a[t.category]=(a[t.category]||0)+Number(t.amount);return a;},{})).sort((a,b)=>b[1]-a[1]);
  const series = months.map((name,i)=>{const key=String(i+1).padStart(2,'0'); const v=rows.filter(t=>t.date.slice(5,7)===key).reduce((a,t)=>{a[t.type]+=Number(t.amount);return a;},{income:0,expense:0});return {name,key,...v,net:v.income-v.expense};}).filter(v=>month==='all'||v.key===month);
  const max = Math.max(1,...series.flatMap(v=>[v.income,v.expense]));
  const low = Math.min(0,...series.map(v=>v.net)), high=Math.max(0,...series.map(v=>v.net));
  const x=i=>series.length===1?300:35+i*530/(series.length-1);
  const y=v=>25+(high-v)/(high-low||1)*145;
  const colors=['#7952c5','#bba1e7','#47306e','#d6bff5','#a283d8','#248568','#d64c68'];
  let offset=0;
  const gradient=categories.map(([name,value],i)=>{const start=offset;offset+=value/totals.expense*100;return `${colors[i%colors.length]} ${start}% ${offset}%`;}).join(',');
  const rate=totals.income>0?((totals.income-totals.expense)/totals.income*100).toFixed(1)+'%':'N/A';
  return <div style={{display:'grid',gap:20}}>
    <section className="panel"><div className="section-heading"><div><p className="eyebrow">KNOW YOUR MONEY</p><h3>Financial analytics</h3></div><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><label>Year <select value={year} onChange={e=>{setYear(e.target.value);setActive(null);}}>{years.map(v=><option key={v}>{v}</option>)}</select></label><label>Month <select value={month} onChange={e=>{setMonth(e.target.value);setActive(null);}}><option value="all">All months</option>{months.map((m,i)=><option key={m} value={String(i+1).padStart(2,'0')}>{m}</option>)}</select></label></div></div>
    {!rows.length&&<p>No transactions in this period.</p>}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(145px,1fr))',gap:12,marginTop:16}}>{[['Income',money(totals.income)],['Expenses',money(totals.expense)],['Net savings',money(totals.income-totals.expense)],['Savings rate',rate],['Top expense',categories[0]?.[0]||'None']].map(([label,value])=><div className="goal" key={label} style={{padding:12,border:'1px solid #a283d855',borderRadius:12}}><small>{label}</small><h3>{value}</h3></div>)}</div></section>
    <section className="panel"><h3>Income vs expenses</h3><p><span style={{color:'#248568'}}>● Income</span> &nbsp; <span style={{color:'#a283d8'}}>● Expenses</span></p><div style={{overflowX:'auto'}}><div style={{display:'flex',minWidth:series.length*45,gap:8,alignItems:'end',height:200}}>{series.map(v=><button key={v.key} onClick={()=>setActive(v)} title={`${v.name}: Income ${money(v.income)}, Expenses ${money(v.expense)}`} style={{flex:1,minWidth:35,border:0,background:'transparent',color:'inherit',cursor:'pointer',padding:0}}><div style={{height:165,display:'flex',alignItems:'end',justifyContent:'center',gap:4}}>{[[v.income,'#248568'],[v.expense,'#a283d8']].map(([n,c])=><span key={c} style={{width:'35%',height:`${n/max*100}%`,background:c,borderRadius:'5px 5px 0 0'}}/>)}</div><small>{v.name}</small></button>)}</div></div>{active&&<p>{active.name}: Income {money(active.income)} · Expenses {money(active.expense)}</p>}</section>
    <section className="panel"><h3>Category-wise spending</h3>{!categories.length?<p>No expenses in this period.</p>:<div className="donut-layout"><div className="donut-chart" style={{background:`conic-gradient(${gradient})`}}><div className="donut-center"><small>Total spending</small><h2>{money(totals.expense)}</h2></div></div><div className="chart-legend">{categories.map(([name,value],i)=><div className="legend-row" key={name}><span className="legend-dot" style={{background:colors[i%colors.length]}}/><span>{name}</span><strong>{money(value)} ({Math.round(value/totals.expense*100)}%)</strong></div>)}</div></div>}</section>
    <section className="panel"><h3>Net savings trend</h3><p>Income minus expenses (not savings goal contributions).</p><svg viewBox="0 0 600 205" width="100%" role="img" aria-label="Monthly net savings line chart"><line x1="35" x2="565" y1={y(0)} y2={y(0)} stroke="currentColor" opacity=".3"/><polyline points={series.map((v,i)=>`${x(i)},${y(v.net)}`).join(' ')} fill="none" stroke="#a283d8" strokeWidth="3"/>{series.map((v,i)=><g key={v.key}><circle cx={x(i)} cy={y(v.net)} r="5" fill="#a283d8"><title>{v.name}: {money(v.net)}</title></circle><text x={x(i)} y="195" textAnchor="middle" fontSize="11" fill="currentColor">{v.name}</text></g>)}</svg><div style={{display:'flex',flexWrap:'wrap',gap:12}}>{series.map(v=><small key={v.key}>{v.name}: {money(v.net)}</small>)}</div></section>
  </div>;
}

function Counter({value}) {
 const [shown,setShown]=useState(value);
 useEffect(()=>{if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setShown(value);return;}let frame;const start=performance.now();const tick=now=>{const t=Math.min(1,(now-start)/650);setShown(Math.round(value*(1-Math.pow(1-t,3))*100)/100);if(t<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[value]);
 return <span aria-label={money(value)}>{money(shown)}</span>;
}
function Ring({percent}) {return <div className="saving-ring" style={{background:`conic-gradient(var(--accent) ${Math.max(0,Math.min(100,percent))}%, var(--soft) 0)`}}><span>{percent}%</span></div>;}
const categoryIcons={Food:'🍜',Shopping:'🛍️',Travel:'🚌',Education:'📚',Entertainment:'🎬',Health:'💊',Bills:'⚡',Salary:'💼',Allowance:'💵',Others:'✦'};
function Landing({onStart}) {return <div className="landing"><header><div className="hero-brand"><Wallet/> SpendWise.</div><button className="primary" onClick={onStart}>Log in / Sign up</button></header><section className="landing-grid"><div><span className="hero-pill">✦ YOUR MONEY. YOUR RULES.</span><h1>Make room for <em>your dreams.</em></h1><p>Understand your spending, plan your budgets and build savings with one personal finance workspace.</p><button className="primary" onClick={onStart}>Get started <ArrowUpRight size={20}/></button></div><div className="landing-preview"><small>ILLUSTRATIVE DASHBOARD</small><div className="hero-wallet"><CreditCard/><small>PERSONAL WALLET · INR</small><h2>₹35,501</h2><span>SPENDWISE ✦</span></div><div className="landing-features"><span><ChartPie/> Track spending</span><span><Target/> Reach goals</span><span><Wallet/> Plan budgets</span></div></div></section><footer>SpendWise · Make money mindful.</footer></div>;}

function Auth({onLogin}) {
  const [signup,setSignup]=useState(false), [name,setName]=useState(''), [email,setEmail]=useState(''), [password,setPassword]=useState(''), [error,setError]=useState(''), [notice,setNotice]=useState(''), [busy,setBusy]=useState(false);
  async function submit(e){
    e.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const data=await request(signup?'/auth/register':'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,email,password})});
      if(signup){setSignup(false);setPassword('');setNotice('Account created! Log in to continue.');}
      else {sessionStorage.setItem('spendwise_token',data.token);onLogin(data.user);}
    } catch(e){setError(e.message);} finally{setBusy(false);}
  }
  return <div className="auth-shell"><section className="auth-hero"><div className="hero-brand"><Wallet/> SpendWise.</div><div className="hero-copy"><span className="hero-pill">✦ YOUR MONEY, YOUR FUTURE</span><h1>Make money<br/>feel effortless.</h1><p>Build better habits, find clarity in your spending and make room for the things that matter.</p><div className="hero-wallet"><CreditCard/><small>YOUR FINANCIAL SPACE</small><h2>Dream bigger.</h2><span>TRACK · PLAN · GROW</span></div></div><small>Designed for a mindful financial life.</small></section><div className="auth-side"><form className="modal auth-modal" onSubmit={submit}>
    <div className="logo"><div className="logo-icon"><Wallet/></div><div>SpendWise<span>.</span><small>MAKE MONEY MINDFUL</small></div></div>
    <h2>{signup?'Create your account':'Welcome back'}</h2><p>{signup?'Start your financial journey.':'Log in to your personal finance space.'}</p>
    {signup&&<><label htmlFor="auth-name">Name</label><input id="auth-name" required maxLength={100} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></>}
    <label htmlFor="auth-email">Email</label><input id="auth-email" required type="email" maxLength={100} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/>
    <label htmlFor="auth-password">Password</label><input id="auth-password" required type="password" minLength={signup?8:1} maxLength={72} autoComplete={signup?'new-password':'current-password'} value={password} onChange={e=>setPassword(e.target.value)}/>
    {error&&<p role="alert" style={{color:'#b42338'}}>{error}</p>}{notice&&<p role="status">{notice}</p>}
    <button className="primary" type="submit" disabled={busy}>{busy?'Please wait...':signup?'Sign up':'Log in'}</button>
    <button className="cancel" type="button" disabled={busy} onClick={()=>{setSignup(!signup);setError('');setNotice('');setPassword('');}}>{signup?'Already have an account? Log in':'New here? Create an account'}</button>
  </form></div></div>;
}
function App(){
  const [user,setUser]=useState(null), [loading,setLoading]=useState(true);
  const [started,setStarted]=useState(false);
  function logout(){sessionStorage.removeItem('spendwise_token');setUser(null);}
  useEffect(()=>{
    window.addEventListener('spendwise-logout',logout);
    if(sessionStorage.getItem('spendwise_token')) request('/auth/me').then(setUser).catch(logout).finally(()=>setLoading(false)); else setLoading(false);
    return ()=>window.removeEventListener('spendwise-logout',logout);
  },[]);
  if(loading) return <p>Loading SpendWise...</p>;
  return user?<Dashboard key={user.id} user={user} logout={logout} onProfile={setUser}/>:started?<Auth onLogin={setUser}/>:<Landing onStart={()=>setStarted(true)}/>;
}
function ProfileSettings({user,onProfile,logout,confirmLogout,dark,setDark}) {
 const [name,setName]=useState(user.name),[email,setEmail]=useState(user.email),[verify,setVerify]=useState(''),[current,setCurrent]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function save(e,password){e.preventDefault();setError('');setMessage('');if(password&&next!==confirm){setError('Passwords do not match');return;}setBusy(true);try{const data=await request(password?'/auth/password':'/auth/profile',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(password?{currentPassword:current,newPassword:next}:{name,email,currentPassword:verify})});if(password){alert(data.message);logout();}else{onProfile(data);setName(data.name);setEmail(data.email);setVerify('');setMessage('Profile saved successfully.');}}catch(e){setError(e.message);}finally{setBusy(false);}}
 return <div className="settings-grid"><section className="panel settings-profile"><div className="avatar">{user.name.charAt(0).toUpperCase()}</div><h3>{user.name}</h3><p>{user.email}</p></section>{message&&<p role="status" className="positive">{message}</p>}{error&&<p role="alert" className="negative">{error}</p>}
 <section className="panel"><h3>Personal information</h3><form className="settings-form" onSubmit={e=>save(e,false)}><label>Name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><label>Email<input required type="email" maxLength={100} value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Current password<input required type="password" autoComplete="current-password" value={verify} onChange={e=>setVerify(e.target.value)}/></label><button className="primary" disabled={busy}>Save profile</button></form></section>
 <section className="panel"><h3>Change password</h3><form className="settings-form" onSubmit={e=>save(e,true)}><label>Current password<input required type="password" autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>New password<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={next} onChange={e=>setNext(e.target.value)}/></label><label>Confirm password<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><button className="primary" disabled={busy}>Change password</button></form></section>
 <section className="panel"><h3>Appearance</h3><p>Theme preference is saved on this browser.</p><button className="cancel" onClick={()=>setDark(!dark)}>{dark?'Switch to light mode':'Switch to dark mode'}</button></section><section className="panel"><h3>Account session</h3><button className="cancel" onClick={confirmLogout}>Logout</button></section></div>;
}

function Dashboard({user,logout,onProfile}) {
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState("Overview");
  const [collapsed,setCollapsed]=useState(false);
  const [toast,setToast]=useState("");
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(""),3500);return ()=>clearTimeout(timer);},[toast]);
  const [dark, setDark] = useState(()=>localStorage.getItem(`spendwise_theme_${user.id}`)==="dark");
  useEffect(()=>{localStorage.setItem(`spendwise_theme_${user.id}`,dark?"dark":"light");},[dark,user.id]);
  const confirmLogout=()=>{if(window.confirm("Log out of SpendWise?"))logout();};
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [budgets, setBudgets] = useState([]);
  const [budgetForm, setBudgetForm] = useState(null);
  const [budgetBusy, setBudgetBusy] = useState(false);
  async function saveBudget(e) {
    e.preventDefault();
    setBudgetBusy(true); setError("");
    try {
      await request(budgetForm.id == null ? "/budgets" : `/budgets/${budgetForm.id}`, {
        method: budgetForm.id == null ? "POST" : "PUT",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({category_id: Number(budgetForm.category_id), amount: Number(budgetForm.amount), month: budgetForm.month})
      });
      setBudgetForm(null);
      await loadData(); setToast("Budget saved successfully");
    } catch(e) { setError(e.message); setToast(e.message); }
    finally { setBudgetBusy(false); }
  }
  async function removeBudget(id) {
    if (!window.confirm("Delete this budget?")) return;
    try { setError(""); await request(`/budgets/${id}`, {method:"DELETE"}); await loadData(); }
    catch(e) { setError(e.message); }
  }
  const [goals, setGoals] = useState([]);
  const [goalForm, setGoalForm] = useState(null);
  const [goalBusy, setGoalBusy] = useState(false);
  async function saveGoal(e) {
    e.preventDefault(); setGoalBusy(true); setError("");
    try {
      const g = goalForm;
      await request(g.mode === "contribute" ? `/savings/${g.id}/contribute` : g.id == null ? "/savings" : `/savings/${g.id}`, {
        method: g.mode === "contribute" || g.id == null ? "POST" : "PUT",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify(g.mode === "contribute" ? {amount:Number(g.amount)} : {goal_name:g.goal_name,target_amount:Number(g.target_amount),saved_amount:Number(g.saved_amount)})
      });
      setGoalForm(null); await loadData(); setToast("Savings updated successfully");
    } catch(e) { setError(e.message); setToast(e.message); }
    finally { setGoalBusy(false); }
  }
  async function removeGoal(id) {
    if (!window.confirm("Delete this savings goal?")) return;
    try { setError(""); await request(`/savings/${id}`, {method:"DELETE"}); await loadData(); }
    catch(e) { setError(e.message); }
  }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function loadData() {
    const [rows, cats, budgetRows, goalRows] = await Promise.all(
      ["/transactions", "/categories", "/budgets", "/savings"].map(path => request(path))
    );
    setTransactions(rows.map(t => ({ ...t, id: t.transaction_id, date: t.transaction_date })));
    setCategories(cats);
    setBudgets(budgetRows);
    setGoals(goalRows);
  }
  useEffect(() => {
    loadData().catch(e => setError(e.message));
  }, []);

  const income = transactions
    .filter(t => t.type === "income")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const expenses = transactions
    .filter(t => t.type === "expense")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const spending = Object.entries(
    transactions.filter(t => t.type === "expense")
      .reduce((result, t) => {
        result[t.category] =
          (result[t.category] || 0) + Number(t.amount);
        return result;
      }, {})
  );

  const menu = [
    ["Overview", LayoutDashboard],
    ["Transactions", ArrowLeftRight],
    ["Budgets", Wallet],
    ["Savings", Target],
    ["Analytics", ChartPie],
    ["Settings", Settings]
  ];

  async function addTransaction(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const category = categories.find(c => c.name === form.category);
      if (!category) throw new Error("Select a valid category");
      await request(editing === null ? "/transactions" : `/transactions/${editing}`, {
        method: editing === null ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: form.title, amount: Number(form.amount),
          type: form.type, category_id: category.category_id, transaction_date: form.date })
      });
      setShowForm(false);
      setEditing(null);
      setForm(emptyForm());
      await loadData(); setToast("Transaction saved successfully");
    } catch (e) { setError(e.message); setToast(e.message); }
    finally { setBusy(false); }
  }
  async function deleteTransaction(id) {
    if (!window.confirm("Delete this transaction?")) return;
    try {
      await request(`/transactions/${id}`, { method: "DELETE" });
      await loadData();
    } catch (e) { setError(e.message); }
  }

  const filtered = transactions.filter(t =>
    (t.title + " " + t.category)
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className={`app ${dark ? "dark" : ""} ${collapsed ? "collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon"><Wallet /></div>
          <div>SpendWise<span>.</span>
            <small>MAKE MONEY MINDFUL</small>
          </div>
        </div>

        <button className="collapse-btn" onClick={()=>setCollapsed(!collapsed)} aria-label="Toggle sidebar">{collapsed?"»":"« Collapse"}</button><p className="menu-label">WORKSPACE</p>

        <nav>
          {menu.map(([name, Icon]) => (
            <button
              key={name} title={name}
              className={page === name ? "nav active" : "nav"}
              onClick={() => setPage(name)}
            >
              <Icon size={19} /> <span>{name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <Sparkles size={24} />
          <h3>Small steps.<br />Big dreams.</h3>
          <p>Build a better financial future, one day at a time.</p>
        </div>
      </aside>

      <main className="main" data-page={page}>
        <header>
          <div>
            <p className="eyebrow">YOUR PERSONAL FINANCE SPACE</p>
            <h2>{page}</h2>
          </div>
          <div className="header-actions">
            <button className="icon-btn"
              aria-label="Toggle theme"
              onClick={() => setDark(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="icon-btn"
              aria-label="Notifications"
              onClick={() => setToast("You’re all caught up!")}>
              <Bell />
            </button>
            <div className="avatar" title={user.name}>{user.name.charAt(0).toUpperCase()}</div><button className="cancel" onClick={confirmLogout}>Logout</button>
          </div>
        </header>

        <section className="welcome">
          <div>
            <p className="eyebrow">FINANCIAL WELLNESS ✦</p>
            <h1>{page === "Overview" ? `Hello, ${user.name.split(" ")[0]}` : ({Transactions:"Your money movements",Budgets:"Plan with purpose",Savings:"Make dreams happen",Analytics:"See the bigger picture",Settings:"Make it yours"})[page]} <span className="wave">✦</span></h1>
            <p>Track your spending, grow your savings and live mindfully.</p>
          </div>
          <button className="primary"
            onClick={() => { setEditing(null); setForm(emptyForm()); setShowForm(true); }}>
            <Plus size={19} /> Add transaction
          </button>
        </section>

        {error && <p role="alert">{error} <button onClick={() => { setError(""); loadData().catch(e => setError(e.message)); }}>Retry</button></p>}
        {page === "Overview" && (
          <>
            <div className="stats">
              <div className="balance stat">
                <div className="stat-top">
                  <span>Total balance</span>
                  <CreditCard />
                </div>
                <h1><Counter value={income-expenses}/></h1>
                <p className="wallet-caption">PERSONAL WALLET · INR</p><div className="wallet-bottom"><span>{user.name}</span><span>✦ SpendWise</span></div>
                <div className="decoration"></div>
              </div>

              <div className="stat">
                <div className="stat-top">
                  <span>Total income</span>
                  <div className="green icon-tile">
                    <ArrowDownLeft />
                  </div>
                </div>
                <h2><Counter value={income}/></h2>
                <p>Money coming in</p>
              </div>

              <div className="stat">
                <div className="stat-top">
                  <span>Total expenses</span>
                  <div className="pink icon-tile">
                    <ArrowUpRight />
                  </div>
                </div>
                <h2><Counter value={expenses}/></h2>
                <p>Money going out</p>
              </div>
            </div>

            <section className="insights"><div><Sparkles size={19}/> <strong>Money insights</strong></div><div><small>Net savings rate</small><b>{income>0?((income-expenses)/income*100).toFixed(1)+'%':'N/A'}</b></div><div><small>Top expense category</small><b>{[...spending].sort((a,b)=>b[1]-a[1])[0]?.[0]||'No expenses yet'}</b></div><div><small>Transactions recorded</small><b>{transactions.length}</b></div></section>
            <div className="analytics-grid">
              <section className="panel">
                <p className="eyebrow">YOUR SPENDING HABITS</p>
                <h3>Spending overview</h3>
                <div className="donut-layout">
  <div
    className="donut-chart"
    style={{
      background: expenses
        ? `conic-gradient(${spending.map(([name, value], i) => {
            const colors = [
              "#7952c5", "#bba1e7", "#47306e",
              "#d6bff5", "#a283d8"
            ];
            const start = spending.slice(0, i)
              .reduce((sum, item) => sum + item[1], 0)
              / expenses * 100;
            const end = start + value / expenses * 100;

            return `${colors[i % colors.length]} ${start}% ${end}%`;
          }).join(",")})`
        : "#eee7f8"
    }}
  >
    <div className="donut-center">
      <small>Total spending</small>
      <h2>{money(expenses)}</h2>
    </div>
  </div>

  <div className="chart-legend">
    {spending.map(([name, value], i) => (
      <div className="legend-row" key={name}>
        <span
          className="legend-dot"
          style={{
            background: [
              "#7952c5", "#bba1e7", "#47306e",
              "#d6bff5", "#a283d8"
            ][i % 5]
          }}
        />
        <span>{name}</span>
        <strong>{money(value)}</strong>
      </div>
    ))}
  </div>
</div>
                  </section>

              <section className="panel">
                <p className="eyebrow">DREAM BIG</p>
                <h3>Savings goals</h3>
                {!goals.length && <p>No savings goals yet.</p>}
                {goals.map(g => ["🎯", g.goal_name, Number(g.saved_amount), Number(g.target_amount)]).map(([emoji, name, saved, target]) => (
                  <div className="goal" key={name}>
                    <div className="goal-title">
                      <span>{emoji} {name}</span>
                      <strong>{Math.round((target > 0 ? saved / target * 100 : 0))}%</strong>
                    </div>
                    <Ring percent={Math.round(target>0?saved/target*100:0)}/>
                    <small>{money(saved)} of {money(target)}</small>
                  </div>
                ))}
              </section>
            </div>
          </>
        )}

        {(page === "Overview" || page === "Transactions") && (
          <section className="panel">
            <div className="section-heading">
              <div>
                <p className="eyebrow">STAY IN CONTROL</p>
                <h3>Recent transactions</h3>
              </div>
              <div className="search">
                <Search size={17} />
                <input placeholder="Search transactions..."
                  value={search}
                  onChange={e => setSearch(e.target.value)} />
              </div>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Transaction</th>
                    <th>Category</th>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {!filtered.length && <tr><td colSpan={5}>No transactions found.</td></tr>}
                  {filtered.map(t => (
                    <tr key={t.id}>
                      <td><div className="transaction-name"><span className={`tx-icon ${t.type}`}>{categoryIcons[t.category] || "✦"}</span><strong>{t.title}</strong></div></td>
                      <td><span className="tag">{t.category}</span></td>
                      <td>{t.date}</td>
                      <td className={t.type === "income" ? "positive" : "negative"}>
                        {t.type === "income" ? "+" : "-"}{money(t.amount)}
                      </td>
                      <td>
                        <button className="delete" onClick={() => {
                          setEditing(t.id);
                          setForm({ title: t.title, amount: t.amount, category: t.category, type: t.type, date: t.date });
                          setShowForm(true);
                        }}>Edit</button>
                        <button className="delete" onClick={() => deleteTransaction(t.id)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {page === "Budgets" && <section className="panel">
          <div className="section-heading"><div><p className="eyebrow">PLAN YOUR SPENDING</p><h3>Monthly budgets</h3></div>
          <button className="primary" disabled={!categories.length} onClick={() => setBudgetForm({id:null, category_id:categories[0]?.category_id || "", amount:"", month:emptyForm().date.slice(0,7)})}><Plus size={18}/> Add budget</button></div>
          {!budgets.length && <p>No budgets yet. Create your first monthly budget.</p>}
          {budgets.map(b => {
            const limit = Number(b.amount), spent = Number(b.spent || 0);
            const percent = limit > 0 ? Math.round(spent / limit * 100) : 0;
            return <div className="goal" key={b.budget_id} style={{padding:18, marginTop:16, border:"1px solid var(--line, #ddd)", borderRadius:16}}>
              <div className="goal-title"><strong>{b.category} · {String(b.month).slice(0,7)}</strong><strong>{percent}%</strong></div>
              <div className="progress"><div style={{width:`${Math.min(100,percent)}%`, background:spent>limit ? "#d64c68" : undefined}}/></div>
              <p>{money(spent)} spent of {money(limit)}</p>
              <p className={spent>limit ? "negative" : "positive"}>{spent>limit ? `Budget exceeded by ${money(spent-limit)}` : `${money(limit-spent)} remaining`}</p>
              <button className="delete" onClick={() => setBudgetForm({id:b.budget_id, category_id:b.category_id, amount:b.amount, month:String(b.month).slice(0,7)})}>Edit</button>{" "}
              <button className="delete" onClick={() => removeBudget(b.budget_id)}>Delete</button>
            </div>;
          })}
        </section>}
        {page === "Savings" && <section className="panel">
          <div className="section-heading"><div><p className="eyebrow">DREAM BIG</p><h3>Savings goals</h3></div>
          <button className="primary" onClick={()=>setGoalForm({id:null,goal_name:"",target_amount:"",saved_amount:0})}><Plus size={18}/> Add goal</button></div>
          {!goals.length && <p>No savings goals yet. Create your first goal.</p>}
          {goals.map(g => {
            const saved=Number(g.saved_amount), target=Number(g.target_amount), percent=target>0?Math.round(saved/target*100):0;
            return <div className="goal" key={g.goal_id} style={{padding:18,marginTop:16,border:"1px solid var(--line, #ddd)",borderRadius:16}}>
              <div className="goal-title"><strong>🎯 {g.goal_name}</strong><strong>{percent}%</strong></div>
              <Ring percent={percent}/>
              <p>{money(saved)} of {money(target)}</p>
              <p className="positive">{saved>=target?"Goal achieved!":`${money(target-saved)} remaining`}</p>
              <button className="primary" onClick={()=>setGoalForm({id:g.goal_id,mode:"contribute",amount:"",goal_name:g.goal_name})}><Plus size={16}/> Add savings</button>{" "}
              <button className="delete" onClick={()=>setGoalForm({id:g.goal_id,goal_name:g.goal_name,target_amount:g.target_amount,saved_amount:g.saved_amount})}>Edit</button>{" "}
              <button className="delete" onClick={()=>removeGoal(g.goal_id)}>Delete</button>
            </div>;
          })}
        </section>}
        {page === "Analytics" && <Analytics transactions={transactions} />}
        {page === "Settings" && <ProfileSettings user={user} onProfile={onProfile} logout={logout} confirmLogout={confirmLogout} dark={dark} setDark={setDark}/>}

        {toast && <div className="toast" role="status"><Sparkles size={18}/>{toast}<button onClick={()=>setToast("")} aria-label="Dismiss">×</button></div>}<footer>SpendWise © 2026 · Designed for a mindful financial life.</footer>
      </main>

      {goalForm && <div className="overlay"><form className="modal" onSubmit={saveGoal}>
        <h2>{goalForm.mode === "contribute" ? "Add savings" : goalForm.id == null ? "Add goal" : "Edit goal"}</h2>
        {goalForm.mode === "contribute" ? <>
          <p>{goalForm.goal_name}</p><label>Amount to add (₹)</label>
          <input required type="number" min="0.01" max="99999999.99" step="0.01" value={goalForm.amount} onChange={e=>setGoalForm({...goalForm,amount:e.target.value})}/>
        </> : <>
          <label>Goal name</label><input required maxLength={100} value={goalForm.goal_name} onChange={e=>setGoalForm({...goalForm,goal_name:e.target.value})}/>
          <label>Target amount (₹)</label><input required type="number" min="0.01" max="99999999.99" step="0.01" value={goalForm.target_amount} onChange={e=>setGoalForm({...goalForm,target_amount:e.target.value})}/>
          <label>Already saved (₹)</label><input required type="number" min="0" max="99999999.99" step="0.01" value={goalForm.saved_amount} onChange={e=>setGoalForm({...goalForm,saved_amount:e.target.value})}/>
        </>}
        <button className="primary" type="submit" disabled={goalBusy}>{goalBusy?"Saving...":"Save"}</button>
        <button className="cancel" type="button" disabled={goalBusy} onClick={()=>setGoalForm(null)}>Cancel</button>
      </form></div>}
      {budgetForm && <div className="overlay"><form className="modal" onSubmit={saveBudget}>
        <h2>{budgetForm.id == null ? "Add budget" : "Edit budget"}</h2>
        <label>Category</label><select required value={budgetForm.category_id} onChange={e=>setBudgetForm({...budgetForm,category_id:e.target.value})}>{categories.map(c=><option key={c.category_id} value={c.category_id}>{c.name}</option>)}</select>
        <label>Monthly limit (₹)</label><input required type="number" min="0.01" max="99999999.99" step="0.01" value={budgetForm.amount} onChange={e=>setBudgetForm({...budgetForm,amount:e.target.value})}/>
        <label>Month</label><input required type="month" value={budgetForm.month} onChange={e=>setBudgetForm({...budgetForm,month:e.target.value})}/>
        <button className="primary" disabled={budgetBusy} type="submit">{budgetBusy ? "Saving..." : "Save budget"}</button>
        <button className="cancel" disabled={budgetBusy} type="button" onClick={()=>setBudgetForm(null)}>Cancel</button>
      </form></div>}
      {showForm && (
        <div className="overlay">
          <form className="modal" onSubmit={addTransaction}>
            <h2>{editing === null ? "Add transaction" : "Edit transaction"}</h2>
            <label>Transaction name</label>
            <input required maxLength={100} placeholder="e.g. Grocery shopping"
              value={form.title}
              onChange={e => setForm({ ...form, title: e.target.value })} />

            <label>Amount (₹)</label>
            <input required type="number" min="0.01" step="0.01"
              value={form.amount}
              onChange={e => setForm({ ...form, amount: e.target.value })} />

            <label>Type</label>
            <select value={form.type}
              onChange={e => setForm({ ...form, type: e.target.value })}>
              <option value="expense">Expense</option>
              <option value="income">Income</option>
            </select>

            <label>Category</label>
            <select value={form.category}
              onChange={e => setForm({ ...form, category: e.target.value })}>
              {(categories.length
                ? categories.map(c => c.name)
                : ["Food", "Shopping", "Travel", "Education",
                   "Entertainment", "Health", "Bills",
                   "Salary", "Allowance", "Others"]
              ).map(c => <option key={c}>{c}</option>)}
            </select>

            <label>Date</label>
            <input required type="date" value={form.date}
              onChange={e => setForm({ ...form, date: e.target.value })} />

            <button className="primary" type="submit" disabled={busy}>{busy ? "Saving..." : "Save transaction"}</button>
            <button className="cancel" type="button"
              onClick={() => setShowForm(false)}>Cancel</button>
          </form>
        </div>
      )}
    </div>
  );
}

export default App;