// TWR SİM sign-in: accounts (name, e-mail, password) that an owner must approve, a signed session cookie,
// the owner list, and the per-join approval. Sign-in is always on; only NO_SIGNIN=1 (local testing) turns it off.
'use strict';
const crypto=require('crypto');
const ACC=require('./accounts');

const ENABLED=process.env.NO_SIGNIN!=='1'||!!process.env.RENDER;
const OWNERS=new Set((process.env.OWNER_EMAILS||'').split(/[,;\s]+/).map(s=>s.trim().toLowerCase()).filter(Boolean));
const OWNER_CODE=process.env.OWNER_SETUP_CODE||'';          // owners type this once when they create their own account
const CAPTCHA_SITE=process.env.RECAPTCHA_SITE_KEY||'', CAPTCHA_SECRET=process.env.RECAPTCHA_SECRET||'';
// on Render the "I'm not a robot" check is required; without its keys new registrations stay closed
const REG_OPEN=!process.env.RENDER||!!(CAPTCHA_SITE&&CAPTCHA_SECRET);
// Without SESSION_SECRET a new key is made at every start, so people sign in again after the server restarts or wakes.
const SECRET=process.env.SESSION_SECRET||crypto.randomBytes(32).toString('hex');
if(process.env.RENDER&&String(process.env.SESSION_SECRET||'').length<32) console.log('WARNING: SESSION_SECRET is missing or short (use 32+ random characters)');
const COOKIE='twr_s', SESSION_DAYS=30;
const GRANT_LOAD_MS=2*60*1000;    // time an approved guest has to open the page
const GRANT_GRACE_MS=60*1000;     // a dropped connection may come back within this time without a new approval
const REQUEST_MS=3*60*1000;       // an unanswered request is dropped after this

const isOwner=email=>!!email&&OWNERS.has(String(email).toLowerCase());
// Owner rank follows the order in OWNER_EMAILS: 1 = head owner (first address), 2 = second owner, 0 = not an owner.
// A higher owner can manage a lower one; a lower owner can't touch a higher one, and deleting an active account
// needs the head owner (a second owner's delete becomes a request on the head owner's screen).
const OWNER_LIST=[...OWNERS];
const ownerRank=email=>OWNER_LIST.indexOf(String(email||'').toLowerCase())+1;
// Who goes in without asking: the head owner everywhere; a second owner only as ATC.
// The pilot (instructor) position always needs the head owner's live approval, for everyone else.
const freeEntry=(s,role)=>!!s&&!!s.owner&&(role!=='pilot'||s.rank===1);
// Who may answer a join request: pilot requests only the head owner, ATC requests any owner.
const canAnswer=(s,role)=>!!s&&!!s.owner&&(role!=='pilot'||s.rank===1);
const b64u=b=>Buffer.from(b).toString('base64url');
const fullName=u=>(u.first+' '+u.last).trim();

// ---------- session cookie ----------
function sign(s){ return crypto.createHmac('sha256',SECRET).update(s).digest('base64url'); }
function makeCookie(user,secure){
  const body=b64u(JSON.stringify({e:user.email,x:Date.now()+SESSION_DAYS*864e5}));
  return `${COOKIE}=${body}.${sign(body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS*86400}${secure?'; Secure':''}`;
}
const clearCookie=secure=>`${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure?'; Secure':''}`;
// A session counts only while its account exists and is approved, so deleting an account locks it out at once.
function session(req){
  const raw=(req.headers.cookie||'').split(/;\s*/).find(p=>p.startsWith(COOKIE+'='));
  if(!raw) return null;
  const [body,sig]=raw.slice(COOKIE.length+1).split('.');
  if(!body||!sig) return null;
  const want=sign(body);
  if(want.length!==sig.length||!crypto.timingSafeEqual(Buffer.from(want),Buffer.from(sig))) return null;
  try{ const s=JSON.parse(Buffer.from(body,'base64url').toString()); if(!s.e||s.x<Date.now()) return null;
    const u=ACC.get(s.e); if(!u||u.status!=='active') return null;
    return {email:u.email,name:fullName(u),owner:isOwner(u.email),rank:ownerRank(u.email)}; }catch(e){ return null; }
}
const isSecure=req=>!!req.socket.encrypted||String(req.headers['x-forwarded-proto']||'').split(',')[0]==='https';
// Render sits behind Cloudflare, which overwrites CF-Connecting-IP / True-Client-IP with the real visitor address.
// X-Forwarded-For can be typed by the visitor, so it is only the last resort.
const clientIp=req=>{ const h=req.headers;
  return String(h['cf-connecting-ip']||h['true-client-ip']||String(h['x-forwarded-for']||'').split(',')[0]||req.socket.remoteAddress||'').trim().slice(0,64); };

// ---------- brute-force brake ----------
// limited(key,max,ms): true when `key` already used `max` tries in the last `ms`. hit(key) counts a try.
// Login counts only wrong passwords: 10 per IP and 10 per e-mail per 15 min, and 300 site-wide per 15 min.
const tries=new Map();
const recent=(key,ms)=>{ const now=Date.now(), t=(tries.get(key)||[]).filter(x=>now-x<ms); if(t.length) tries.set(key,t); else tries.delete(key); return t; };
const limited=(key,max,ms)=>recent(key,ms).length>=max;
function hit(key){ const t=tries.get(key)||[]; t.push(Date.now()); tries.set(key,t); if(tries.size>50000) tries.clear(); }
function tooMany(key,max=10,ms=15*60e3){ if(limited(key,max,ms)) return true; hit(key); return false; }
setInterval(()=>{ const now=Date.now(); tries.forEach((t,k)=>{ if(!t.length||now-t[t.length-1]>60*60e3) tries.delete(k); }); },10*60e3).unref();
const sameText=(a,b)=>{ const x=crypto.createHash('sha256').update(String(a)).digest(), y=crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x,y); };

// ---------- "I'm not a robot" (Google reCAPTCHA v2) ----------
async function captchaOk(token,ip){
  if(!CAPTCHA_SECRET) return !process.env.RENDER;                  // local test without keys
  if(!token) return false;
  try{ const r=await fetch('https://www.google.com/recaptcha/api/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({secret:CAPTCHA_SECRET,response:String(token),remoteip:ip})});
    const j=await r.json(); return !!j.success; }catch(e){ console.log('captcha check failed:',e.message); return false; }
}

// ---------- register / sign in ----------
const EMAIL_RE=/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const clean=(v,n)=>String(v||'').replace(/\s+/g,' ').trim().slice(0,n);
// returns {ok, status} or {error}
async function register(b,ip){
  if(!REG_OPEN) return {error:'closed'};
  if(tooMany('reg:'+ip)) return {error:'slow'};
  const first=clean(b.first,30), last=clean(b.last,30), email=clean(b.email,120).toLowerCase(), pw=String(b.password||'');
  if(!first||!last) return {error:'name'};
  if(!EMAIL_RE.test(email)) return {error:'email'};
  if(pw.length<8||pw.length>200) return {error:'password'};
  const owner=isOwner(email);
  // the robot check comes first, so the owner setup code can't be guessed by a script
  if(!(await captchaOk(b.captcha,ip))) return {error:'captcha'};
  if(owner){ if(!b.ownerCode) return {error:'needownercode'};
    if(tooMany('ocode:'+email,5,60*60e3)||tooMany('ocode',20,60*60e3)) return {error:'slow'};
    if(!OWNER_CODE||!sameText(b.ownerCode,OWNER_CODE)) return {error:'ownercode'}; }
  const old=ACC.get(email);
  if(old&&!(owner&&old.status!=='active')) return {error:old.status==='pending'?'pending':'exists'};
  const u={email,first,last,status:owner?'active':'pending',created:Date.now()};
  await ACC.setPassword(u,pw); await ACC.put(u);
  if(!owner) toOwners({t:'reg',user:pub(u)});
  pushAccounts();
  return {ok:true,status:u.status};
}
async function login(b,ip){
  const email=clean(b.email,120).toLowerCase(), W=15*60e3;
  if(limited('login:'+ip,10,W)||limited('login:'+email,10,W)||limited('login',300,W)) return {error:'slow'};
  const u=ACC.get(email);
  // an unknown e-mail takes as long as a wrong password, so timing doesn't tell which e-mails have accounts
  const good=await ACC.checkPassword(u||ACC.DUMMY,String(b.password||'').slice(0,200))&&!!u;
  if(!good){ hit('login:'+ip); hit('login:'+email); hit('login'); return {error:'wrong'}; }
  if(u.status!=='active') return {error:'pending'};
  return {ok:true,user:{email:u.email,name:fullName(u),owner:isOwner(u.email),rank:ownerRank(u.email)}};
}
const pub=u=>({email:u.email,name:fullName(u),status:u.status,owner:isOwner(u.email),rank:ownerRank(u.email),created:u.created,req:u.req?{op:u.req.op,by:u.req.by}:null});
const accountList=()=>ACC.all().map(pub).sort((a,b)=>(a.status===b.status?0:a.status==='pending'?-1:1)||b.created-a.created);
function pushAccounts(){ toOwners({t:'accounts',list:accountList()}); }
// owner decisions on accounts: approve a pending one, or delete one (which also ends its sessions)
// Owner decisions on accounts: open a pending one, turn it down, or delete an active one (which also ends its sessions).
// The head owner acts at once. A second owner's account decision becomes a request that the head owner approves or declines.
async function accountOp(m,by){
  const u=ACC.get(m.email); if(!u||isOwner(u.email)) return;
  const head=ownerRank(by.email)===1;
  if(m.op==='approve'||m.op==='delete'){
    const op=m.op==='approve'?'approve':u.status==='pending'?'reject':'delete';
    if(op==='approve'&&u.status!=='pending') return;
    if(head) await doAccount(u,op,by);
    else if(!u.req){ u.req={op,by:by.name,byEmail:by.email,at:Date.now()}; await ACC.put(u); toHead({t:'acctreq',user:pub(u)}); }
  }
  if(m.op==='reqanswer'&&head&&u.req){ const r=u.req;
    if(m.ok) await doAccount(u,r.op,by);
    else { delete u.req; await ACC.put(u); toOwners({t:'acctreqdone',email:u.email,ok:false,op:r.op,by:by.name}); } }
  pushAccounts();
}
async function doAccount(u,op,by){
  const r=u.req; delete u.req;
  if(op==='approve'){ u.status='active'; u.approvedBy=by.email; await ACC.put(u); toOwners({t:'regdone',email:u.email,ok:true,by:by.name}); }
  if(op==='reject'){ await ACC.del(u.email); toOwners({t:'regdone',email:u.email,ok:false,by:by.name}); }
  if(op==='delete') await removeAccount(u);
  if(r) toOwners({t:'acctreqdone',email:u.email,ok:true,op:r.op,by:by.name});
}
async function removeAccount(u){ await ACC.del(u.email); revoke(u.email); kickAccount(u.email); }
const toHead=m=>gates.forEach(g=>{ if(g.s.owner&&g.s.rank===1) gsend(g,m); });
let kickAccount=()=>{};

// ---------- approvals ----------
// grants: email -> {role, conns, exp, perm}. A guest's grant lasts while they are connected, plus a short grace after.
// perm = {talk, control}: talk = may use PTT/phone; control = (pilot) may change traffic and weather, otherwise watch only.
// The last permissions an owner gave someone are remembered (until the server restarts) and offered again next time.
const grants=new Map(), remembered=new Map();
const normPerm=p=>({talk:!!(p&&p.talk===true),control:!(p&&p.control===false)});
// a newcomer can't talk until an owner ticks "Konuşabilir" (on the approval card or in the panel)
const lastPerm=email=>remembered.get(email)||{talk:false,control:true};
// a second owner talks and controls unless the head owner turned it off
const ownerPerm=email=>remembered.get(email)||{talk:true,control:true};
function permOf(email){ const g=grants.get(email); return g?g.perm:lastPerm(email); }
function setPerm(email,patch){
  const p={...(isOwner(email)?ownerPerm(email):permOf(email)),...patch}; remembered.set(email,p);
  const g=grants.get(email); if(g) g.perm=p;
  gates.forEach(x=>{ if(x.s.email===email&&!x.s.owner) gsend(x,{t:'perm',perm:p}); });
  return p; }
function grantOk(email,role){
  const g=grants.get(email);
  if(!g) return false;
  if(g.role!==role||(g.conns<=0&&Date.now()>g.exp)){ if(g.conns<=0&&Date.now()>g.exp) grants.delete(email); return false; }
  return true;
}
function grantUse(email){ const g=grants.get(email); if(g) g.conns++; return g; }
function grantDrop(email){ const g=grants.get(email); if(!g) return; g.conns=Math.max(0,g.conns-1); if(!g.conns) g.exp=Date.now()+GRANT_GRACE_MS; }

// gates: the /gate socket on every signed-in page. Owners get the approve/deny cards there; guests ask and wait there.
const gates=new Set(), requests=new Map(); let nextReq=1, ownerInGame=()=>false, onOwnerMsg=()=>{}, people=()=>[];
const gsend=(g,m)=>{ try{ g.ws.readyState===1&&g.ws.send(JSON.stringify(m)); }catch(e){} };
const ownerGates=()=>[...gates].filter(g=>g.s.owner);
// someone who can answer a request for this role is online (on any page, or in the game)
const approverOnline=role=>role==='pilot'?[...gates].some(g=>g.s.owner&&g.s.rank===1)||ownerInGame(1):ownerGates().length>0||ownerInGame();
const toOwners=m=>ownerGates().forEach(g=>gsend(g,m));
const toApprovers=(role,m)=>gates.forEach(g=>{ if(canAnswer(g.s,role)) gsend(g,m); });
const headName=()=>{ const u=ACC.get(OWNER_LIST[0]); return u?fullName(u):''; };
function closeRequest(r,guestMsg,ownerMsg){
  if(!requests.has(r.id)) return;
  requests.delete(r.id); clearTimeout(r.timer);
  if(guestMsg) gsend(r.gate,guestMsg);
  toApprovers(r.role,{t:'askdone',rid:r.id,...ownerMsg});
}
function gateConnection(ws,s){
  const g={ws,s}; gates.add(g);
  gsend(g,{t:'hi',owner:s.owner,rank:s.rank||0,name:s.name});
  if(s.owner){ requests.forEach(r=>{ if(canAnswer(s,r.role)) gsend(g,{t:'ask',rid:r.id,name:r.name,email:r.email,role:r.role,perm:lastPerm(r.email)}); }); gsend(g,{t:'people',list:people()});
    gsend(g,{t:'accounts',list:accountList()}); ACC.all().filter(u=>u.status==='pending').forEach(u=>gsend(g,{t:'reg',user:pub(u)}));
    if(s.rank===1) ACC.all().filter(u=>u.req).forEach(u=>gsend(g,{t:'acctreq',user:pub(u)})); }
  if(!s.owner&&grants.has(s.email)) gsend(g,{t:'perm',perm:grants.get(s.email).perm});
  ws.on('message',raw=>{
    let m; try{ m=JSON.parse(raw); }catch(e){ return; }
    if(m.t==='request'){
      const role=m.role==='pilot'?'pilot':'atc';
      if(tooMany('ask:'+s.email,6,60e3)){ gsend(g,{t:'denied',by:''}); return; }   // no flooding the owners with cards
      if(freeEntry(s,role)){ gsend(g,{t:'granted',role,by:s.name}); return; }
      requests.forEach(r=>{ if(r.gate===g) closeRequest(r,null,{why:'cancel'}); });
      if(!approverOnline(role)){ gsend(g,{t:'noowner',role,head:role==='pilot'?headName():''}); return; }
      const r={id:String(nextReq++),gate:g,email:s.email,name:s.name,role};
      r.timer=setTimeout(()=>closeRequest(r,{t:'timeout'},{why:'timeout'}),REQUEST_MS);
      requests.set(r.id,r);
      toApprovers(role,{t:'ask',rid:r.id,name:r.name,email:r.email,role,perm:lastPerm(r.email)});
      gsend(g,{t:'waiting',role,head:role==='pilot'?headName():''});
    }
    if(m.t==='cancel') requests.forEach(r=>{ if(r.gate===g) closeRequest(r,null,{why:'cancel'}); });
    if(m.t==='answer'&&s.owner){
      const r=requests.get(String(m.rid)); if(!r||!canAnswer(s,r.role)) return;
      if(m.ok){ const perm=normPerm(m.perm); remembered.set(r.email,perm);
        grants.set(r.email,{role:r.role,conns:0,exp:Date.now()+GRANT_LOAD_MS,perm}); closeRequest(r,{t:'granted',role:r.role,by:s.name},{ok:true,by:s.name}); }
      else closeRequest(r,{t:'denied',by:s.name},{ok:false,by:s.name});
    }
    if(m.t==='admin'&&s.owner) onOwnerMsg(m,s);
    if(m.t==='account'&&s.owner) accountOp(m,s).catch(e=>console.log('account op:',e.message));
  });
  ws.on('close',()=>{ gates.delete(g);
    requests.forEach(r=>{ if(r.gate===g) closeRequest(r,null,{why:'cancel'}); });
    setTimeout(()=>requests.forEach(r=>{ if(!approverOnline(r.role)) closeRequest(r,{t:'noowner',role:r.role,head:r.role==='pilot'?headName():''},{why:'noowner'}); }),500); });
}
// End a guest's access (owner kicked them): drop the grant and send their pages back to the start page.
function revoke(email){ grants.delete(email); gates.forEach(g=>{ if(g.s.email===email&&!g.s.owner) gsend(g,{t:'ended'}); }); }

module.exports={ENABLED,freeEntry,ownerRank,ownerPerm,OWNERS,REG_OPEN,CAPTCHA_SITE,isOwner,session,makeCookie,clearCookie,isSecure,clientIp,register,login,load:ACC.load,
  setKickAccount:f=>kickAccount=f,
  grantOk,grantUse,grantDrop,gateConnection,revoke,permOf,setPerm,toOwners,
  setOwnerInGame:f=>ownerInGame=f, setOwnerHandler:f=>onOwnerMsg=f, setPeople:f=>people=f};
