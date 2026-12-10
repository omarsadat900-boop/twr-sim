// TWR SİM multiplayer server: serves the pages, relays state, WebRTC signalling,
// half-duplex floor control for PTT (radio) and telephone, and instructor/admin controls.
'use strict';
const http=require('http'), fs=require('fs'), path=require('path'), zlib=require('zlib'), {WebSocketServer}=require('ws');
const AUTH=require('./auth');
const PORT=process.env.PORT||8080, ADMIN_KEY=process.env.ADMIN_KEY||'';
const PUB=path.join(__dirname,'public');
const TYPES={'.html':'text/html; charset=utf-8','.js':'application/javascript','.json':'application/json','.png':'image/png','.glb':'model/gltf-binary','.txt':'text/plain; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg'};

const json=(res,code,o,h)=>{ res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store',...h}); res.end(JSON.stringify(o)); };
const me=s=>s?{email:s.email,name:s.name,owner:s.owner,rank:s.rank||0}:null;
const pageRole=u=>/pilot/i.test(u)?'pilot':'atc';
function readBody(req,cb){ let b=''; req.on('data',d=>{ b+=d; if(b.length>1e5) req.destroy(); }); req.on('end',()=>{ try{ const o=JSON.parse(b||'{}'); cb(o&&typeof o==='object'&&!Array.isArray(o)?o:{}); }catch(e){ cb({}); } }); }

// ---- security headers on every answer ----
// CSP: scripts only from this site (plus Google's "I'm not a robot"), no framing (stops click-jacking of the owner buttons),
// connections only back to this site. Inline scripts stay allowed because the pages are built that way.
const CSP=["default-src 'self'","script-src 'self' 'unsafe-inline' https://www.google.com https://www.gstatic.com https://www.recaptcha.net",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com","font-src 'self' data: https://fonts.gstatic.com","img-src 'self' data: blob:",
  "media-src 'self' blob: data:","worker-src 'self' blob:","frame-src https://www.google.com https://www.recaptcha.net",
  "frame-ancestors 'none'","base-uri 'self'","form-action 'self'","object-src 'none'"].join('; ');
function secHeaders(req,res){
  res.setHeader('Content-Security-Policy',CSP+"; connect-src 'self' data: blob: "+(AUTH.isSecure(req)?'wss://':'ws://')+String(req.headers.host||'').replace(/[^\w.:\-\[\]]/g,''));
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Permissions-Policy','microphone=(self), camera=(), geolocation=(), payment=(), usb=()');
  res.setHeader('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  if(AUTH.isSecure(req)) res.setHeader('Strict-Transport-Security','max-age=31536000');
}
// a request that changes something (sign-in, register, game socket) must come from this site's own pages
function sameOrigin(req){ const o=req.headers.origin; if(!o) return true;      // browsers always send Origin on these; tools that don't can't carry a victim's cookie
  try{ return new URL(o).host===String(req.headers.host||''); }catch(e){ return false; } }

const GZ=new Map();
const server=http.createServer((req,res)=>{
  secHeaders(req,res);
  if(req.method!=='GET'&&req.method!=='HEAD'&&req.method!=='POST'){ res.writeHead(405); return res.end(); }
  if(req.method==='POST'&&!sameOrigin(req)) return json(res,403,{error:'origin'});
  let u; try{ u=decodeURIComponent((req.url||'/').split('?')[0]); }catch(e){ res.writeHead(400); return res.end(); }
  if(u==='/') u='/index.html';
  if(u==='/health'){ res.writeHead(200); return res.end('ok'); }
  const s=AUTH.ENABLED?AUTH.session(req):null;
  // ---- sign-in API ----
  if(u==='/auth/config') return json(res,200,{enabled:AUTH.ENABLED,regOpen:AUTH.REG_OPEN,captcha:AUTH.CAPTCHA_SITE,me:me(s)});
  if(u==='/auth/register'&&req.method==='POST'&&AUTH.ENABLED)
    return readBody(req,async b=>{ try{ const r=await AUTH.register(b,AUTH.clientIp(req)); json(res,r.ok?200:400,r); }
      catch(e){ console.log('register:',e.message); json(res,500,{error:'server'}); } });
  if(u==='/auth/login'&&req.method==='POST'&&AUTH.ENABLED)
    return readBody(req,async b=>{ try{ const r=await AUTH.login(b,AUTH.clientIp(req));
        if(!r.ok) return json(res,401,r);
        json(res,200,{me:r.user},{'Set-Cookie':AUTH.makeCookie(r.user,AUTH.isSecure(req))}); }
      catch(e){ console.log('login:',e.message); json(res,500,{error:'server'}); } });
  if(u==='/auth/logout'&&req.method==='POST') return json(res,200,{ok:true},{'Set-Cookie':AUTH.clearCookie(AUTH.isSecure(req))});
  const f=path.join(PUB,path.normalize(u).replace(/^(\.\.[\/\\])+/,''));
  if(!f.startsWith(PUB+path.sep)||/[\/\\]\./.test(f.slice(PUB.length))||f.includes('\0')) { res.writeHead(403); return res.end(); }   // nothing outside public/, no hidden files
  // ---- game pages: owners go straight in, everyone else needs an approval for this role ----
  const game=path.extname(f)==='.html'&&path.basename(f)!=='index.html';
  const gated=game&&AUTH.ENABLED;
  if(gated){ const role=pageRole(path.basename(f));
    if(!s||!(AUTH.freeEntry(s,role)||AUTH.grantOk(s.email,role))){ res.writeHead(302,{Location:'/?need='+role,'Cache-Control':'no-store'}); return res.end(); } }
  fs.stat(f,(e,st)=>{ if(e||!st.isFile()){ res.writeHead(404); return res.end('not found'); }
    const ext=path.extname(f), type=TYPES[ext]||'application/octet-stream', tag='"'+st.size.toString(36)+'-'+st.mtimeMs.toString(36)+(gated?'-g':'')+'"';
    if(req.headers['if-none-match']===tag){ res.writeHead(304,{ETag:tag}); return res.end(); }
    // text pages are large (the airport, terrain and surroundings are embedded): send them gzipped, compressed once per file version
    const gz=/gzip/.test(req.headers['accept-encoding']||'')&&/^(text|application\/(javascript|json))/.test(type);
    const send=b=>{ res.writeHead(200,Object.assign({'Content-Type':type,'Cache-Control':'no-cache',ETag:tag},gz?{'Content-Encoding':'gzip',Vary:'Accept-Encoding'}:{})); res.end(b); };
    const key=f+(gated?'#g':''), c=GZ.get(key); if(gz&&c&&c.tag===tag) return send(c.b);
    fs.readFile(f,(e2,b)=>{ if(e2){ res.writeHead(404); return res.end('not found'); }
      // the approval cards and permission panel (owners) and the watch-only lock (guests) come from /gate.js, added to every game page
      if(gated) b=Buffer.from(b.toString().replace(/<\/body>(?![\s\S]*<\/body>)/i,'<script src="/gate.js"></script></body>'));
      if(!gz) return send(b); zlib.gzip(b,{level:6},(e3,z)=>{ if(e3) return send(b); GZ.set(key,{tag,b:z}); send(z); }); }); });
});

// message size caps: the game socket carries the traffic picture (small JSON), the gate socket only short commands
const wss=new WebSocketServer({noServer:true,maxPayload:512*1024}), gss=new WebSocketServer({noServer:true,maxPayload:16*1024});
const MAX_CONN=120, MAX_CONN_PER_ACCOUNT=8;
const connCount=email=>[...clients.values()].filter(c=>c.sess&&c.sess.email===email).length;
server.on('upgrade',(req,sock,head)=>{
  sock.on('error',()=>{});
  const p=(req.url||'').split('?')[0], target=p==='/ws'?wss:p==='/gate'&&AUTH.ENABLED?gss:null;
  const s=AUTH.ENABLED?AUTH.session(req):null;
  // another website can't open a socket with a visitor's cookie: the page must be one of ours
  const no=!target?'404 Not Found':!sameOrigin(req)?'403 Forbidden':(AUTH.ENABLED&&!s)?'401 Unauthorized'
    :(wss.clients.size+gss.clients.size>=MAX_CONN*2||(target===wss&&s&&connCount(s.email)>=MAX_CONN_PER_ACCOUNT))?'503 Service Unavailable':'';
  if(no){ sock.write('HTTP/1.1 '+no+'\r\n\r\n'); return sock.destroy(); }
  target.handleUpgrade(req,sock,head,ws=>target.emit('connection',ws,req,s));
});
// flood brake: a socket that sends more than ~80 messages a second for a few seconds is closed
function flood(ws,perSec){ let tokens=perSec*4, last=Date.now();
  return ()=>{ const now=Date.now(); tokens=Math.min(perSec*4,tokens+(now-last)/1000*perSec); last=now;
    if(--tokens<0){ try{ ws.close(1008,'too many messages'); }catch(e){} return true; } return false; }; }
// a broken frame from a client must never crash the server: socket errors are swallowed and the socket closes
gss.on('connection',(ws,req,s)=>{ ws.on('error',()=>{}); const fl=flood(ws,20); ws.on('message',()=>fl()); AUTH.gateConnection(ws,s); });
const clients=new Map();            // id -> {ws,id,name,role,admin,canTalk,muted}
const floor={radio:null,phone:null};
let lastState={wx:null,traffic:{}}, nextId=1;
const send=(c,m)=>{ try{ c.ws.readyState===1&&c.ws.send(JSON.stringify(m)); }catch(e){} };
const all=(m,except)=>clients.forEach(c=>{ if(c!==except) send(c,m); });
const peerList=()=>[...clients.values()].map(c=>({id:c.id,name:c.name,role:c.role,admin:c.admin,canTalk:c.canTalk,canControl:c.canControl,muted:c.muted}));
// owners' permission panel: same list plus e-mail and owner flag (only sent to owners)
const people=()=>[...clients.values()].map(c=>({id:c.id,name:c.name,role:c.role,canTalk:c.canTalk,canControl:c.canControl,muted:c.muted,
  owner:!!(c.sess&&c.sess.owner),rank:c.sess?c.sess.rank||0:0,email:c.sess?c.sess.email:'',talking:floor.radio===c.id||floor.phone===c.id}));
const pushPeers=()=>{ all({t:'peers',peers:peerList(),floor}); if(AUTH.ENABLED) AUTH.toOwners({t:'people',list:people()}); };
AUTH.setPeople(people);
// Permission changes, from an owner's panel (/gate) or the admin buttons in the game's participant list (/ws).
function adminOp(m,actor){
  const tg=clients.get(String(m.id)); if(!tg) return;
  // an owner can be managed only by a higher owner (head owner over second owner), never by a guest or an equal
  const v=!!m.v, ownerTarget=AUTH.ENABLED&&tg.sess&&tg.sess.owner&&!(actor&&actor.rank&&actor.rank<tg.sess.rank);
  // with sign-in on, talk/control follow the person (all their tabs) and are kept with their approval
  const same=AUTH.ENABLED&&tg.sess?[...clients.values()].filter(x=>x.sess&&x.sess.email===tg.sess.email):[tg];
  if(m.op==='talk'&&!ownerTarget){ same.forEach(x=>{ x.canTalk=v; if(!v) release(x); }); if(AUTH.ENABLED&&tg.sess) AUTH.setPerm(tg.sess.email,{talk:v}); }
  if(m.op==='control'&&!ownerTarget){ same.forEach(x=>{ x.canControl=v; if(!v){ delete lastState.traffic[x.id]; all({t:'state',from:x.id,state:{traffic:[]}}); } }); if(AUTH.ENABLED&&tg.sess) AUTH.setPerm(tg.sess.email,{control:v}); }
  if(m.op==='mute'&&!ownerTarget){ tg.muted=v; if(v) release(tg); }
  if(m.op==='admin'&&!AUTH.ENABLED){ tg.admin=v; }
  if(m.op==='kick'&&!ownerTarget){ send(tg,{t:'kicked'}); setTimeout(()=>tg.ws.close(),100); if(AUTH.ENABLED&&tg.sess&&(!tg.sess.owner||tg.grant)) AUTH.revoke(tg.sess.email); }
  pushPeers();
}
AUTH.setOwnerHandler((m,s)=>adminOp(m,s));
function release(c,ch){ for(const k of ch?[ch]:Object.keys(floor)) if(floor[k]===c.id){ floor[k]=null; all({t:'floor',ch:k,holder:null}); } }

wss.on('connection',(ws,req,sess)=>{
  const c={sess,ws,id:String(nextId++),name:'?',role:'atc',admin:false,canTalk:true,canControl:true,muted:false,alive:true};
  ws.on('pong',()=>c.alive=true);
  ws.on('error',()=>{});
  const fl=flood(ws,80);
  ws.on('message',raw=>{
    if(fl()) return;
    let m; try{ m=JSON.parse(raw); }catch(e){ return; }
    if(!m||typeof m!=='object') return;
    if(m.t!=='hello'&&!clients.has(c.id)) return;      // nothing is relayed before a successful hello
    if(m.t==='hello'&&clients.has(c.id)) return;
    switch(m.t){
      case 'hello': {
        c.name=String(m.name||'Misafir').slice(0,24); c.role=m.role==='pilot'?'pilot':'atc';
        if(AUTH.ENABLED){
          // signed in: the name comes from the account; owners are admins, guests need a live approval for this role
          c.name=String(sess.name).slice(0,24);
          if(!AUTH.freeEntry(sess,c.role)){ if(c.grant||!AUTH.grantOk(sess.email,c.role)){ send(c,{t:'kicked'}); setTimeout(()=>ws.close(),100); break; }
            c.grant=AUTH.grantUse(sess.email); c.canTalk=c.grant.perm.talk; c.canControl=c.grant.perm.control; }
          c.admin=sess.owner;
          if(sess.owner&&sess.rank>1&&!c.grant){ const p=AUTH.ownerPerm(sess.email); c.canTalk=p.talk; c.canControl=p.control; }   // what the head owner set for a second owner sticks
        } else {
          const firstAdmin=![...clients.values()].some(x=>x.admin);
          c.admin=(ADMIN_KEY&&m.key===ADMIN_KEY)||(!ADMIN_KEY&&firstAdmin);
        }
        clients.set(c.id,c);
        send(c,{t:'welcome',id:c.id,admin:c.admin,peers:peerList(),floor,state:lastState});
        all({t:'join',peer:{id:c.id,name:c.name,role:c.role}},c); pushPeers(); break; }
      case 'state': if(c.role==='pilot'&&c.canControl&&m.state){ if(m.state.wx) lastState.wx=m.state.wx; if(m.state.traffic) lastState.traffic[c.id]=m.state.traffic; all({t:'state',from:c.id,state:m.state},c); } break;
      case 'cmd': if(c.role==='pilot'&&c.canControl) all({t:'cmd',from:c.id,cmd:m.cmd},c); break;            // pilot-to-pilot aircraft commands
      case 'ptt': {
        const ch=m.ch==='phone'?'phone':'radio';
        if(m.on){ if(floor[ch]&&floor[ch]!==c.id){ send(c,{t:'deny',ch,why:'busy'}); break; }
          if(!c.canTalk||c.muted){ send(c,{t:'deny',ch,why:'perm'}); break; }
          floor[ch]=c.id; all({t:'floor',ch,holder:c.id}); }
        else release(c,ch);
        break; }
      case 'rtc': { const to=clients.get(String(m.to)); if(to&&to!==c&&m.data&&typeof m.data==='object') send(to,{t:'rtc',from:c.id,data:m.data}); break; }
      case 'admin': if(AUTH.ENABLED?c.sess.owner:c.admin) adminOp(m,c.sess); break;
    }
  });
  ws.on('close',()=>{ if(c.grant) AUTH.grantDrop(c.sess.email); if(!clients.has(c.id)) return; release(c); delete lastState.traffic[c.id]; clients.delete(c.id); all({t:'leave',id:c.id}); pushPeers(); });
});
setInterval(()=>clients.forEach(c=>{ if(!c.alive){ c.ws.terminate(); return; } c.alive=false; try{ c.ws.ping(); }catch(e){} }),20000);
AUTH.setOwnerInGame(rank=>[...clients.values()].some(c=>c.sess&&c.sess.owner&&(!rank||c.sess.rank===rank)));
// a deleted account is dropped from the game at once
AUTH.setKickAccount(email=>clients.forEach(c=>{ if(c.sess&&c.sess.email===email){ send(c,{t:'kicked'}); setTimeout(()=>c.ws.close(),100); } }));
AUTH.load().then(()=>server.listen(PORT,()=>console.log('TWR SİM server on :'+PORT+(AUTH.ENABLED?' (sign-in on, '+AUTH.OWNERS.size+' owner(s)'+(AUTH.REG_OPEN?'':', registration CLOSED: set RECAPTCHA_SITE_KEY/RECAPTCHA_SECRET')+')':' (sign-in off: NO_SIGNIN=1, local only)'))))
  .catch(e=>{ console.error('account storage failed:',e.message); process.exit(1); });
