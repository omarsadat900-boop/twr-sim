// TWR SİM accounts: kept in memory for fast checks and written through to storage.
// Storage = Postgres when DATABASE_URL is set (needed on Render: its free disk is wiped at every restart),
// otherwise a local JSON file (data/accounts.json, for running on your own computer).
'use strict';
const fs=require('fs'), path=require('path'), crypto=require('crypto');

const users=new Map();            // email -> {email, first, last, salt, hash, status:'pending'|'active', owner, created}
let pool=null;
const FILE=path.join(__dirname,'data','accounts.json');

async function load(){
  if(process.env.DATABASE_URL){
    const {Pool}=require('pg');
    pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL)?false:{rejectUnauthorized:false},max:3});
    await pool.query('CREATE TABLE IF NOT EXISTS twr_accounts (email TEXT PRIMARY KEY, data JSONB NOT NULL)');
    const r=await pool.query('SELECT data FROM twr_accounts');
    r.rows.forEach(x=>users.set(x.data.email,x.data));
    console.log('accounts: postgres,',users.size,'account(s)');
  } else {
    try{ JSON.parse(fs.readFileSync(FILE,'utf8')).forEach(u=>users.set(u.email,u)); }catch(e){}
    console.log('accounts: local file,',users.size,'account(s)'+(process.env.RENDER?' — WARNING: set DATABASE_URL, Render wipes this file on restart':''));
  }
}
function saveFile(){ try{ fs.mkdirSync(path.dirname(FILE),{recursive:true}); fs.writeFileSync(FILE,JSON.stringify([...users.values()],null,1)); }catch(e){ console.log('accounts file:',e.message); } }
async function put(u){ users.set(u.email,u);
  if(pool) await pool.query('INSERT INTO twr_accounts(email,data) VALUES($1,$2) ON CONFLICT(email) DO UPDATE SET data=EXCLUDED.data',[u.email,u]); else saveFile(); }
async function del(email){ users.delete(email);
  if(pool) await pool.query('DELETE FROM twr_accounts WHERE email=$1',[email]); else saveFile(); }

// passwords: scrypt with a per-account salt; only the hash is stored
const hashPw=(pw,salt)=>new Promise((ok,no)=>crypto.scrypt(pw,salt,64,{N:16384,r:8,p:1},(e,k)=>e?no(e):ok(k.toString('hex'))));
async function setPassword(u,pw){ u.salt=crypto.randomBytes(16).toString('hex'); u.hash=await hashPw(pw,u.salt); }
async function checkPassword(u,pw){ if(!u||!u.hash) return false; const h=await hashPw(pw,u.salt);
  return crypto.timingSafeEqual(Buffer.from(h,'hex'),Buffer.from(u.hash,'hex')); }

// a fixed fake account: an unknown e-mail is checked against it so it costs the same time as a real one
const DUMMY={salt:'00000000000000000000000000000000',hash:'0'.repeat(128)};
const get=email=>users.get(String(email||'').toLowerCase());
const all=()=>[...users.values()];
module.exports={DUMMY,load,get,all,put,del,setPassword,checkPassword};
