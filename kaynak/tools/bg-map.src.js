// TWR SİM landing page background: a dark Türkiye map with three animated scenes that loop.
//  1) transit traffic crossing Türkiye, 2) departures and arrivals at LTAC, 3) ILS 03R approach and a VFR circuit on 03L.
// Drawn on the #scene canvas. Reads the page globals `anim` (Settings > background animation) and `lang` when they exist.
// Built by kaynak/tools/build_bg_map.py, which inlines the map outline from geo/geo_tr.json (Natural Earth, public domain).
(function(){
'use strict';
const GEO=/*GEO*/null;
const cv=document.getElementById('scene'); if(!cv) return;
const g=cv.getContext('2d');
let W=0,H=0,dpr=1;
function size(){ dpr=Math.min(2,devicePixelRatio||1); W=innerWidth; H=innerHeight; cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); g.setTransform(dpr,0,0,dpr,0,0); }
addEventListener('resize',size); size();

// ---------- world frame: km east / north of 33°E 39°N ----------
const KX=111.32*Math.cos(39*Math.PI/180), KY=110.57;
const wx=lon=>(lon-33)*KX, wy=lat=>(lat-39)*KY;
// LTAC: runway frame in metres from the 03R threshold; u along 03 (true 036°), v to the left of 03.
const THR={lat:40.1140583,lon:32.9831778}, RH=36.08*Math.PI/180;
const T0={x:wx(THR.lon),y:wy(THR.lat)}, DU={x:Math.sin(RH),y:Math.cos(RH)}, DV={x:-Math.cos(RH),y:Math.sin(RH)};
const rw=(u,v)=>({x:T0.x+(u*DU.x+v*DV.x)/1000, y:T0.y+(u*DU.y+v*DV.y)/1000});
const ELEV=3125; // ft
const L03L={u0:360,v:210,len:3380}, L03R={u0:0,v:0,len:3752};

// ---------- camera ----------
let cam={x:0,y:0,z:1};
const sx=x=>W/2+(x-cam.x)*cam.z, sy=y=>H/2-(y-cam.y)*cam.z;
function camFor(i,t){
  const k=1+0.05*(t/DUR); // slow push-in, like a moving camera shot
  if(i===0) return {x:wx(34.6),y:wy(38.9),z:Math.max(Math.min(W/1560,H/700),W/950)*k};
  if(i===1){ const c=rw(800,-1200); return {x:c.x,y:c.y,z:Math.min(W,H)/26*k}; }
  const c=rw(-1200,1500); return {x:c.x,y:c.y,z:Math.min(W,H)/19*k};
}

// ---------- paths ----------
function crs(a,b,c,d,s){ return 0.5*(2*b+(c-a)*s+(2*a-5*b+4*c-d)*s*s+(-a+3*b-3*c+d)*s*s*s); }
// keys: [t,u,v,altFt]; returns null outside the key times
function along(keys,t){
  const n=keys.length; if(t<keys[0][0]||t>keys[n-1][0]) return null;
  let i=0; while(i<n-2&&t>=keys[i+1][0]) i++;
  const A=keys[Math.max(0,i-1)],B=keys[i],C=keys[i+1],D=keys[Math.min(n-1,i+2)], s=(t-B[0])/((C[0]-B[0])||1);
  return {u:crs(A[1],B[1],C[1],D[1],s), v:crs(A[2],B[2],C[2],D[2],s), alt:B[3]+(C[3]-B[3])*s};
}
// closed loop through points [u,v,alt] at constant speed, period P
function loopAt(pts,P,t){
  const n=pts.length; if(!pts.len){ pts.len=[]; let L=0; for(let i=0;i<n;i++){ const a=pts[i],b=pts[(i+1)%n]; const d=Math.hypot(b[0]-a[0],b[1]-a[1]); pts.len.push(d); L+=d; } pts.L=L; }
  let d=(((t/P)%1)+1)%1*pts.L, i=0; while(d>pts.len[i]){ d-=pts.len[i]; i++; }
  const s=d/pts.len[i], A=pts[(i-1+n)%n],B=pts[i],C=pts[(i+1)%n],D=pts[(i+2)%n];
  return {u:crs(A[0],B[0],C[0],D[0],s), v:crs(A[1],B[1],C[1],D[1],s), alt:B[2]+(C[2]-B[2])*s};
}

// ---------- scene data ----------
const DUR=16, BLEND=2.6;
const TRANSIT=[ // lon/lat from -> to, callsign, FL, phase, seconds to cross
  [[25.7,41.9],[44.7,37.2],'UAE128',370,.12,62],[[44.8,39.6],[25.6,40.9],'DLH631',360,.30,58],
  [[34.2,42.9],[33.2,35.4],'AFL2134',350,.18,46],[[30.2,35.5],[42.2,42.4],'MSR781',330,.46,60],
  [[25.8,38.7],[43.0,36.6],'QTR24',390,.55,64],[[43.9,41.5],[27.6,35.8],'AZG87',340,.06,66],
  [[37.6,35.7],[27.0,42.6],'BAW106',380,.34,60],[[28.8,42.9],[44.4,36.9],'SIA25',350,.70,64],
  [[44.6,37.6],[29.5,42.9],'THY7LK',320,.62,58],[[26.2,36.2],[41.0,42.6],'KLM427',360,.86,62]
];
const ARR_C='#79e28c', DEP_C='#5ccaff', VFR_C='#ffb347', TRN_C='#ffd166';
const S2=[ // LTAC arrivals and departures
  {cs:'THY2AT',c:ARR_C,k:[[0,-17000,0,6800],[8,-3200,0,ELEV+1000],[10.6,0,0,ELEV],[12.6,1500,0,ELEV],[14.6,2350,-60,ELEV],[16,2550,-330,ELEV]]},
  {cs:'PGT7MK',c:ARR_C,k:[[0,-2000,15000,9000],[5,-7000,9500,7500],[9,-11500,2500,6300],[11,-11000,0,6000],[16,-4000,0,4400]]},
  {cs:'AJA4RG',c:DEP_C,k:[[0,360,210,ELEV],[1.6,520,210,ELEV],[4.6,2050,210,ELEV],[6.8,4600,230,ELEV+900],[9.6,8200,-600,ELEV+2600],[12.6,10600,-6500,ELEV+4600],[16,11200,-14500,ELEV+7000]]},
  {cs:'SXS9DZ',c:DEP_C,k:[[0,-150,620,ELEV],[4,200,520,ELEV],[6.6,380,210,ELEV],[8,560,210,ELEV],[11,2150,210,ELEV],[13.2,4700,300,ELEV+900],[16,7600,3600,ELEV+2800]]},
  {cs:'THY1AN',c:ARR_C,k:[[0,14000,-12000,11000],[8,6000,-13000,9500],[16,-3500,-11000,8000]]}
];
const ILS={cs:'THY9EP',c:ARR_C,k:[[0,-15500,0,0],[12.2,-300,0,0],[13,0,0,0],[15,1450,0,0],[16,1800,0,0]]};
const ils_alt=u=>u<0?ELEV+(-u)*Math.tan(3*Math.PI/180)*3.281:ELEV;
const PATT=[[-1500,210,ELEV+300],[360,210,ELEV+40],[1500,210,ELEV],[2600,210,ELEV+150],[4800,210,ELEV+600],[5900,900,ELEV+850],[6000,2600,ELEV+1000],[5100,3500,ELEV+1000],
            [1000,3500,ELEV+1000],[-1800,3500,ELEV+1000],[-2900,2800,ELEV+900],[-3000,1200,ELEV+700],[-2400,280,ELEV+500]];
const PATT_P=20;

// ---------- drawing helpers ----------
function plane(x,y,hdg,sz,col,light){
  g.save(); g.translate(x,y); g.rotate(hdg); g.scale(sz/20,sz/20);
  g.fillStyle=col; g.beginPath();
  if(light){ // high-wing single
    g.moveTo(0,-9); g.lineTo(1.6,-6); g.lineTo(11,-4); g.lineTo(11,-1.6); g.lineTo(1.6,-1.6); g.lineTo(1,6); g.lineTo(4.5,7.5); g.lineTo(4.5,9.5); g.lineTo(-4.5,9.5); g.lineTo(-4.5,7.5); g.lineTo(-1,6); g.lineTo(-1.6,-1.6); g.lineTo(-11,-1.6); g.lineTo(-11,-4); g.lineTo(-1.6,-6);
  } else { // swept-wing jet
    g.moveTo(0,-10); g.quadraticCurveTo(1.7,-8.5,1.7,-5); g.lineTo(1.7,-2); g.lineTo(10.5,3); g.lineTo(10.5,4.8); g.lineTo(1.7,2.4); g.lineTo(1.3,6.6); g.lineTo(4.6,8.8); g.lineTo(4.6,10); g.lineTo(0,9); g.lineTo(-4.6,10); g.lineTo(-4.6,8.8); g.lineTo(-1.3,6.6); g.lineTo(-1.7,2.4); g.lineTo(-10.5,4.8); g.lineTo(-10.5,3); g.lineTo(-1.7,-2); g.lineTo(-1.7,-5); g.quadraticCurveTo(-1.7,-8.5,0,-10);
  }
  g.closePath(); g.fill(); g.restore();
}
const MONO='ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
function tag(x,y,col,l1,l2,a){
  g.globalAlpha=a*0.9; g.strokeStyle=col; g.lineWidth=1; g.beginPath(); g.moveTo(x+6,y-6); g.lineTo(x+16,y-16); g.stroke();
  g.font='600 11px '+MONO; g.fillStyle=col; g.fillText(l1,x+18,y-20); if(l2){ g.fillStyle='rgba(230,240,250,.85)'; g.fillText(l2,x+18,y-7); }
  g.globalAlpha=1;
}
const fl=a=>'A'+String(Math.round(a/100)).padStart(3,'0');
function drawMover(get,t,col,cs,a,opt){
  opt=opt||{}; const p=get(t); if(!p) return;
  let q=get(t+0.12); let dir=1; if(!q){ q=get(t-0.12); dir=-1; }
  let hdg=0; if(q){ const A=rw(p.u,p.v),B=rw(q.u,q.v); const dx=(B.x-A.x)*dir, dy=(B.y-A.y)*dir; if(Math.hypot(dx,dy)>1e-6) hdg=Math.atan2(dx,dy); else { const r=get(t+2)||q; const C=rw(r.u,r.v); hdg=Math.atan2(C.x-A.x,C.y-A.y); } }
  const P=rw(p.u,p.v), x=sx(P.x), y=sy(P.y);
  // history dots, radar style
  for(let i=1;i<=5;i++){ const h=get(t-i*0.55); if(!h) break; const H2=rw(h.u,h.v); g.globalAlpha=a*(0.55-i*0.09); g.fillStyle=col; g.beginPath(); g.arc(sx(H2.x),sy(H2.y),1.6,0,7); g.fill(); }
  g.globalAlpha=a; plane(x,y,hdg,opt.light?15:19,col,opt.light); g.globalAlpha=1;
  const air=p.alt>ELEV+20; let trend='';
  if(air){ const pr=get(t-0.3)||p; trend=p.alt>pr.alt+5?' ↑':p.alt<pr.alt-5?' ↓':''; }
  tag(x,y,col,cs,air?fl(p.alt)+trend:(opt.gndTxt||'GND'),a);
}

// ---------- map ----------
function poly(r){ g.beginPath(); r.forEach((pt,i)=>{ const X=sx(wx(pt[0])),Y=sy(wy(pt[1])); i?g.lineTo(X,Y):g.moveTo(X,Y); }); g.closePath(); }
function drawMap(zoomK){
  g.fillStyle='#0a1624'; g.fillRect(0,0,W,H);
  // graticule
  g.strokeStyle='rgba(120,165,210,.07)'; g.lineWidth=1; g.beginPath();
  const step=zoomK>6?0.25:zoomK>1.5?1:2;
  const lonA=33+(cam.x-W/2/cam.z)/KX, lonB=33+(cam.x+W/2/cam.z)/KX, latA=39+(cam.y-H/2/cam.z)/KY, latB=39+(cam.y+H/2/cam.z)/KY;
  for(let lo=Math.floor(lonA/step)*step;lo<=lonB;lo+=step){ const X=sx(wx(lo)); g.moveTo(X,0); g.lineTo(X,H); }
  for(let la=Math.floor(latA/step)*step;la<=latB;la+=step){ const Y=sy(wy(la)); g.moveTo(0,Y); g.lineTo(W,Y); }
  g.stroke();
  if(!GEO) return;
  GEO.c.forEach(c=>{ if(c.tr) return; c.r.forEach(r=>{ poly(r); g.fillStyle='#122133'; g.fill(); g.strokeStyle='#22384f'; g.lineWidth=1; g.stroke(); }); });
  const tk=GEO.c.find(c=>c.tr);
  if(tk){ tk.r.forEach(r=>{ poly(r); g.fillStyle='#172b42'; g.fill(); });
    g.save(); g.shadowColor='rgba(90,170,240,.55)'; g.shadowBlur=10; g.strokeStyle='#4f8fc6'; g.lineWidth=1.4;
    tk.r.forEach(r=>{ poly(r); g.stroke(); }); g.restore(); }
}
function airports(a,zoomK){
  if(!GEO||a<=0) return;
  const MAJOR={LTAC:1,LTFM:1,LTFJ:1,LTAI:1,LTBJ:1,LTCG:1,LTAJ:1,LTCE:1,LTFE:1,LTBS:1,LTAU:1,LTCC:1,LTAF:1,LTAN:1,LTCI:1,LTBA:1};
  g.font='600 10px '+MONO;
  GEO.a.forEach(p=>{ const X=sx(wx(p[2])),Y=sy(wy(p[1])); if(X<-20||X>W+20||Y<-20||Y>H+20) return;
    const home=p[0]==='LTAC'; if(zoomK>3&&home) return;
    g.globalAlpha=a*(home?1:MAJOR[p[0]]?0.8:0.4); g.fillStyle=home?'#ffd166':'#8fb7dc';
    g.beginPath(); g.arc(X,Y,home?3.2:MAJOR[p[0]]?2.2:1.4,0,7); g.fill();
    if(home||MAJOR[p[0]]||zoomK>3){ g.fillStyle=home?'#ffd166':'rgba(160,195,225,.8)'; g.fillText(p[0],X+5,Y-4); } });
  g.globalAlpha=1;
}
function rwyRect(r,col){ const a=rw(r.u0,r.v), b=rw(r.u0+r.len,r.v), w=Math.max(2,0.045*cam.z);
  g.strokeStyle=col; g.lineWidth=w; g.lineCap='butt'; g.beginPath(); g.moveTo(sx(a.x),sy(a.y)); g.lineTo(sx(b.x),sy(b.y)); g.stroke(); }
function ltacGround(a,zoomK){
  if(a<=0) return; g.globalAlpha=a;
  // Ankara city glow + label
  const AX=sx(wx(32.85)),AY=sy(wy(39.93)), R=Math.max(10,14*cam.z);
  const cg=g.createRadialGradient(AX,AY,0,AX,AY,R); cg.addColorStop(0,'rgba(255,196,120,.16)'); cg.addColorStop(1,'rgba(255,196,120,0)');
  g.fillStyle=cg; g.beginPath(); g.arc(AX,AY,R,0,7); g.fill();
  g.font='600 13px "Barlow Condensed",Arial,sans-serif'; g.fillStyle='rgba(255,214,160,.55)'; g.fillText('ANKARA',AX-22,AY);
  // range rings round LTAC
  const C=rw(1876,1516); g.strokeStyle='rgba(120,180,230,.14)'; g.lineWidth=1; g.setLineDash([3,5]);
  [5,10,15,20].forEach(nm=>{ g.beginPath(); g.arc(sx(C.x),sy(C.y),nm*1.852*cam.z,0,7); g.stroke(); }); g.setLineDash([]);
  g.font='10px '+MONO; g.fillStyle='rgba(140,190,235,.45)';
  [5,10,15,20].forEach(nm=>g.fillText(nm+'NM',sx(C.x)+nm*1.852*cam.z*0.7071+3,sy(C.y)-nm*1.852*cam.z*0.7071));
  // airfield: apron block + both runways
  rwyRect(L03R,'#6d7f92'); rwyRect(L03L,'#6d7f92');
  if(zoomK>6){ g.font='600 11px '+MONO; g.fillStyle='rgba(220,232,245,.8)';
    [['03R',L03R.u0-250,L03R.v-260],['03L',L03L.u0-250,L03L.v+200],['21L',L03R.u0+L03R.len+150,L03R.v-260],['21R',L03L.u0+L03L.len+150,L03L.v+200]]
      .forEach(([n,u,v])=>{ const p=rw(u,v); g.fillText(n,sx(p.x)-10,sy(p.y)+4); }); }
  g.font='700 13px '+MONO; g.fillStyle='#ffd166'; const lp=rw(2000,-900); g.fillText('LTAC',sx(lp.x)+6,sy(lp.y));
  // other Ankara fields
  [['LTAD',39.9498,32.6886],['LTAE',40.0789,32.5656]].forEach(([n,la,lo])=>{ const X=sx(wx(lo)),Y=sy(wy(la)); g.fillStyle='#8fb7dc'; g.beginPath(); g.arc(X,Y,2.4,0,7); g.fill(); g.font='10px '+MONO; g.fillText(n,X+5,Y-4); });
  g.globalAlpha=1;
}
function ilsFeather(a){
  if(a<=0) return; g.globalAlpha=a;
  const L=18520, half=Math.tan(2.5*Math.PI/180)*L, A=rw(0,0), B=rw(-L,half), Cc=rw(-L,-half), E=rw(-L,0);
  g.fillStyle='rgba(121,226,140,.07)'; g.beginPath(); g.moveTo(sx(A.x),sy(A.y)); g.lineTo(sx(B.x),sy(B.y)); g.lineTo(sx(Cc.x),sy(Cc.y)); g.closePath(); g.fill();
  g.strokeStyle='rgba(121,226,140,.45)'; g.lineWidth=1; g.stroke();
  g.setLineDash([6,6]); g.strokeStyle='rgba(121,226,140,.6)'; g.beginPath(); g.moveTo(sx(A.x),sy(A.y)); g.lineTo(sx(E.x),sy(E.y)); g.stroke(); g.setLineDash([]);
  g.font='10px '+MONO;
  for(let nm=1;nm<=10;nm++){ const u=-nm*1852, w=nm%5?110:220, p=rw(u,w), q=rw(u,-w); g.beginPath(); g.moveTo(sx(p.x),sy(p.y)); g.lineTo(sx(q.x),sy(q.y)); g.stroke();
    if(nm===5||nm===10){ g.fillStyle='rgba(121,226,140,.75)'; g.fillText(nm+' NM',sx(q.x)+6,sy(q.y)+10); } }
  const faf=rw(-6.3*1852,0); g.fillStyle='#79e28c'; g.beginPath(); const fx=sx(faf.x),fy=sy(faf.y); g.moveTo(fx,fy-6); g.lineTo(fx+5,fy+4); g.lineTo(fx-5,fy+4); g.closePath(); g.fill();
  g.fillText('FAF',fx+8,fy+4);
  g.font='700 12px '+MONO; const lab=rw(-12500,-1400); g.fillText('ILS 03R',sx(lab.x),sy(lab.y));
  g.globalAlpha=1;
}
function circuit(a){
  if(a<=0) return; g.globalAlpha=a*0.85; g.strokeStyle='rgba(255,179,71,.55)'; g.lineWidth=1.3; g.setLineDash([5,6]); g.beginPath();
  for(let i=0;i<=120;i++){ const p=loopAt(PATT,1,i/120), P=rw(p.u,p.v); i?g.lineTo(sx(P.x),sy(P.y)):g.moveTo(sx(P.x),sy(P.y)); } g.stroke(); g.setLineDash([]);
  g.font='600 10px '+MONO; g.fillStyle='rgba(255,190,110,.85)';
  const lb=['UPWIND','CROSSWIND','DOWNWIND','BASE','FINAL'];
  [[3400,650],[6450,2100],[1800,3850],[-3500,2400],[-1150,780]].forEach(([u,v],i)=>{ const p=rw(u,v); g.fillText(lb[i],sx(p.x)-26,sy(p.y)); });
  g.globalAlpha=1;
}

// ---------- scenes ----------
function scene0(t,a){
  airports(a,cam.z);
  TRANSIT.forEach(([A,B,cs,FL,ph,secs])=>{
    const at=tt=>{ const f=ph+tt/secs; if(f<0||f>1) return null; return {x:wx(A[0])+(wx(B[0])-wx(A[0]))*f, y:wy(A[1])+(wy(B[1])-wy(A[1]))*f}; };
    const p=at(t); if(!p) return; const hdg=Math.atan2(wx(B[0])-wx(A[0]),wy(B[1])-wy(A[1]));
    // airway line
    g.globalAlpha=a*0.18; g.strokeStyle=TRN_C; g.lineWidth=1; g.setLineDash([2,6]); g.beginPath(); g.moveTo(sx(wx(A[0])),sy(wy(A[1]))); g.lineTo(sx(wx(B[0])),sy(wy(B[1]))); g.stroke(); g.setLineDash([]);
    for(let i=1;i<=5;i++){ const h=at(t-i*0.8); if(!h) break; g.globalAlpha=a*(0.5-i*0.08); g.fillStyle=TRN_C; g.beginPath(); g.arc(sx(h.x),sy(h.y),1.6,0,7); g.fill(); }
    g.globalAlpha=a; plane(sx(p.x),sy(p.y),hdg,18,TRN_C); g.globalAlpha=1;
    tag(sx(p.x),sy(p.y),TRN_C,cs,'FL'+FL,a);
  });
}
function scene1(t,a){
  ltacGround(a,cam.z);
  S2.forEach(f=>drawMover(tt=>along(f.k,tt),t,f.c,f.cs,a));
}
function scene2(t,a){
  ltacGround(a,cam.z); ilsFeather(a); circuit(a);
  drawMover(tt=>{ const p=along(ILS.k,tt); if(p) p.alt=ils_alt(p.u); return p; },t,ILS.c,ILS.cs,a);
  drawMover(tt=>loopAt(PATT,PATT_P,tt+PATT_P*0.3),t,VFR_C,'TCKAN',a,{light:true});
  drawMover(tt=>loopAt(PATT,PATT_P,tt+PATT_P*0.8),t,VFR_C,'TCSKY',a,{light:true});
}
const SCENES=[scene0,scene1,scene2];
const CAP={
  tr:[['Transit trafik','Türkiye üzerinden geçen uçaklar'],['İniş ve kalkış','LTAC Esenboğa · 03L kalkış, 03R iniş'],['ILS ve meydan paterni','ILS 03R yaklaşma · 03L trafik paterni']],
  en:[['Transit traffic','Aircraft crossing Türkiye'],['Departures and arrivals','LTAC Esenboğa · 03L departures, 03R arrivals'],['ILS and traffic pattern','ILS 03R approach · 03L circuit']]
};
function curLang(){ try{ return typeof lang==='string'?lang:(document.documentElement.lang||'tr'); }catch(e){ return 'tr'; } }
function caption(i,t){
  const c=(CAP[curLang()]||CAP.tr)[i], small=W<560;
  const y=H-(small?96:92); g.textAlign='center';
  const fade=Math.min(1,t/0.8,(DUR-t)/0.6);
  g.globalAlpha=Math.max(0,fade);
  g.font='700 '+(small?17:20)+'px "Barlow Condensed",Arial,sans-serif'; const w1=g.measureText(c[0].toUpperCase()).width;
  g.font='500 12px Inter,system-ui,sans-serif'; const w2=g.measureText(c[1]).width;
  const bw=Math.max(w1,w2)+44, bx=W/2-bw/2, by=y-26;
  g.fillStyle='rgba(8,18,30,.62)'; g.strokeStyle='rgba(255,255,255,.18)'; g.lineWidth=1;
  g.beginPath(); if(g.roundRect) g.roundRect(bx,by,bw,58,10); else g.rect(bx,by,bw,58); g.fill(); g.stroke();
  g.fillStyle='#fff'; g.font='700 '+(small?17:20)+'px "Barlow Condensed",Arial,sans-serif'; g.fillText(c[0].toUpperCase(),W/2,y-4);
  g.fillStyle='rgba(215,230,245,.85)'; g.font='500 12px Inter,system-ui,sans-serif'; g.fillText(c[1],W/2,y+13);
  g.globalAlpha=1;
  // progress: one bar per scene
  for(let k=0;k<3;k++){ const bx2=W/2-39+k*28; g.fillStyle='rgba(255,255,255,.25)'; g.fillRect(bx2,y+22,22,2);
    if(k<i) { g.fillStyle='#fff'; g.fillRect(bx2,y+22,22,2); } if(k===i){ g.fillStyle='#ffd166'; g.fillRect(bx2,y+22,22*Math.min(1,t/DUR),2); } }
  g.textAlign='start';
}

// ---------- loop ----------
const ease=s=>s<.5?2*s*s:1-Math.pow(-2*s+2,2)/2;
const t0=performance.now();
function frame(now){
  const on=typeof anim==='undefined'?true:!!anim;
  const T=on?Math.max(0,now-t0)/1000:DUR+7; // frozen frame: scene 2 mid-way
  const i=Math.floor(T/DUR)%3, t=T%DUR, prev=(i+2)%3;
  const c1=camFor(i,t);
  if(t<BLEND&&T>=DUR){ const c0=camFor(prev,DUR), s=ease(t/BLEND);
    cam={x:c0.x+(c1.x-c0.x)*s, y:c0.y+(c1.y-c0.y)*s, z:Math.exp(Math.log(c0.z)+(Math.log(c1.z)-Math.log(c0.z))*s)}; }
  else cam=c1;
  const zk=cam.z/(Math.min(W,H)/38)*6; // >6 means close to the airfield
  drawMap(zk);
  const a=Math.max(0,Math.min(1,(t-(T>=DUR?BLEND*0.6:0))/0.9,(DUR-t)/0.7));
  if(i!==0&&t<BLEND) airports(1-t/BLEND,zk);
  SCENES[i](t,a);
  // soften the centre-top and edges so the buttons and chips stay readable
  const vg=g.createRadialGradient(W/2,H/2,Math.min(W,H)*0.25,W/2,H/2,Math.max(W,H)*0.75);
  vg.addColorStop(0,'rgba(5,12,20,0)'); vg.addColorStop(1,'rgba(5,12,20,.6)'); g.fillStyle=vg; g.fillRect(0,0,W,H);
  const tg=g.createLinearGradient(0,0,0,140); tg.addColorStop(0,'rgba(5,12,20,.55)'); tg.addColorStop(1,'rgba(5,12,20,0)'); g.fillStyle=tg; g.fillRect(0,0,W,140);
  caption(i,t);
  if(on) requestAnimationFrame(frame); else setTimeout(()=>requestAnimationFrame(frame),500);
}
requestAnimationFrame(frame);
})();
