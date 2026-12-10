// TWR SİM approval gate (client). Loaded on the start page after sign-in and added by the server to every game page.
// Owners: shows an approve/deny card for each guest who wants to join. Guests: sends the join request and,
// if an owner ends their session, takes them back to the start page.
(()=>{
  if(window.TWRGATE) return;
  const subs=new Set(); let ws=null, retry=1000, hi=null;
  const api=window.TWRGATE={ on(fn){ subs.add(fn); if(hi) fn(hi); return ()=>subs.delete(fn); },
    send(m){ try{ ws&&ws.readyState===1&&ws.send(JSON.stringify(m)); return ws&&ws.readyState===1; }catch(e){ return false; } },
    get ready(){ return !!ws&&ws.readyState===1; } };

  // ---------- owner cards ----------
  const css=`#twrgate{position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:2147483000;display:grid;gap:8px;width:min(420px,calc(100vw - 32px));font:14px Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
#twrgate .gc{background:#0f1b2b;color:#e8eef5;border:1px solid #2d4766;border-left:4px solid #f1c12b;border-radius:10px;padding:12px 14px;box-shadow:0 12px 34px rgba(0,0,0,.45);display:grid;gap:10px}
#twrgate .gc p{margin:0;line-height:1.45}#twrgate .gc small{color:#9fb3c8;word-break:break-all}
#twrgate .gc .r{display:inline-block;background:#1f4f7a;border-radius:5px;padding:1px 7px;font-weight:600;font-size:12px;letter-spacing:.04em}
#twrgate .gc .a{display:flex;gap:8px;justify-content:flex-end}
#twrgate button{font:600 14px inherit;font-family:inherit;border-radius:8px;padding:8px 14px;cursor:pointer;border:1px solid #3a5578;background:#16283d;color:#e8eef5}
#twrgate button.ok{background:#1f9d55;border-color:#1f9d55;color:#fff}#twrgate button.no{background:#b3261e;border-color:#b3261e;color:#fff}
#twrgate .gc.done{border-left-color:#5f7891;opacity:.9}
#twrgate .gc .pm{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px}#twrgate .gc .pm label{display:flex;align-items:center;gap:6px;cursor:pointer}
#twrgate .gc .pm input{width:16px;height:16px;accent-color:#1f9d55;margin:0}
#twrperm-btn{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147482999;font:600 13px Inter,system-ui,sans-serif;background:#0f1b2b;color:#e8eef5;border:1px solid #3a5578;border-radius:999px;padding:7px 14px;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.4)}
#twrperm-btn:hover{border-color:#f1c12b}
#twrperm{position:fixed;left:50%;bottom:52px;transform:translateX(-50%);z-index:2147482999;width:min(560px,calc(100vw - 32px));max-height:min(60vh,520px);overflow:auto;background:#0f1b2b;color:#e8eef5;border:1px solid #2d4766;border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.5);font:14px Inter,system-ui,sans-serif}
#twrperm h3{margin:0;padding:12px 14px;font-size:15px;border-bottom:1px solid #213650;display:flex;justify-content:space-between;align-items:center}
#twrperm h3 small{font-weight:400;color:#9fb3c8;font-size:12px}
#twrperm .row{display:grid;grid-template-columns:1fr auto;gap:6px 10px;padding:10px 14px;border-bottom:1px solid #1a2c42;align-items:center}
#twrperm .row:last-child{border-bottom:0}
#twrperm .nm{min-width:0}#twrperm .nm b{font-weight:600}#twrperm .nm small{display:block;color:#9fb3c8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#twrperm .tag{display:inline-block;background:#1f4f7a;border-radius:5px;padding:0 6px;font-size:11px;font-weight:600;margin-left:6px;vertical-align:1px}
#twrperm .tag.own{background:#7a5c12}
#twrperm .ops{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
#twrperm button{font:600 12px Inter,system-ui,sans-serif;border-radius:7px;padding:6px 10px;cursor:pointer;border:1px solid #3a5578;background:#16283d;color:#e8eef5;white-space:nowrap}
#twrperm button.on{background:#1f6f43;border-color:#1f9d55}#twrperm button.off{background:#4a2121;border-color:#8a3333}
#twrperm button.kick{background:transparent;border-color:#8a3333;color:#ffb4b4}
#twrperm .empty{padding:14px;color:#9fb3c8}
#twrwatch{position:fixed;left:12px;bottom:10px;z-index:2147482998;display:grid;gap:6px;font:600 13px Inter,system-ui,sans-serif;pointer-events:none}
#twrwatch div{background:rgba(122,92,18,.95);color:#fff;border-radius:8px;padding:7px 12px;box-shadow:0 6px 18px rgba(0,0,0,.4)}
#twrpm{position:fixed;z-index:2147483002;min-width:240px;max-width:min(320px,calc(100vw - 16px));background:#0f1b2b;color:#e8eef5;border:1px solid #3a5578;border-radius:10px;box-shadow:0 16px 40px rgba(0,0,0,.55);font:14px Inter,system-ui,sans-serif;padding:6px;display:grid;gap:2px}
#twrpm .hd{padding:6px 8px 8px;border-bottom:1px solid #213650;margin-bottom:4px}#twrpm .hd b{font-weight:600}#twrpm .hd small{display:block;color:#9fb3c8;font-size:12px;word-break:break-all}
#twrpm button{all:unset;box-sizing:border-box;width:100%;padding:8px 10px;border-radius:7px;cursor:pointer;font:500 13.5px Inter,system-ui,sans-serif;color:#e8eef5}
#twrpm button:hover,#twrpm button:focus-visible{background:#1b3150}#twrpm button.g{color:#8ff0b5}#twrpm button.r{color:#ffb4b4}
#twrpm .note{padding:6px 10px;color:#9fb3c8;font-size:12px}
#twrperm .nm b.pn,.twr-pn{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}
#twrgate-end{position:fixed;inset:0;z-index:2147483001;background:rgba(8,16,24,.8);display:grid;place-items:center;padding:16px;font:16px Inter,system-ui,sans-serif;color:#fff;text-align:center}`;
  let box=null;
  let styled=false; function style(){ if(styled) return; styled=true; const st=document.createElement('style'); st.textContent=css; document.head.appendChild(st); }
  function ensureBox(){ if(box) return box; style();
    box=document.createElement('div'); box.id='twrgate'; box.setAttribute('role','alert');
    // keep clicks and keys on the cards from reaching the map, the tower view or the PTT key
    ['pointerdown','mousedown','click','wheel','keydown','keyup','touchstart'].forEach(ev=>box.addEventListener(ev,e=>e.stopPropagation()));
    document.body.appendChild(box); return box; }
  const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function beep(){ try{ const A=window.AudioContext||window.webkitAudioContext, a=new A(), o=a.createOscillator(), g=a.createGain();
    o.frequency.value=880; g.gain.setValueAtTime(.0001,a.currentTime); g.gain.exponentialRampToValueAtTime(.2,a.currentTime+.02); g.gain.exponentialRampToValueAtTime(.0001,a.currentTime+.35);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime+.4); setTimeout(()=>a.close(),600); }catch(e){} }
  const cards=new Map();
  function ask(m){ if(cards.has(m.rid)) return; ensureBox();
    const el=document.createElement('div'); el.className='gc';
    const p=m.perm||{talk:true,control:true}, pilot=m.role==='pilot';
    el.innerHTML=`<p><b>${esc(m.name)}</b> <span class="r">${pilot?'PILOT':'ATC'}</span> olarak katılmak istiyor.<br><small>${esc(m.email)}</small></p>
      <div class="pm"><label><input type="checkbox" class="pt" ${p.talk?'checked':''}> Konuşabilir</label>
      ${pilot?`<label><input type="checkbox" class="pc" ${p.control?'checked':''}> Değiştirebilir (kapalıysa sadece izler)</label>`:''}</div>
      <div class="a"><button class="no" type="button">Reddet</button><button class="ok" type="button">Onayla</button></div>`;
    el.querySelector('.ok').onclick=()=>{ const pc=el.querySelector('.pc');
      api.send({t:'answer',rid:m.rid,ok:true,perm:{talk:el.querySelector('.pt').checked,control:pc?pc.checked:true}}); };
    el.querySelector('.no').onclick=()=>api.send({t:'answer',rid:m.rid,ok:false});
    box.appendChild(el); cards.set(m.rid,el); beep(); }
  // new registrations: open the account or turn it down
  function reg(u){ const key='reg:'+u.email; if(cards.has(key)) return; ensureBox();
    const el=document.createElement('div'); el.className='gc';
    el.innerHTML=`<p>Yeni kayıt: <b>${esc(u.name)}</b><br><small>${esc(u.email)}</small></p>
      <div class="a"><button class="no" type="button">Reddet</button><button class="ok" type="button">Hesabı aç</button></div>`;
    const act=op=>{ api.send({t:'account',op,email:u.email});
      if(myRank>1){ el.querySelector('.a').innerHTML='<small>Baş sahibin onayına gönderildi.</small>'; } };
    el.querySelector('.ok').onclick=()=>act('approve');
    el.querySelector('.no').onclick=()=>act('delete');
    if(myRank>1&&u.req) el.querySelector('.a').innerHTML='<small>Baş sahibin onayı bekleniyor.</small>';
    box.appendChild(el); cards.set(key,el); beep(); }
  // head owner: a second owner asks to open, turn down or delete an account
  const OPTXT={approve:'hesabını açmak',reject:'kaydını reddetmek',delete:'hesabını silmek'};
  function acctreq(u){ const key='req:'+u.email; if(cards.has(key)||!u.req) return; ensureBox();
    const el=document.createElement('div'); el.className='gc';
    el.innerHTML=`<p><b>${esc(u.req.by)}</b> şunu istiyor: <b>${esc(u.name)}</b> ${OPTXT[u.req.op]||''}.<br><small>${esc(u.email)}</small></p>
      <div class="a"><button class="no" type="button">Reddet</button><button class="ok" type="button">Onayla</button></div>`;
    el.querySelector('.ok').onclick=()=>api.send({t:'account',op:'reqanswer',ok:true,email:u.email});
    el.querySelector('.no').onclick=()=>api.send({t:'account',op:'reqanswer',ok:false,email:u.email});
    box.appendChild(el); cards.set(key,el); beep(); }
  function reqDone(m){ const el=cards.get('req:'+m.email);
    if(!m.ok){ const rc=cards.get('reg:'+m.email); if(rc){ cards.delete('reg:'+m.email); rc.remove(); } }   // declined: the second owner's card closes too
    if(!el) return; cards.delete('req:'+m.email);
    el.classList.add('done'); el.innerHTML=`<p>${esc(m.email)}: istek ${m.ok?'onaylandı':'reddedildi'} (${esc(m.by)}).</p>`; setTimeout(()=>el.remove(),3000); }
  function regDone(m){ const el=cards.get('reg:'+m.email); if(!el) return; cards.delete('reg:'+m.email);
    el.classList.add('done'); el.innerHTML=`<p>${esc(m.email)}: ${m.ok?'hesap açıldı':'kayıt reddedildi'} (${esc(m.by)}).</p>`; setTimeout(()=>el.remove(),3000); }
  function done(m){ const el=cards.get(m.rid); if(!el) return; cards.delete(m.rid);
    const txt=m.ok===true?`Onaylandı (${esc(m.by)}).`:m.ok===false?`Reddedildi (${esc(m.by)}).`:m.why==='timeout'?'İstek zaman aşımına uğradı.':'İstek geri çekildi.';
    el.classList.add('done'); el.innerHTML=`<p>${txt}</p>`; setTimeout(()=>el.remove(),3000); }
  function ended(){ const v=document.createElement('div'); v.id='twrgate-end';
    v.innerHTML='<div><p style="font-size:20px;font-weight:600;margin:0 0 8px">Oturumun sona erdi</p><p style="margin:0">Bir sahip seni oturumdan çıkardı. Giriş sayfasına dönülüyor…</p></div>';
    document.body.appendChild(v); setTimeout(()=>location.href='/',3000); }

  // ---------- owners: permission panel ----------
  let list=[], accounts=[], panel=null, pbtn=null, myRank=0;
  const ownerTag=r=>r===1?'BAŞ SAHİP':'SAHİP';
  function ownerUI(){ if(pbtn) return; ensureBox();
    pbtn=document.createElement('button'); pbtn.id='twrperm-btn'; pbtn.type='button';
    panel=document.createElement('div'); panel.id='twrperm'; panel.hidden=true;
    [pbtn,panel].forEach(el=>{ ['pointerdown','mousedown','click','wheel','keydown','keyup','touchstart'].forEach(ev=>el.addEventListener(ev,e=>e.stopPropagation())); document.body.appendChild(el); });
    pbtn.onclick=()=>{ panel.hidden=!panel.hidden; render(); };
    render(); }
  function render(){ if(!pbtn) return;
    const guests=list.filter(p=>!p.owner).length;
    const pend=accounts.filter(a=>a.status==='pending').length;
    pbtn.textContent=`👥 Yetkiler · ${list.length} kişi`+(guests?` (${guests} misafir)`:'')+(pend?` · ${pend} kayıt bekliyor`:'');
    if(panel.hidden) return;
    const rows=list.map(p=>{ const pilot=p.role==='pilot';
      const canManage=!p.owner||(myRank&&p.rank&&myRank<p.rank);
      const ops=!canManage?`<span style="color:#9fb3c8;font-size:12px">${p.rank===1?'En yüksek yetki':'Sahip'}</span>`:`
        <button data-op="talk" data-id="${p.id}" data-v="${p.canTalk?0:1}" class="${p.canTalk?'on':'off'}" title="Konuşma yetkisi">${p.canTalk?'🎙 Konuşabilir':'🔇 Konuşamaz'}</button>
        ${pilot?`<button data-op="control" data-id="${p.id}" data-v="${p.canControl?0:1}" class="${p.canControl?'on':'off'}" title="Trafik ve hava durumunu değiştirme yetkisi">${p.canControl?'✎ Değiştirebilir':'👁 Sadece izler'}</button>`:''}
        <button data-op="kick" data-id="${p.id}" data-v="1" class="kick" title="Dersten çıkarır${p.owner?'':', girme iznini geri alır (tekrar girmek için yeniden izin ister)'}">Dersten çıkar</button>`;
      return `<div class="row"><div class="nm"><b class="pn" data-pid="${p.id}" title="Yetki menüsü">${esc(p.name)}</b><span class="tag${p.owner?' own':''}">${p.owner?ownerTag(p.rank)+' · '+(pilot?'PILOT':'ATC'):pilot?'PILOT':'ATC'}</span>${p.talking?' 🔴':''}<small>${esc(p.email||'')}</small></div><div class="ops">${ops}</div></div>`; }).join('');
    const accRows=accounts.map(a=>{ const pending=a.status==='pending';
      const E=esc(a.email), head=myRank===1;
      const ops=a.owner?`<span style="color:#9fb3c8;font-size:12px">${a.rank===1?'Baş sahip':'Sahip'}</span>`
        :a.req?(head
          ?`<button data-acc="reqanswer" data-ok="0" data-email="${E}">Reddet</button><button data-acc="reqanswer" data-ok="1" data-email="${E}" class="on">Onayla</button>`
          :'<span style="color:#9fb3c8;font-size:12px">Baş sahibin onayı bekleniyor</span>')
        :pending?`<button data-acc="delete" data-email="${E}" class="kick">${head?'Reddet':'Reddedilmesini iste'}</button><button data-acc="approve" data-email="${E}" class="on">${head?'Hesabı aç':'Açılmasını iste'}</button>`
        :`<button data-acc="delete" data-email="${E}" class="kick" title="${head?'Hesabı siler; kişi tekrar kayıt olup onay beklemek zorunda kalır':'Silme isteği baş sahibe gider; o onaylarsa hesap silinir'}">${head?'Hesabı sil':'Silinmesini iste'}</button>`;
      return `<div class="row"><div class="nm"><b>${esc(a.name)}</b>${pending?'<span class="tag" style="background:#7a5c12">ONAY BEKLİYOR</span>':''}${a.req?`<span class="tag" style="background:#8a3333">${({approve:'AÇMA',reject:'RED',delete:'SİLME'})[a.req.op]} İSTEĞİ · ${esc(a.req.by)}</span>`:''}<small>${esc(a.email)}</small></div><div class="ops">${ops}</div></div>`; }).join('');
    panel.innerHTML=`<h3>Katılımcılar ve yetkiler <small>Girme izni: her girişte onay kartı</small></h3>${rows||'<div class="empty">Henüz kimse oyunda değil.</div>'}
      <h3 style="border-top:1px solid #213650">Hesaplar <small>${accounts.length} hesap</small></h3>${accRows||'<div class="empty">Henüz hesap yok.</div>'}`;
    panel.querySelectorAll('button[data-acc]').forEach(b=>b.onclick=()=>{
      if(b.dataset.acc==='delete'&&!b.dataset.sure){ b.dataset.sure='1'; b.textContent='Emin misin?'; return; }
      api.send({t:'account',op:b.dataset.acc,email:b.dataset.email,ok:b.dataset.ok==='1'}); });
    panel.querySelectorAll('button[data-op]').forEach(b=>b.onclick=()=>api.send({t:'admin',op:b.dataset.op,id:b.dataset.id,v:b.dataset.v==='1'}));
    panel.querySelectorAll('b.pn').forEach(b=>b.onclick=e=>{ e.stopPropagation(); personMenu(b.dataset.pid,b); }); }
  // ---------- owners: click a person's name -> permission menu ----------
  // Yetki ver / al (pilot: may change traffic and weather, or watch only), Konuşma yetkisi ver / al, mute, and Çıkar
  // (closes their session and takes back their approval: to come back they must ask again). The server checks every one.
  let pm=null;
  function closeMenu(){ if(pm){ pm.remove(); pm=null; } }
  function personMenu(id,anchor){ closeMenu(); id=String(id);
    const p=list.find(x=>String(x.id)===id); if(!p||!myRank) return;
    style(); pm=document.createElement('div'); pm.id='twrpm'; pm.setAttribute('role','menu');
    ['pointerdown','mousedown','click','wheel','keydown','keyup','touchstart'].forEach(ev=>pm.addEventListener(ev,e=>e.stopPropagation()));
    const pilot=p.role==='pilot', canManage=!p.owner||(p.rank&&myRank<p.rank), self=hi&&p.email===hi.email;
    let h=`<div class="hd"><b>${esc(p.name)}</b> <span style="color:#9fb3c8;font-size:12px">· ${pilot?'PILOT':'ATC'}${p.owner?' · '+ownerTag(p.rank):''}</span><small>${esc(p.email||'')}</small></div>`;
    if(self) h+='<div class="note">Bu sensin.</div>';
    else if(!canManage) h+=`<div class="note">${p.rank===1?'En yüksek yetki: değiştirilemez.':'Bu sahibin yetkilerini değiştiremezsin.'}</div>`;
    else {
      if(pilot) h+=p.canControl?'<button class="r" data-op="control" data-v="0">👁 Yetkiyi al <small>(sadece izler)</small></button>'
                               :'<button class="g" data-op="control" data-v="1">✎ Yetki ver <small>(trafik ve havayı yönetir)</small></button>';
      h+=p.canTalk?'<button class="r" data-op="talk" data-v="0">🔇 Konuşma yetkisini al</button>':'<button class="g" data-op="talk" data-v="1">🎙 Konuşma yetkisi ver</button>';
      h+=p.muted?'<button class="g" data-op="mute" data-v="0">🔈 Sesini aç</button>':'<button data-op="mute" data-v="1">🔈 Sesini kes</button>';
      h+=`<button class="r" data-op="kick" data-v="1">⛔ Dersten çıkar <small>(tekrar girmek için izin ister)</small></button>`;
    }
    pm.innerHTML=h; document.body.appendChild(pm);
    pm.querySelectorAll('button[data-op]').forEach(b=>b.onclick=()=>{
      if(b.dataset.op==='kick'&&!b.dataset.sure){ b.dataset.sure='1'; b.textContent='⛔ Emin misin? Tekrar bas'; return; }
      api.send({t:'admin',op:b.dataset.op,id,v:b.dataset.v==='1'}); closeMenu(); });
    const r=anchor.getBoundingClientRect(), W=pm.offsetWidth, H=pm.offsetHeight;
    pm.style.left=Math.max(8,Math.min(innerWidth-W-8,r.left))+'px';
    pm.style.top=(r.bottom+6+H>innerHeight?Math.max(8,r.top-H-6):r.bottom+6)+'px'; }
  addEventListener('pointerdown',e=>{ if(pm&&!pm.contains(e.target)) closeMenu(); },true);
  addEventListener('keydown',e=>{ if(e.key==='Escape') closeMenu(); });
  // people this owner may manage (not themselves, not a higher or equal owner), and "everyone quiet / everyone back" in one tap
  const manageable=()=>list.filter(p=>!(hi&&p.email===hi.email)&&(!p.owner||(p.rank&&myRank&&myRank<p.rank)));
  api.manageable=()=>myRank?manageable():[];
  api.muteAll=v=>{ if(!myRank) return; manageable().filter(p=>!!p.muted!==!!v).forEach(p=>api.send({t:'admin',op:'mute',id:p.id,v:!!v})); };
  api.personMenu=(id,anchor)=>{ if(!myRank) return false; personMenu(id,anchor); return true; };
  Object.defineProperty(api,'isOwner',{get:()=>!!myRank});
  // ---------- guests: what they may do ----------
  let watching=false;
  function applyPerm(p){
    style(); let w=document.getElementById('twrwatch'); if(!w){ w=document.createElement('div'); w.id='twrwatch'; document.body.appendChild(w); }
    const onGame=/atc|pilot/i.test(location.pathname), pilotPage=/pilot/i.test(location.pathname);
    watching=pilotPage&&!p.control;
    const lines=[]; if(onGame&&watching) lines.push('👁 Sadece izleme: trafik ve hava durumunu değiştiremezsin.');
    if(onGame&&!p.talk) lines.push('🔇 Konuşma iznin kapalı: sadece dinleyebilirsin.');
    w.innerHTML=lines.map(t=>`<div>${t}</div>`).join(''); }
  // watch-only pilot: block buttons and form fields (the server ignores their changes anyway); map pan/zoom, PTT and the cards stay usable
  const FREE='#twrgate,#twrperm,#twrperm-btn,#pPtt,#pTel,#ptt,#tel';
  const block=e=>{ if(!watching) return; const t=e.target; if(!t||!t.closest) return;
    if(t.closest(FREE)) return;
    if(e.type==='dblclick'||t.closest('button,input,select,textarea,label,[data-k],.ic,.strip')){ e.preventDefault(); e.stopImmediatePropagation(); } };
  ['click','dblclick','pointerdown','mousedown','change','input','submit','contextmenu'].forEach(ev=>addEventListener(ev,block,true));
  addEventListener('keydown',e=>{ if(watching&&e.target&&/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){ e.preventDefault(); e.stopImmediatePropagation(); } },true);

  function connect(){
    ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/gate');
    ws.onopen=()=>{ retry=1000; };
    ws.onmessage=e=>{ let m; try{ m=JSON.parse(e.data); }catch(x){ return; }
      if(m.t==='hi'){ hi=m; cards.forEach(el=>el.remove()); cards.clear(); if(m.owner){ myRank=m.rank||0; ownerUI(); } }
      if(m.t==='people'){ list=m.list||[]; render(); if(pm) closeMenu(); }
      if(m.t==='accounts'){ accounts=m.list||[]; render(); }
      if(m.t==='reg') reg(m.user);
      if(m.t==='acctreq') acctreq(m.user);
      if(m.t==='acctreqdone') reqDone(m);
      if(m.t==='regdone') regDone(m);
      if(m.t==='perm') applyPerm(m.perm);
      if(m.t==='ask') ask(m);
      if(m.t==='askdone') done(m);
      if(m.t==='ended') ended();
      subs.forEach(fn=>{ try{ fn(m); }catch(x){} }); };
    ws.onclose=()=>{ hi=null; subs.forEach(fn=>{ try{ fn({t:'offline'}); }catch(x){} }); setTimeout(connect,retry); retry=Math.min(retry*2,15000); };
  }
  if(document.body) connect(); else addEventListener('DOMContentLoaded',connect);
})();
