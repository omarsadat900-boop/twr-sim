// ===================== TWR SİM 3D models (three.js r128) =====================
// Type-specific aircraft and the six ground vehicles. All sizes in metres.
// Frame: nose / front toward -Z, right wing toward +X, up = +Y, origin on the ground under the reference point.
// userData: {gear: Group (retractable gear), props: [Mesh], lights: {name:[x,y,z]}, flashers: [{m,on,off,ph,rate}], spec}
const MODELS = (()=>{
  const mats={};
  const M=(c,basic)=>{ const k=c+(basic?'b':''); if(!mats[k]) mats[k]=basic?new THREE.MeshBasicMaterial({color:c}):new THREE.MeshLambertMaterial({color:c}); return mats[k]; };
  const WHITE='#f3f4f6', GREY='#a9b0b8', DARK='#262c33', GLASS='#1b2633', TYRE='#151515', METAL='#c3c7cc';

  // ---------- geometry helpers ----------
  // hexahedron from 4 planform corners (x,z) with per-corner thickness, centred on y
  function slab(P,T,y0){ // P: 4x[x,z] (root-front, tip-front, tip-back, root-back), T: 4 thicknesses
    const v=[]; P.forEach((p,i)=>v.push([p[0],y0+T[i]/2,p[1]])); P.forEach((p,i)=>v.push([p[0],y0-T[i]/2,p[1]]));
    const f=[[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
    const pos=[]; f.forEach(t=>t.forEach(i=>pos.push(...v[i])));
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.computeVertexNormals(); return g; }
  // one wing half: root at x=xr, chord cr, leading edge at z=zr; tip at x=xr+s, swept back by sw (m), chord ct, raised by dh (m)
  function wingHalf(o,side){
    const s=side, xr=o.xr*s, xt=(o.xr+o.s)*s, zr=o.zr, zt=o.zr+o.sw;
    const g=slab([[xr,zr],[xt,zt],[xt,zt+o.ct],[xr,zr+o.cr]],[o.tr,o.tt,o.tt*0.6,o.tr*0.6],0);
    // dihedral: raise the tip
    const p=g.attributes.position; for(let i=0;i<p.count;i++){ const x=Math.abs(p.getX(i)); p.setY(i,p.getY(i)+(x-o.xr)/o.s*o.dh); } g.computeVertexNormals();
    return g; }
  // body of revolution along Z: prof = [[z, r], ...] from nose (negative z) to tail; up = per-point vertical offset of the centre
  function lathe(prof,seg){ const pts=prof.map(([z,r])=>new THREE.Vector2(Math.max(0.001,r),z)); const g=new THREE.LatheGeometry(pts,seg||16); g.rotateX(Math.PI/2); g.scale(1,1,1);
    // after rotateX(+90°) the lathe Y axis becomes +Z; flip so first profile point is most negative z
    return g; }
  function shiftUp(g,fn){ const p=g.attributes.position; for(let i=0;i<p.count;i++){ p.setY(i,p.getY(i)+fn(p.getZ(i))); } g.computeVertexNormals(); return g; }
  function cyl(r1,r2,len,seg,mat){ const g=new THREE.CylinderGeometry(r1,r2,len,seg||14); g.rotateX(Math.PI/2); return new THREE.Mesh(g,mat); }
  function box(w,h,l,mat){ return new THREE.Mesh(new THREE.BoxGeometry(w,h,l),mat); }
  function wheel(r,w){ const g=new THREE.CylinderGeometry(r,r,w,14); g.rotateZ(Math.PI/2); return new THREE.Mesh(g,M(TYRE)); }

  // ---------- aircraft specs ----------
  // L length, R fuselage radius, zw wing LE root position (from nose, m), wing: span, cr, ct, sweep(m), dh, tr; tail: T (T-tail), fin h, ht span
  const S={
    C172:{name:'Cessna 172',L:8.3,R:0.62,hw:'high',wing:{span:11,cr:1.6,ct:1.1,sw:0.1,dh:0.15,tr:0.18,zw:2.2},fin:{h:1.6,cr:1.5,ct:0.8,sw:0.9},ht:{span:3.4,cr:1.1,ct:0.7,sw:0.2},T:false,
      eng:{type:'nose'},gear:{fixed:true,track:2.5,main:3.3,nose:0.9,h:1.1,wr:0.28,mainCount:1},tailUp:0.25,box:true},
    BE40:{name:'Beechcraft 400',L:14.8,R:0.85,hw:'low',wing:{span:13.3,cr:2.6,ct:1.1,sw:1.2,dh:0.4,tr:0.32,zw:6.2},fin:{h:2.9,cr:2.6,ct:1.4,sw:1.9},ht:{span:5.0,cr:1.3,ct:0.7,sw:0.9},T:true,
      eng:{type:'rear',n:2,len:3.0,r:0.48,z:10.3,x:1.45,y:0.55},gear:{track:2.9,main:7.5,nose:2.2,h:1.25,wr:0.3,mainCount:1},tailUp:0.45},
    GLF4:{name:'Gulfstream IV',L:26.9,R:1.25,hw:'low',wing:{span:23.7,cr:4.6,ct:1.5,sw:4.6,dh:0.9,tr:0.5,zw:10.6},fin:{h:4.4,cr:4.0,ct:2.0,sw:3.2},ht:{span:9.8,cr:2.2,ct:1.0,sw:2.3},T:true,
      eng:{type:'rear',n:2,len:5.0,r:0.72,z:18.6,x:2.25,y:0.75},gear:{track:4.2,main:13.3,nose:3.0,h:1.6,wr:0.45,mainCount:2},tailUp:0.6,winglet:{h:1.7,type:'jet'}},
    GLF5:{name:'Gulfstream V',L:29.4,R:1.28,hw:'low',wing:{span:28.5,cr:5.0,ct:1.5,sw:5.6,dh:1.0,tr:0.5,zw:11.4},fin:{h:4.8,cr:4.2,ct:2.0,sw:3.4},ht:{span:10.5,cr:2.3,ct:1.0,sw:2.4},T:true,
      eng:{type:'rear',n:2,len:5.4,r:0.75,z:20.3,x:2.35,y:0.8},gear:{track:4.3,main:14.6,nose:3.1,h:1.7,wr:0.46,mainCount:2},tailUp:0.6,winglet:{h:2.0,type:'jet'}},
    DH8D:{name:'Dash 8 Q400',L:32.8,R:1.35,hw:'high',wing:{span:28.4,cr:3.2,ct:1.5,sw:0.5,dh:-0.2,tr:0.5,zw:13.0},fin:{h:6.2,cr:5.0,ct:2.4,sw:4.0},ht:{span:9.0,cr:2.0,ct:1.2,sw:1.4},T:true,
      eng:{type:'prop',n:2,len:6.2,r:0.65,x:4.2,prop:4.1,blades:6},gear:{track:8.4,main:14.8,nose:2.6,h:2.0,wr:0.5,mainCount:2},tailUp:0.9},
    B738:{name:'Boeing 737-800',L:39.5,R:1.88,hw:'low',wing:{span:35.8,cr:7.3,ct:1.3,sw:7.6,dh:1.6,tr:0.8,zw:14.4},fin:{h:7.6,cr:6.5,ct:2.2,sw:5.5},ht:{span:14.4,cr:3.6,ct:1.2,sw:3.3},T:false,
      eng:{type:'fan',n:2,x:[4.9],len:4.0,r:0.98,z:12.9,y:-1.6},gear:{track:5.7,main:21.2,nose:4.0,h:2.6,wr:0.56,mainCount:2},tailUp:1.4,winglet:{h:2.5,type:'blended'}},
    B763:{name:'Boeing 767',L:54.9,R:2.51,hw:'low',wing:{span:47.6,cr:9.0,ct:2.4,sw:9.4,dh:2.0,tr:1.1,zw:20.2},fin:{h:9.2,cr:8.0,ct:2.8,sw:6.6},ht:{span:18.6,cr:4.6,ct:1.6,sw:4.4},T:false,
      eng:{type:'fan',n:2,x:[7.6],len:5.0,r:1.35,z:17.5,y:-2.1},gear:{track:9.3,main:29.0,nose:5.0,h:3.0,wr:0.65,mainCount:4},tailUp:1.8},
    B744:{name:'Boeing 747',L:70.7,R:3.25,hw:'low',wing:{span:64.4,cr:14.0,ct:3.8,sw:16.0,dh:2.4,tr:1.5,zw:26.0},fin:{h:12.5,cr:11.0,ct:3.6,sw:9.5},ht:{span:22.2,cr:6.6,ct:2.0,sw:6.4},T:false,
      eng:{type:'fan',n:4,x:[11.9,21.0],len:5.5,r:1.35,z:22.0,y:-2.4},gear:{track:11.0,main:37.0,nose:6.0,h:3.4,wr:0.65,mainCount:4,bodyGear:true},tailUp:2.0,hump:true,winglet:{h:1.8,type:'jet'}},
    A320:{name:'Airbus A320',L:37.6,R:1.98,hw:'low',wing:{span:35.8,cr:7.0,ct:1.5,sw:7.2,dh:1.6,tr:0.8,zw:13.8},fin:{h:6.6,cr:6.0,ct:2.4,sw:4.8},ht:{span:12.5,cr:3.4,ct:1.2,sw:3.0},T:false,
      eng:{type:'fan',n:2,x:[5.75],len:4.3,r:1.05,z:11.9,y:-1.9},gear:{track:7.6,main:19.5,nose:5.1,h:2.9,wr:0.58,mainCount:2},tailUp:1.4,winglet:{h:2.4,type:'sharklet'}},
    A310:{name:'Airbus A310',L:46.7,R:2.82,hw:'low',wing:{span:43.9,cr:8.4,ct:2.2,sw:8.6,dh:1.8,tr:1.0,zw:17.0},fin:{h:8.4,cr:7.6,ct:2.6,sw:6.2},ht:{span:16.3,cr:4.2,ct:1.4,sw:4.0},T:false,
      eng:{type:'fan',n:2,x:[7.2],len:5.0,r:1.35,z:14.6,y:-2.4},gear:{track:9.6,main:24.0,nose:4.8,h:3.1,wr:0.62,mainCount:4},tailUp:1.8,winglet:{h:1.3,type:'fence'}},
    A359:{name:'Airbus A350',L:66.8,R:2.98,hw:'low',wing:{span:64.8,cr:13.0,ct:2.6,sw:15.5,dh:3.2,tr:1.5,zw:24.5},fin:{h:11.0,cr:10.0,ct:3.6,sw:8.0},ht:{span:19.5,cr:5.6,ct:1.8,sw:5.2},T:false,
      eng:{type:'fan',n:2,x:[10.5],len:6.2,r:1.6,z:21.5,y:-2.7},gear:{track:10.6,main:35.0,nose:6.0,h:3.4,wr:0.68,mainCount:4},tailUp:2.0,winglet:{h:4.2,type:'curved'}},
  };
  // ---------- liveries, painted after the reference photos the user sent ----------
  // fuselage canvas: x = round the body (0 bottom, .25 right side, .5 top, .75 left side), y = nose (0) -> tail (1)
  // fin canvas: x = front (0) -> rear (1) of the fin, y = root (0) -> tip (1)
  const NAVY='#0b2a5b', BBLUE='#1d4f91', BLT='#4f8fd6';
  const LIV={
    C172:{belly:null, cheat:['#1d3f8f',0.255,0.275], win:'ga', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#1d3f8f'; c.beginPath(); c.moveTo(0,H*0.75); c.lineTo(W,H*0.45); c.lineTo(W,H*0.62); c.lineTo(0,H*0.9); c.fill(); }},
    BE40:{belly:null, cheat:['#24346b',0.24,0.262], cheat2:['#c9a227',0.264,0.272], win:'bizjet', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#24346b'; c.fillRect(0,H*0.70,W,H*0.08); c.fillStyle='#c9a227'; c.fillRect(0,H*0.79,W,H*0.025); }},
    GLF4:{belly:null, cheat:['#3a3f47',0.235,0.25], cheat2:['#9b1c24',0.252,0.258], win:'gulf', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#3a3f47'; c.fillRect(0,H*0.12,W,H*0.05); c.fillStyle='#9b1c24'; c.fillRect(0,H*0.18,W,H*0.02); }},
    GLF5:{belly:null, cheat:['#3a3f47',0.235,0.25], cheat2:['#9b1c24',0.252,0.258], win:'gulf', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#3a3f47'; c.fillRect(0,H*0.12,W,H*0.05); c.fillStyle='#9b1c24'; c.fillRect(0,H*0.18,W,H*0.02); }},
    DH8D:{belly:null, win:'prop', eng:'#ffffff', titles:'#1f7a3a', fin:(c,W,H)=>{ // white fin, green-yellow-red sweep
      [['#1f8a3b',0.10],['#f5c400',0.24],['#d6202a',0.38]].forEach(([col,o])=>{ c.fillStyle=col; c.beginPath(); c.moveTo(W*(0.05+o),0); c.lineTo(W*(0.2+o),0); c.lineTo(W,H*(0.9-o*1.6)); c.lineTo(W,H*(0.78-o*1.6)); c.fill(); }); }},
    B738:{belly:[BBLUE,0.215], stripe:[BLT,0.215,0.235], win:'jet', eng:BBLUE, fin:(c,W,H)=>{ c.fillStyle=BBLUE; c.fillRect(0,0,W,H); c.fillStyle=BLT; c.beginPath(); c.moveTo(0,H*0.35); c.quadraticCurveTo(W*0.5,H*0.2,W,H*0.55); c.lineTo(W,H*0.65); c.quadraticCurveTo(W*0.5,H*0.3,0,H*0.45); c.fill(); }},
    B744:{belly:[BBLUE,0.215], stripe:[BLT,0.215,0.235], win:'jet', eng:BBLUE, fin:(c,W,H)=>{ c.fillStyle=BBLUE; c.fillRect(0,0,W,H); c.fillStyle=BLT; c.beginPath(); c.moveTo(0,H*0.35); c.quadraticCurveTo(W*0.5,H*0.2,W,H*0.55); c.lineTo(W,H*0.65); c.quadraticCurveTo(W*0.5,H*0.3,0,H*0.45); c.fill(); }},
    B763:{belly:[NAVY,0.2], stripe:['#ffffff',0.2,0.205], win:'jet', eng:NAVY, fin:(c,W,H)=>{ c.fillStyle=NAVY; c.fillRect(0,0,W,H); c.fillStyle='#c8102e'; c.beginPath(); c.moveTo(W*0.35,0); c.lineTo(W,0); c.lineTo(W,H); c.lineTo(W*0.75,H); c.fill(); c.fillStyle='#e03a3e'; c.beginPath(); c.moveTo(W*0.55,0); c.lineTo(W,0); c.lineTo(W,H*0.6); c.fill(); }},
    A320:{belly:null, win:'jet', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#ffffff'; c.fillRect(0,0,W,H); [['#00205b',0.0],['#2c7cc1',0.1],['#7fb8e6',0.2]].forEach(([col,o])=>{ c.fillStyle=col; c.beginPath(); c.moveTo(0,H*(0.05+o)); c.quadraticCurveTo(W*0.6,H*(0.0+o),W,H*(0.35+o)); c.lineTo(W,H*(0.43+o)); c.quadraticCurveTo(W*0.6,H*(0.08+o),0,H*(0.12+o)); c.fill(); }); }},
    A310:{belly:null, cheat:['#1aa0c8',0.25,0.258], win:'jet', eng:'#ffffff', fin:(c,W,H)=>{ c.fillStyle='#ffffff'; c.fillRect(0,0,W,H); c.fillStyle='#0d3b8c';   // big star on the fin
      const cx=W*0.62, cy=H*0.42, R1=H*0.3, R2=H*0.12; c.beginPath(); for(let i=0;i<10;i++){ const r=i%2?R2:R1, t=-Math.PI/2+i*Math.PI/5; c.lineTo(cx+Math.cos(t)*r*0.9,cy-Math.sin(t)*r); } c.fill(); c.fillStyle='#1aa0c8'; c.fillRect(0,0,W,H*0.08); }},
    A359:{belly:null, carbon:0.55, win:'jet', eng:'#ffffff', fin:(c,W,H)=>{ carbon(c,W,H,0); }},
  };
  function carbon(c,W,H,x0){ c.fillStyle='#262b33'; c.fillRect(x0,0,W-x0,H); c.strokeStyle='rgba(190,200,215,.35)'; c.lineWidth=2; const s=26;
    for(let x=x0-H;x<W;x+=s){ c.beginPath(); c.moveTo(x,0); c.lineTo(x+H,H); c.stroke(); c.beginPath(); c.moveTo(x+H,0); c.lineTo(x,H); c.stroke(); } }
  const texCache={};
  function canvasTex(key,w,h,paint){ if(texCache[key]) return texCache[key]; if(typeof document==='undefined') return null;
    const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const c=cv.getContext('2d'); paint(c,w,h);
    const t=new THREE.CanvasTexture(cv); t.anisotropy=4; texCache[key]=t; return t; }
  // paint the fuselage: belly colour, stripes, passenger windows, cockpit windows, doors
  function paintBody(type,s,nl){ const lv=LIV[type]||LIV.A320, L=s.L;
    return canvasTex('body_'+type,512,2048,(c,W,H)=>{
      const band=(u0,u1,v0,v1,col)=>{ c.fillStyle=col; c.fillRect(u0*W,v0*H,(u1-u0)*W,(v1-v0)*H); c.fillRect((1-u1)*W,v0*H,(u1-u0)*W,(v1-v0)*H); };
      c.fillStyle='#f4f5f7'; c.fillRect(0,0,W,H);
      if(lv.carbon){ c.save(); c.beginPath(); c.rect(0,lv.carbon*H,W,H); c.clip(); carbon(c,W,H,0); c.restore();
        const g=c.createLinearGradient(0,(lv.carbon-0.06)*H,0,lv.carbon*H); g.addColorStop(0,'rgba(38,43,51,0)'); g.addColorStop(1,'rgba(38,43,51,1)'); c.fillStyle=g; c.fillRect(0,(lv.carbon-0.06)*H,W,0.06*H); }
      if(lv.belly){ c.fillStyle=lv.belly[0]; c.fillRect(0,0.02*H,lv.belly[1]*W,0.96*H); c.fillRect((1-lv.belly[1])*W,0.02*H,lv.belly[1]*W,0.96*H); }
      if(lv.stripe) band(lv.stripe[1],lv.stripe[2],0.03,0.97,lv.stripe[0]);
      if(lv.cheat) band(lv.cheat[1],lv.cheat[2],0.04,0.96,lv.cheat[0]);
      if(lv.cheat2) band(lv.cheat2[1],lv.cheat2[2],0.05,0.95,lv.cheat2[0]);
      // passenger windows
      const kind=lv.win, pitch=kind==='gulf'?1.05:kind==='bizjet'?0.9:kind==='prop'?0.82:kind==='ga'?9:0.53, ww=kind==='gulf'?0.55:kind==='bizjet'?0.42:0.26, wh=kind==='gulf'?0.026:kind==='prop'||kind==='bizjet'?0.022:0.018;
      const uw=kind==='ga'?0.33:0.305, v0=(nl*1.15+ (kind==='jet'?2.2:0.6))/L, v1=kind==='ga'?0:(kind==='prop'?0.78:kind==='gulf'||kind==='bizjet'?0.62:0.84);
      c.fillStyle=kind==='ga'?'#25313c':'#28323d';
      if(kind==='ga'){ band(0.29,0.43,1.0/L,3.4/L,'#2a3a48'); }
      else for(let z=v0*L; z<v1*L; z+=pitch){ const v=z/L; if(lv.carbon&&v>lv.carbon) c.fillStyle='#9aa6b5'; else c.fillStyle='#28323d';
        c.fillRect((uw-wh/2)*W,v*H,wh*W,ww/L*H); c.fillRect((1-uw-wh/2)*W,v*H,wh*W,ww/L*H); }
      // cockpit windows: dark band over the nose top
      c.fillStyle='#1c2530'; const cv0=(nl*0.55)/L, cv1=(nl*0.82)/L;
      c.beginPath(); c.moveTo(0.34*W,cv1*H); c.lineTo(0.40*W,cv0*H); c.lineTo(0.60*W,cv0*H); c.lineTo(0.66*W,cv1*H); c.fill();
      // doors (outline) for airliners
      if(kind==='jet'||kind==='prop'){ c.strokeStyle='rgba(90,100,112,.8)'; c.lineWidth=2; for(const vd of [(nl*1.15+0.4)/L,0.93]) for(const u of [0.27,0.73]){ c.strokeRect((u-0.035)*W,vd*H,0.07*W,1.0/L*H); } }
      if(lv.titles){ band(0.33,0.36,0.12,0.30,lv.titles); }
    }); }
  function paintFin(type){ const lv=LIV[type]||LIV.A320; return canvasTex('fin_'+type,512,512,(c,W,H)=>{ c.fillStyle='#f4f5f7'; c.fillRect(0,0,W,H); c.save(); c.translate(0,H); c.scale(1,-1); lv.fin(c,W,H); c.restore(); }); }
  // planar UVs over the bounding box (u along z, v along y) for fins
  function boxUV(g,flipU){ g.computeBoundingBox(); const b=g.boundingBox, p=g.attributes.position, uv=[];
    for(let i=0;i<p.count;i++){ const u=(p.getZ(i)-b.min.z)/((b.max.z-b.min.z)||1), v=(p.getY(i)-b.min.y)/((b.max.y-b.min.y)||1); uv.push(flipU?1-u:u,v); }
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); return g; }
  const WINGC='#d9dde2';
  // turbofan nacelle: intake lip, fat body, tapering cowl, exhaust cone; axis along z, intake toward -z
  function nacelle(r,len,col){ const g=new THREE.Group(), body=M(col);
    const prof=[[0,r*0.86],[len*0.04,r*0.97],[len*0.12,r],[len*0.45,r*0.98],[len*0.8,r*0.78],[len*0.92,r*0.66]];
    const geo=lathe(prof.map(([z,rr])=>[z-len/2,rr]),20); const n=new THREE.Mesh(geo,body); g.add(n);
    const lip=new THREE.Mesh(new THREE.TorusGeometry(r*0.9,r*0.07,8,24),M('#c9ced4')); lip.position.z=-len/2+0.02; g.add(lip);
    const fan=new THREE.Mesh(new THREE.CircleGeometry(r*0.86,20),M('#20262c')); fan.rotation.y=Math.PI; fan.position.z=-len/2+len*0.08; g.add(fan);
    const sp=new THREE.Mesh(new THREE.ConeGeometry(r*0.26,r*0.5,14),M('#c3c7cc')); sp.rotation.x=-Math.PI/2; sp.position.z=-len/2+len*0.08-r*0.2; g.add(sp);
    const ex=new THREE.Mesh(new THREE.ConeGeometry(r*0.42,len*0.28,14),M('#6b7178')); ex.rotation.x=Math.PI/2; ex.position.z=len/2-len*0.08+len*0.1; g.add(ex);
    return g; }

  function aircraft(type,airline,cs){
    const s=S[type]||S.A320, g=new THREE.Group(), lv=LIV[type]||LIV.A320;
    const L=s.L, R=s.R, z0=-L/2; // nose at z0
    const nl=Math.min(L*0.13,R*(s.box?2.2:2.4)), tl=L*0.3;
    const bodyTex=paintBody(type,s,nl), finTex=paintFin(type);
    const body=bodyTex?new THREE.MeshLambertMaterial({map:bodyTex}):M(WHITE), finM=finTex?new THREE.MeshLambertMaterial({map:finTex}):M('#2f5d9e'), wingM=M(WINGC);
    // ---- fuselage (rounded nose, cylinder, tail cone with upsweep)
    const prof=[];
    for(let i=0;i<=10;i++){ const t=i/10; prof.push([z0+nl*t, R*Math.pow(1-(1-t)*(1-t),0.62)*(s.box?0.95:1)]); }
    prof.push([z0+L*0.5,R]); prof.push([z0+L-tl,R]);
    for(let i=1;i<=10;i++){ const t=i/10; prof.push([z0+L-tl+tl*t, R*(1-0.84*t*t)]); }
    const fg=lathe(prof,28); shiftUp(fg,z=>{ const t=(z-(z0+L-tl))/tl; return t>0?t*t*s.tailUp*R:0; });
    { const p=fg.attributes.position, uv=[]; for(let i=0;i<p.count;i++){ const a=Math.atan2(p.getX(i),-p.getY(i)); uv.push(((a/(2*Math.PI))+1)%1, 1-(p.getZ(i)-z0)/L); } fg.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); }
    if(bodyTex) bodyTex.flipY=true;
    const fus=new THREE.Mesh(fg,body); const fusY=s.gear.h+R*0.95; fus.position.y=fusY; g.add(fus);
    if(s.hump){ const hp=[]; const hl=L*0.38; for(let i=0;i<=12;i++){ const t=i/12; hp.push([z0+nl*0.45+hl*t, R*0.8*Math.pow(Math.sin(Math.PI*Math.min(1,t*1.6)),0.6)*(t<0.62?1:Math.max(0,1-(t-0.62)/0.38))]); }
      const hg=lathe(hp,18); const h=new THREE.Mesh(hg,M('#f4f5f7')); h.scale.set(0.84,1,1); h.position.y=fusY+R*0.52; g.add(h);
      for(const sd of [-1,1]){ const w=box(0.05,R*0.07,hl*0.55,M('#28323d')); w.position.set(sd*R*0.66,fusY+R*1.05,z0+nl*0.45+hl*0.32); g.add(w); } }
    // ---- wing
    const w=s.wing, half=w.span/2, xr=R*0.75, wo={xr, s:half-xr, cr:w.cr, ct:w.ct, sw:w.sw, dh:w.dh, tr:w.tr, tt:w.tr*0.45, zr:z0+w.zw};
    const wy=s.hw==='high'?fusY+R*0.9:fusY-R*0.62;
    for(const sd of [-1,1]){ const m=new THREE.Mesh(wingHalf(wo,sd),wingM); m.position.y=wy; g.add(m); }
    if(s.hw==='high'&&s.box){ // C172 struts
      for(const sd of [-1,1]){ const st=box(0.08,0.08,1,M(GREY)); const a=new THREE.Vector3(sd*R*0.9,fusY-R*0.6,z0+w.zw+0.5), b=new THREE.Vector3(sd*half*0.55,wy,z0+w.zw+0.5);
        st.position.copy(a.clone().add(b).multiplyScalar(0.5)); st.scale.z=a.distanceTo(b); st.lookAt(b); g.add(st); } }
    if(s.hw==='low'){ const wb=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),M('#eef0f2')); wb.scale.set(R*0.95,R*0.45,w.cr*0.75); wb.position.set(0,fusY-R*0.62,z0+w.zw+w.cr*0.5); g.add(wb); }
    if(s.hw==='high'&&!s.box){ const wb=new THREE.Mesh(new THREE.SphereGeometry(1,16,10),M('#eef0f2')); wb.scale.set(R*0.7,R*0.3,w.cr*0.7); wb.position.set(0,fusY+R*0.85,z0+w.zw+w.cr*0.5); g.add(wb); }
    // winglets
    const tipX=half, tipZ=z0+w.zw+w.sw, tipY=wy+w.dh;
    if(s.winglet){ const wl=s.winglet; for(const sd of [-1,1]){
      const m=new THREE.Mesh(new THREE.BoxGeometry(0.14,wl.h,w.ct*(wl.type==='fence'?0.8:0.6)),type==='A359'?M('#262b33'):type==='A320'?M('#2c7cc1'):lv.eng!=='#ffffff'?M(lv.eng):wingM);
      m.position.set(sd*(tipX+0.05),tipY+wl.h/2*(wl.type==='fence'?0.4:1),tipZ+w.ct*0.55); m.rotation.z=sd*(wl.type==='blended'?-0.2:wl.type==='curved'?-0.35:wl.type==='sharklet'?-0.12:0);
      if(wl.type!=='fence') m.rotation.x=0.25;
      g.add(m); } }
    // ---- tail: fin + horizontal stabiliser
    const f=s.fin, fz=z0+L-f.cr-0.2-(s.T?0.3:0), fy=fusY+R*0.4+s.tailUp*R*0.6;
    const fin=new THREE.Mesh((()=>{ const P=[[0,fz],[f.h,fz+f.sw],[f.h,fz+f.sw+f.ct],[0,fz+f.cr]]; const gg=slab(P,[Math.max(0.12,R*0.18),R*0.1,R*0.07,R*0.12],0); gg.rotateZ(Math.PI/2); return boxUV(gg); })(),finM);
    fin.position.y=fy; g.add(fin);
    // dorsal fillet in front of the fin
    { const df=new THREE.Mesh(slab([[0,fz-f.cr*0.35],[f.h*0.16,fz+f.sw*0.16],[f.h*0.16,fz+f.cr*0.3],[0,fz+f.cr*0.3]],[R*0.2,R*0.1,R*0.1,R*0.2],0),M('#f4f5f7')); df.geometry.rotateZ(Math.PI/2); df.position.y=fy-R*0.05; g.add(df); }
    const h=s.ht, hy=s.T?fy+f.h-0.1:fusY+s.tailUp*R*0.8, hz=s.T?fz+f.sw+f.ct*0.1:z0+L-h.cr-0.6;
    for(const sd of [-1,1]){ const m=new THREE.Mesh(wingHalf({xr:s.T?0:R*0.35,s:h.span/2-(s.T?0:R*0.35),cr:h.cr,ct:h.ct,sw:h.sw,dh:s.T?0:0.4,tr:0.22,tt:0.1,zr:hz},sd),wingM); m.position.y=hy; g.add(m); }
    // ---- engines / props
    const props=[], e=s.eng, lights={}, engC=lv.eng||WHITE;
    if(e.type==='fan'){ for(const ex of e.x) for(const sd of [-1,1]){
      const x=sd*ex, zLe=z0+w.zw+(ex-xr)/(half-xr)*w.sw, ny=wy+(ex-xr)/(half-xr)*w.dh+e.y;
      const n=nacelle(e.r,e.len,engC); n.position.set(x,ny,zLe-e.len*0.42); g.add(n);
      const py=box(0.35,Math.abs(e.y)*0.9,e.len*0.95,M(engC===WHITE?'#e6e9ec':engC)); py.position.set(x,ny+Math.abs(e.y)*0.5,zLe-e.len*0.1); g.add(py); } }
    if(e.type==='rear'){ for(const sd of [-1,1]){ const n=nacelle(e.r,e.len,engC); n.position.set(sd*(R+e.r*0.95),fusY+e.y,z0+e.z); g.add(n);
      const py=box(e.r*1.2,0.22,e.len*0.55,M('#eef0f2')); py.position.set(sd*(R*0.85+e.r*0.3),fusY+e.y,z0+e.z+e.len*0.05); g.add(py); } }
    if(e.type==='prop'){ for(const sd of [-1,1]){ const x=sd*e.x, zLe=z0+w.zw;
      const n=lathe([[-e.len*0.5,e.r*0.35],[-e.len*0.42,e.r*0.85],[-e.len*0.2,e.r],[e.len*0.2,e.r*0.95],[e.len*0.5,e.r*0.35]],16); const nm=new THREE.Mesh(n,M(engC)); nm.scale.y=1.25; nm.position.set(x,wy-e.r*0.5,zLe+e.len*0.18); g.add(nm);
      const sp=cyl(0.01,e.r*0.42,0.9,14,M('#e6e9ec')); sp.position.set(x,wy-e.r*0.45,zLe-e.len*0.32-0.45); g.add(sp);
      const pr=new THREE.Group(); for(let b=0;b<e.blades;b++){ const bl=box(0.26,e.prop/2,0.06,M(DARK)); bl.position.y=e.prop/4; const hb=new THREE.Group(); hb.add(bl); hb.rotation.z=b*Math.PI*2/e.blades; pr.add(hb); }
      pr.position.set(x,wy-e.r*0.45,zLe-e.len*0.32-0.2); g.add(pr); props.push(pr); } }
    if(e.type==='nose'){ const sp=cyl(0.01,0.22,0.5,12,M(GREY)); sp.position.set(0,fusY,z0-0.15); g.add(sp);
      const pr=new THREE.Group(); for(let b=0;b<2;b++){ const bl=box(0.14,0.95,0.04,M(DARK)); bl.position.y=0.47; const hb=new THREE.Group(); hb.add(bl); hb.rotation.z=b*Math.PI; pr.add(hb); }
      pr.position.set(0,fusY,z0-0.05); g.add(pr); props.push(pr); }
    // ---- landing gear (group so it can retract)
    const gr=new THREE.Group(), G=s.gear, legH=G.h;
    const leg=(x,z,n)=>{ const l=box(0.18*Math.max(1,R/1.5),legH,0.18*Math.max(1,R/1.5),M(METAL)); l.position.set(x,legH/2+G.wr*0.5,z); gr.add(l);
      const pairs=n>=2?[-1,1]:[0]; const rows=n>=4?[-0.7,0.7]:[0];
      for(const r of rows) for(const p of pairs){ const wh=wheel(G.wr,G.wr*0.6); wh.position.set(x+p*G.wr*0.75,G.wr,z+r*G.wr*2.4); gr.add(wh); } };
    leg(0,z0+G.nose,G.mainCount>=2?2:1);
    for(const sd of [-1,1]) leg(sd*G.track/2,z0+G.main,G.mainCount);
    if(G.bodyGear) for(const sd of [-1,1]) leg(sd*G.track*0.28,z0+G.main+1.8,4);
    if(G.fixed){ for(const sd of [-1,1]){ const sp=box(0.3,0.5,0.8,M(WHITE)); sp.position.set(sd*G.track/2,G.wr,z0+G.main); gr.add(sp); } }
    g.add(gr);
    // ---- light anchors (used by the lighting phase)
    lights.navL=[-tipX,tipY,tipZ+w.ct*0.3]; lights.navR=[tipX,tipY,tipZ+w.ct*0.3]; lights.tail=[0,fusY+s.tailUp*R,z0+L];
    lights.beaconTop=[0,fusY+R*(s.hump?1.6:1.02),z0+L*0.5]; lights.beaconBot=[0,fusY-R*1.02,z0+L*0.45];
    lights.strobeL=lights.navL.slice(); lights.strobeR=lights.navR.slice(); lights.landing=[0,G.wr*2+legH*0.6,z0+G.nose-0.2]; lights.taxi=lights.landing.slice();
    g.userData={gear:gr,gearFixed:!!G.fixed,props,lights,spec:s,flashers:[]};
    // real-type 3D model (glTF) when one is loaded: hide the hand-built airframe, keep the retractable gear and light anchors
    if(GLB[type]){ const T=GLB[type], own=T.userData.hasGear;
      for(const c of g.children) if(own||c!==gr) c.visible=false;
      const m=T.clone(); applyLivery(m,type,airline,cs); m.position.set(0,own?0:fusY-R,z0); g.add(m); g.userData.glb=true;
      if(own){ g.userData.gear=m.getObjectByName('gear'); g.userData.glbGear=true; const lg=[]; g.userData.gear.traverse(o=>{ if(o.name==='gleg') lg.push(o); }); g.userData.legs=lg; g.userData.gdoor=g.userData.gear.getObjectByName('gdoor'); }
      g.userData.wheels=(T.userData.wheels||[]).map(w=>({n:m.getObjectByName(w.name),r:w.r})).filter(w=>w.n); g.userData.nsteer=m.getObjectByName('nsteer');
      const pr=[], fans=[], blur=[]; m.traverse(o=>{ if(o.name==='prop3d') pr.push(o); else if(o.name==='fan3d') fans.push(o); });
      for(const p of pr){ const d=new THREE.Mesh(new THREE.CircleGeometry(p.userData.r,32),new THREE.MeshBasicMaterial({map:blurTex(),transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}));
        d.position.copy(p.position); d.position.z=p.userData.zc; d.visible=false; p.parent.add(d); blur.push(d); }
      if(pr.length){ g.userData.props=pr; g.userData.blur=blur; } g.userData.fans=fans; const spl=[]; m.traverse(o=>{ if(o.name==='spoiler') spl.push(o); }); g.userData.spoilers=spl; }
    return g;
  }
  // ---------- engines of the glTF models (Omar 2026-12-04: engines must turn after Start-Up) ----------
  // Measured on each model file in aircraft space (x right, y up from the wheels, z from the nose tip back), metres at length Lr.
  // fan: [x, y, z of the intake lip, intake radius] for the right-hand engines (mirrored to the left).
  // prop: the model's own blades are cut out of the body (triangles inside the slab z0..z1 and between radii r0..r1 of the hub)
  //       and turned about the hub axis.
  const ENG3D={
    A320:{Lr:37.6,fan:[[5.76,2.35,11.41,0.93]]},  B738:{Lr:39.5,fan:[[5.21,1.94,13.71,0.88]]},
    B763:{Lr:54.9,fan:[[7.81,1.93,19.82,1.24]]},  A310:{Lr:46.7,fan:[[7.66,2.59,12.71,1.28]]},
    B744:{Lr:70.7,fan:[[11.05,2.99,25.3,1.4],[19.51,4.08,33.3,1.4]]},   /* 2026-12-08: FlightGear 747-8i model (GPL) scaled to 747-400 length */
    A359:{Lr:66.8,fan:[[10.34,3.36,22.6,1.65]]},   /* 2026-12-08: FlightGear A350XWB-900 model (GPL), levelled on its gear */
    BE40:{Lr:14.8,fan:[[1.45,1.95,8.25,0.42]]},  GLF5:{Lr:29.4,fan:[[2.05,3.0,18.05,0.7]]},  GLF4:{Lr:29.4,fan:[[2.05,3.0,18.05,0.7]]},
    DH8D:{Lr:32.8,prop:{hub:[4.4,3.22],z0:10.8,z1:11.22,r0:0.15,r1:2.3,blades:6}},
    C172:{Lr:8.3,prop:{hub:[0,1.32],z0:-0.2,z1:0.12,r0:0.06,r1:1.15,blades:2}},
  };
  // cut the propeller blades out of the model (template, aircraft space) into their own meshes, one group per hub
  function cutProps(type,root,k){ const E=ENG3D[type]; if(!E||!E.prop) return []; const P=E.prop, f=k, hubs=P.hub[0]?[P.hub[0],-P.hub[0]]:[0];
    const out=hubs.map(hx=>({hx:hx*f,hy:P.hub[1]*f,parts:[]})); const a=new THREE.Vector3(), b=new THREE.Vector3(), c=new THREE.Vector3(), nm=new THREE.Matrix3();
    root.updateMatrixWorld(true);
    root.traverse(o=>{ if(!o.isMesh) return; const g=o.geometry, pos=g.attributes.position, nor=g.attributes.normal, uv=g.attributes.uv;
      const idx=g.index?g.index.array:null, nt=(idx?idx.length:pos.count)/3, keep=[]; let cut=0; nm.getNormalMatrix(o.matrixWorld);
      const buf=out.map(()=>({p:[],n:[],u:[]}));
      for(let t=0;t<nt;t++){ const i0=idx?idx[t*3]:t*3, i1=idx?idx[t*3+1]:t*3+1, i2=idx?idx[t*3+2]:t*3+2;
        a.fromBufferAttribute(pos,i0).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(pos,i1).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(pos,i2).applyMatrix4(o.matrixWorld);
        let hit=-1;
        for(let h=0;h<out.length&&hit<0;h++){ const H=out[h], r=v=>Math.hypot(v.x-H.hx,v.y-H.hy);
          const zin=Math.min(a.z,b.z,c.z)>P.z0*f&&Math.max(a.z,b.z,c.z)<P.z1*f, rmax=Math.max(r(a),r(b),r(c))<P.r1*f, rc=Math.hypot((a.x+b.x+c.x)/3-H.hx,(a.y+b.y+c.y)/3-H.hy)>P.r0*f;
          if(zin&&rmax&&rc) hit=h; }
        if(hit<0){ keep.push(i0,i1,i2); continue; } cut++; const B=buf[hit], H=out[hit];
        for(const [v,i] of [[a,i0],[b,i1],[c,i2]]){ B.p.push(v.x-H.hx,v.y-H.hy,v.z);
          if(nor){ const n=new THREE.Vector3().fromBufferAttribute(nor,i).applyMatrix3(nm).normalize(); B.n.push(n.x,n.y,n.z); }
          if(uv) B.u.push(uv.getX(i),uv.getY(i)); } }
      if(!cut) return;
      g.setIndex(keep);
      buf.forEach((B,h)=>{ if(!B.p.length) return; const ng=new THREE.BufferGeometry(); ng.setAttribute('position',new THREE.Float32BufferAttribute(B.p,3));
        if(B.n.length) ng.setAttribute('normal',new THREE.Float32BufferAttribute(B.n,3)); else ng.computeVertexNormals();
        if(B.u.length) ng.setAttribute('uv',new THREE.Float32BufferAttribute(B.u,2));
        out[h].parts.push(new THREE.Mesh(ng,o.material)); }); });
    return out.filter(H=>H.parts.length).map(H=>{ const grp=new THREE.Group(); grp.name='prop3d'; H.parts.forEach(m=>grp.add(m)); grp.position.set(H.hx,H.hy,0); grp.userData.r=P.r1*f; grp.userData.zc=(P.z0+P.z1)/2*f; grp.userData.blades=P.blades; return grp; }); }
  // turbofan face: dark fan blades with light leading edges, and a spinner with the white spiral mark, both turning
  let FANTEX=null, SPINTEX=null;
  function fanTex(){ if(FANTEX) return FANTEX; const c=document.createElement('canvas'); c.width=c.height=256; const x=c.getContext('2d'), R=128;
    x.fillStyle='#15191d'; x.beginPath(); x.arc(R,R,R,0,7); x.fill();
    for(let i=0;i<18;i++){ const a=i*Math.PI*2/18; x.save(); x.translate(R,R); x.rotate(a);
      x.fillStyle='#8a939c'; x.beginPath(); x.moveTo(0,0); x.quadraticCurveTo(R*0.55,-R*0.08,R*0.98,-R*0.02); x.lineTo(R*0.98,R*0.1); x.quadraticCurveTo(R*0.5,R*0.1,0,0); x.fill();
      x.fillStyle='#c9d0d6'; x.fillRect(R*0.3,-R*0.03,R*0.68,R*0.035); x.restore(); }
    x.strokeStyle='#30363c'; x.lineWidth=6; x.beginPath(); x.arc(R,R,R-3,0,7); x.stroke();
    FANTEX=new THREE.CanvasTexture(c); return FANTEX; }
  function spinTex(){ if(SPINTEX) return SPINTEX; const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d');
    x.fillStyle='#3a4047'; x.fillRect(0,0,128,128); x.strokeStyle='#ffffff'; x.lineWidth=22; x.lineCap='butt';   // one white stripe that wraps once round the cone: the spiral mark
    for(const o of [-128,0,128]){ x.beginPath(); x.moveTo(o,128); x.lineTo(o+128,0); x.stroke(); }
    SPINTEX=new THREE.CanvasTexture(c); return SPINTEX; }
  const FANMAT={};
  function fanFace(r){ const g=new THREE.Group(); g.name='fan3d';
    if(!FANMAT.f){ FANMAT.f=new THREE.MeshBasicMaterial({map:fanTex(),side:THREE.DoubleSide}); FANMAT.s=new THREE.MeshLambertMaterial({map:spinTex(),side:THREE.DoubleSide}); }
    const d=new THREE.Mesh(new THREE.CircleGeometry(r*0.9,28),FANMAT.f); d.rotation.y=Math.PI; g.add(d);
    const sp=new THREE.Mesh(new THREE.ConeGeometry(r*0.3,r*0.55,18,1,true),FANMAT.s); sp.rotation.x=-Math.PI/2; sp.position.z=-r*0.27; g.add(sp);
    g.userData.fan=true; return g; }
  // propeller blur disc: faint, grows with speed so a turning propeller reads from the tower
  let BLURTEX=null; function blurTex(){ if(BLURTEX) return BLURTEX; const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'), gr=x.createRadialGradient(64,64,6,64,64,64);
    gr.addColorStop(0,'rgba(40,44,48,0.9)'); gr.addColorStop(0.75,'rgba(40,44,48,0.55)'); gr.addColorStop(0.93,'rgba(230,230,230,0.6)'); gr.addColorStop(1,'rgba(40,44,48,0)'); x.fillStyle=gr; x.fillRect(0,0,128,128); BLURTEX=new THREE.CanvasTexture(c); return BLURTEX; }
  // ---------- retractable gear of the glTF models (Omar 2026-12-08: the gear must not vanish at once) ----------
  // The model's gear is one mesh. It is cut here into legs, one per wheel set (nose, left and right main, the 747's body
  // gear), each turning about a hinge at the top of its leg: the nose leg folds forward, main legs fold in toward the
  // fuselage (Dash 8: forward into the nacelles, 747 body gear: aft). The tower turns them with the pilot screen's gear
  // value (6 s travel). Leg groups are named 'gleg', userData {ax: hinge axis in the gear's own frame, ang, nose}.
  function splitGear(type,piv,gearN,wl){ piv.updateMatrixWorld(true);
    const V=THREE.Vector3, cz=w=>new THREE.Box3().setFromObject(w).getCenter(new V());
    const st=gearN.getObjectByName('nsteer'), nose=wl.filter(w=>st&&w.parent===st), mains=wl.filter(w=>!nose.includes(w));
    const legs=[]; if(nose.length) legs.push({nose:true,w:nose,c:nose.map(cz)});
    // main wheels: per side, sets more than 1.2 m apart across are separate legs
    for(const sd of [-1,1]){ const ws=mains.map(w=>({w,c:cz(w)})).filter(o=>Math.sign(o.c.x)===sd||(sd>0&&o.c.x===0)).sort((p,q)=>Math.abs(p.c.x)-Math.abs(q.c.x));
      let cur=null; for(const o of ws){ if(!cur||Math.abs(o.c.x)-Math.abs(cur.c[cur.c.length-1].x)>1.2){ cur={side:sd,w:[],c:[]}; legs.push(cur); } cur.w.push(o.w); cur.c.push(o.c); } }
    const meshes=[]; if(gearN.isMesh) meshes.push(gearN); gearN.children.forEach(o=>{ if(o.isMesh&&!/^wheel_/.test(o.name)) meshes.push(o); });
    // a model without wheel nodes (A310) keeps its gear whole: it shows/hides at mid-travel as before
    if(!legs.length) return;
    for(const L of legs){ const c=new V(); L.c.forEach(p=>c.add(p)); c.multiplyScalar(1/L.c.length); L.cen=c; L.top=-1e9; L.tri=[]; }
    const sides=legs.filter(L=>!L.nose), inner=sides.length>2?Math.max(...sides.map(L=>Math.abs(L.cen.x)))*0.5:-1;
    // cut every gear mesh's triangles to the nearest leg (horizontal distance to its wheels)
    const a=new V(), b=new V(), cc=new V(), doors=[];
    for(const m of meshes){ const g=m.geometry, P=g.attributes.position, idx=g.index?g.index.array:null, nt=(idx?idx.length:P.count)/3;
      m.updateMatrixWorld(true);
      for(let t=0;t<nt;t++){ const i0=idx?idx[t*3]:t*3, i1=idx?idx[t*3+1]:t*3+1, i2=idx?idx[t*3+2]:t*3+2;
        a.fromBufferAttribute(P,i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(P,i1).applyMatrix4(m.matrixWorld); cc.fromBufferAttribute(P,i2).applyMatrix4(m.matrixWorld);
        const x=(a.x+b.x+cc.x)/3, z=(a.z+b.z+cc.z)/3; let best=null, bd=1e9; for(const L of legs){ const d=Math.hypot(x-L.cen.x,z-L.cen.z); if(d<bd){ bd=d; best=L; } }
        if(bd>2.2){ doors.push([m,i0,i1,i2]); continue; }   /* far from every leg: a gear door on the belly, it stays put and closes */
        best.tri.push([m,i0,i1,i2]); best.top=Math.max(best.top,a.y,b.y,cc.y); } }
    const gq=gearN.getWorldQuaternion(new THREE.Quaternion()).invert(), gi=new THREE.Matrix4().copy(gearN.matrixWorld).invert();
    const mode=type==='DH8D'?'fwd':null;
    for(const L of legs){ if(!L.tri.length&&!L.w.length) continue;
      const hingeW=new V(L.cen.x,Math.max(L.top,L.cen.y),L.cen.z), hingeL=hingeW.clone().applyMatrix4(gi);
      const grp=new THREE.Group(); grp.name='gleg'; grp.position.copy(hingeL); gearN.add(grp); grp.updateMatrixWorld(true);
      const f=L.nose||mode==='fwd'?'fwd':(Math.abs(L.cen.x)<inner?'aft':'in');
      const axW=f==='in'?new V(0,0,1):new V(1,0,0), ang=f==='fwd'?Math.PI/2:f==='aft'?-Math.PI/2:-L.side*Math.PI/2;
      grp.userData={ax:axW.applyQuaternion(gq).normalize().toArray(),ang,nose:!!L.nose};
      triMeshes(grp,L.tri);
      for(const w of L.w) grp.attach(w); if(L.nose&&st) grp.attach(st); }
    if(doors.length){ const d=new THREE.Group(); d.name='gdoor'; gearN.add(d); d.updateMatrixWorld(true); triMeshes(d,doors); }
    // the original gear meshes are now empty (kept so the node and its material stay where the rest of the code expects them)
    for(const m of meshes){ const e=new THREE.BufferGeometry(); e.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,0,0,0,0,0,0],3)); e.setAttribute('normal',new THREE.Float32BufferAttribute([0,1,0,0,1,0,0,1,0],3)); e.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,0,0,0,0],2)); m.geometry=e; } }
  // triangles [mesh,i0,i1,i2] copied into new meshes under grp (in grp's frame), one per source mesh
  function triMeshes(grp,list){ const V=THREE.Vector3;
      const byM=new Map(); for(const T of list){ if(!byM.has(T[0])) byM.set(T[0],[]); byM.get(T[0]).push(T); }
      const toLeg=new THREE.Matrix4().copy(grp.matrixWorld).invert();
      for(const [m,tris] of byM){ const g=m.geometry, P=g.attributes.position, N=g.attributes.normal, U=g.attributes.uv, M4=new THREE.Matrix4().multiplyMatrices(toLeg,m.matrixWorld), NM=new THREE.Matrix3().getNormalMatrix(M4);
        const p=[], n=[], u=[], v=new V();
        for(const T of tris) for(let j=1;j<4;j++){ const i=T[j]; v.fromBufferAttribute(P,i).applyMatrix4(M4); p.push(v.x,v.y,v.z);
          if(N){ v.fromBufferAttribute(N,i).applyMatrix3(NM).normalize(); n.push(v.x,v.y,v.z); } if(U) u.push(U.getX(i),U.getY(i)); }
        const ng=new THREE.BufferGeometry(); ng.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
        if(n.length) ng.setAttribute('normal',new THREE.Float32BufferAttribute(n,3)); else ng.computeVertexNormals(); if(u.length) ng.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));
        grp.add(new THREE.Mesh(ng,m.material)); } }
  // ---------- ground spoilers on the glTF models (Omar 2026-12-08) ----------
  // Panels on the wing's upper surface, ahead of the flaps (58-74% chord), found on the model itself: at stations from the
  // wing root out to ~62% of the half span the upper-surface profile is read from the vertices, giving leading and trailing
  // edge and the surface height. Each panel spans two neighbouring stations and is hinged at its front edge; the tower
  // raises them (userData.up = rotation that lifts the trailing edge). Named 'spoiler'.
  const SPLMAT=new THREE.MeshLambertMaterial({color:'#d4d8dc',side:THREE.DoubleSide});
  function spoilers(type,t,s){ if(type==='C172'||!s.wing) return; const L=s.L, R=s.R||2, half=s.wing.span/2, e=s.eng||{};
    const meshes=[]; t.traverse(o=>{ if(o.isMesh&&o.geometry.attributes.lvp){ let p=o; while(p&&p!==t){ if(p.name==='gear'||/^wheel_/.test(p.name)) return; p=p.parent; } meshes.push(o); } });
    t.updateMatrixWorld(true); const rc=new THREE.Raycaster(), dn=new THREE.Vector3(0,-1,0), o3=new THREE.Vector3();
    const avoid=[]; if(e.type==='prop'||e.type==='rear') for(const x of [].concat(e.x||[])) avoid.push([Math.abs(x),(e.r||1)*1.8]);
    const x0=R*1.15+0.3, x1=half*0.62, n=Math.max(3,Math.min(6,Math.round((x1-x0)/(L*0.045)))), bw=0.2;
    for(const sd of [-1,1]){ const st=[];
      for(let k=0;k<=n;k++){ const xi=x0+(x1-x0)*k/n; if(avoid.some(([ax,ar])=>Math.abs(xi-ax)<ar)){ st.push(null); continue; }
        // upper surface: a ray straight down every 20 cm along the chord
        const B=new Map(); for(let b=Math.ceil(L*0.2/bw);b<=Math.floor(L*0.78/bw);b++){ rc.set(o3.set(sd*xi,60,b*bw),dn); const h=rc.intersectObjects(meshes,false)[0]; if(h) B.set(b,h.point.y); }
        if(B.size<4){ st.push(null); continue; } let cb=null, cy=-1e9; for(const [b,y] of B) if(y>cy){ cy=y; cb=b; }
        let lo=cb, hi=cb; while(B.has(lo-1)&&cy-B.get(lo-1)<1.6) lo--; while(B.has(hi+1)&&cy-B.get(hi+1)<1.6) hi++;
        const c=(hi-lo)*bw; if(c<0.8){ st.push(null); continue; } const yAt=z=>{ const b=Math.round(z/bw); return B.has(b)?B.get(b):cy; };
        const zf=(lo+0.58*(hi-lo))*bw, za=(lo+0.74*(hi-lo))*bw; st.push({f:new THREE.Vector3(sd*xi,yAt(zf)+0.04,zf),a:new THREE.Vector3(sd*xi,yAt(za)+0.04,za)}); }
      for(let k=0;k<n;k++){ const A=st[k], Bq=st[k+1]; if(!A||!Bq) continue;
        const g=new THREE.Group(); g.name='spoiler'; g.position.copy(A.f);
        const p=[0,0,0, Bq.f.x-A.f.x,Bq.f.y-A.f.y,Bq.f.z-A.f.z, Bq.a.x-A.f.x,Bq.a.y-A.f.y,Bq.a.z-A.f.z, A.a.x-A.f.x,A.a.y-A.f.y,A.a.z-A.f.z];
        const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); geo.setIndex([0,1,2,0,2,3]); geo.computeVertexNormals();
        const m=new THREE.Mesh(geo,SPLMAT); m.visible=false; g.add(m);
        const ax=Bq.f.clone().sub(A.f).normalize(), aft=A.a.clone().sub(A.f), q=new THREE.Quaternion().setFromAxisAngle(ax,0.5);
        g.userData={ax:ax.toArray(),up:aft.clone().applyQuaternion(q).y>aft.y?1:-1}; t.add(g); } } }
  // ---------- glTF models of the real types ----------
  // GLB[type] = template group: nose at z=0 pointing -Z, belly (lowest fuselage point) at y=0, centred on x, length = spec L.
  const GLB={};
  function useGLB(type,root,noseAxis,recolor){
    const s=S[type]; if(!s) return;
    const piv=new THREE.Group(); piv.add(root); piv.rotation.y=noseAxis==='+x'?Math.PI/2:noseAxis==='-x'?-Math.PI/2:0; piv.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(piv), len=box.max.z-box.min.z, cx=(box.min.x+box.max.x)/2, v=new THREE.Vector3();
    let belly=Infinity; const z1=box.min.z+len*0.3, z2=box.min.z+len*0.6;
    root.traverse(o=>{ if(!o.isMesh) return; const P=o.geometry.attributes.position;
      for(let i=0;i<P.count;i++){ v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld); if(Math.abs(v.x-cx)<0.6&&v.z>z1&&v.z<z2&&v.y<belly) belly=v.y; } });
    if(!isFinite(belly)) belly=box.min.y;
    const gearN=root.getObjectByName('gear'), hasGear=!!gearN; if(hasGear) belly=box.min.y;   // model brings its own landing gear: wheels on the ground
    // wheels (nodes 'wheel_N', geometry centred on the axle): kept under the gear so they retract with it, spun while rolling
    const wheels=[]; const wl=[]; root.traverse(o=>{ if(/^wheel_\d+$/.test(o.name)&&new THREE.Box3().setFromObject(o).min.y-box.min.y<len*0.02) wl.push(o); });   // a 'hub' up in an engine (A320 spinner) is not a wheel
    for(const w of wl){ const b=new THREE.Box3().setFromObject(w); wheels.push({name:w.name,r:Math.max(0.2,(b.max.y-b.min.y)/2)}); if(gearN) gearN.attach(w); }
    // nose-wheel steering: the forward wheels go under one pivot at their middle, turned about the vertical (tower: o.g.userData.nsteer)
    let nw=[]; { nw=wl.filter(w=>{ const b=new THREE.Box3().setFromObject(w); return (b.min.z+b.max.z)/2-box.min.z<len*0.3; });
      if(nw.length&&nw.length<wl.length){ const par=nw[0].parent, c=new THREE.Vector3(); for(const w of nw){ const b=new THREE.Box3().setFromObject(w); c.add(b.getCenter(new THREE.Vector3())); }
        c.multiplyScalar(1/nw.length); const st=new THREE.Object3D(); st.name='nsteer'; par.add(st); par.updateMatrixWorld(true); st.position.copy(par.worldToLocal(c.clone())); st.quaternion.copy(par.getWorldQuaternion(new THREE.Quaternion()).invert()); st.userData.q0=st.quaternion.toArray(); st.updateMatrixWorld(true);   // q0: rest pose; steering is applied on top of it (Omar 2026-12-04: the wheel sat 90° off because it was overwritten)
        for(const w of nw) st.attach(w); } }
    const k=s.L/len; piv.scale.setScalar(k); piv.position.set(-cx*k,-belly*k,-box.min.z*k);
    if(hasGear&&nw.length&&nw.length<wl.length){   // level the model on its own gear: some models sit nose-up with the nose wheel in the air
      piv.updateMatrixWorld(true); const mw=wl.filter(w=>!nw.includes(w)), lo=a=>{ const b=new THREE.Box3(); for(const w of a) b.union(new THREE.Box3().setFromObject(w)); return b; };
      const bn=lo(nw), bm=lo(mw), dy=bn.min.y-bm.min.y, dz=(bm.min.z+bm.max.z)/2-(bn.min.z+bn.max.z)/2;
      if(Math.abs(dy)>0.05&&dz>1){ piv.rotation.x=-Math.atan2(dy,dz); piv.updateMatrixWorld(true);
        const b2=new THREE.Box3().setFromObject(piv), bw=lo(wl); piv.position.y-=bw.min.y; piv.position.z-=b2.min.z; piv.position.x-=(b2.min.x+b2.max.x)/2; } }
    if(gearN) splitGear(type,piv,gearN,wl);
    const props3d=ENG3D[type]?cutProps(type,piv,s.L/ENG3D[type].Lr):[];
    root.traverse(o=>{ if(!o.isMesh) return; const old=Array.isArray(o.material)?o.material[0]:o.material;
      if(old.map&&recolor&&old.map.image&&!old.map.__rc){ old.map.__rc=1;   // pixel recolour of the model's own paint (e.g. green -> Boeing blue)
        const im=old.map.image, c=document.createElement('canvas'); c.width=im.width; c.height=im.height; const x=c.getContext('2d'); x.drawImage(im,0,0);
        const d=x.getImageData(0,0,c.width,c.height), a=d.data; for(let i=0;i<a.length;i+=4) recolor(a,i); x.putImageData(d,0,0); old.map.image=c; old.map.needsUpdate=true; }
      if(old.map) old.map.encoding=THREE.LinearEncoding;   // same colour handling as the canvas-painted textures
      o.material=new THREE.MeshLambertMaterial({map:old.map||null,color:old.map?'#ffffff':old.color,side:THREE.DoubleSide,alphaTest:old.alphaTest||0,transparent:!!old.transparent,opacity:old.opacity}); });
    const t=new THREE.Group(); t.add(piv); t.userData.hasGear=hasGear; t.userData.wheels=wheels.map(w=>({name:w.name,r:w.r*k})); GLB[type]=t;
    t.updateMatrixWorld(true); t.userData.liv=livBake(t,s.L);
    spoilers(type,t,s);   // after livBake: placed from the model's own wing surface
    for(const p of props3d) t.add(p);   // after livBake: the blades take no airline paint
    if(ENG3D[type]&&ENG3D[type].fan){ const f=s.L/ENG3D[type].Lr; for(const [x,y,z,r] of ENG3D[type].fan) for(const sd of [-1,1]){
      const F=fanFace(r*f); F.position.set(sd*x*f,y*f,(z+r*0.35)*f); t.add(F); } } }
  // ---------- airline liveries on the glTF models ----------
  // Every vertex gets its position in aircraft space (x right, y up from the belly/wheels, z from the nose tip back to L).
  // A side-view livery canvas is projected on the fuselage and the fin in the shader: paint covers the model's light paint
  // (white / house colours) but not its dark details (windows, doors, cockpit), so the model keeps its detail.
  function livBake(t,L){ const v=new THREE.Vector3(), X=[], Y=[], FV=[], X2=[], Y2=[]; let fin=-1e9, semi=0, crown2=-1e9; const CR=[[],[]];   // CR: crown samples at 0.5-0.6 L and 0.7-0.78 L
    t.traverse(o=>{ if(!o.isMesh) return; let g=o.geometry; if(g.attributes.lvp){ g=o.geometry=g.clone(); }
      const P=g.attributes.position, a=new Float32Array(P.count*3);
      for(let i=0;i<P.count;i++){ v.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld); a[i*3]=v.x; a[i*3+1]=v.y; a[i*3+2]=v.z; if(Math.abs(v.x)>semi) semi=Math.abs(v.x);
        if(v.z>L*0.17&&v.z<L*0.27){ X.push(Math.abs(v.x)); Y.push(v.y); }     // forward fuselage, ahead of wing and engines
        if(v.z>L*0.75&&Math.abs(v.x)<0.6&&v.y>fin) fin=v.y;
      }
      g.setAttribute('lvp',new THREE.BufferAttribute(a,3));
      const I=g.index, nt=I?I.count/3:P.count/3; for(let t3=0;t3<nt;t3++){ const ia=I?I.getX(t3*3):t3*3, ib=I?I.getX(t3*3+1):t3*3+1, ic=I?I.getX(t3*3+2):t3*3+2;
        if(Math.abs(a[ia*3])<0.6&&Math.abs(a[ib*3])<0.6&&Math.abs(a[ic*3])<0.6&&a[ia*3+2]>L*0.5&&a[ib*3+2]>L*0.5&&a[ic*3+2]>L*0.5) FV.push([a[ia*3+2],a[ia*3+1],a[ib*3+2],a[ib*3+1],a[ic*3+2],a[ic*3+1]]);
        // area-weighted points on the forward fuselage faces (a long straight fuselage has vertices only at its ends)
        const zs=[a[ia*3+2],a[ib*3+2],a[ic*3+2]];
        // crown height behind the wing (a B747 has its upper deck hump ahead of it; the fin starts on this lower crown)
        if(!(Math.max(...zs)<L*0.5||Math.min(...zs)>L*0.78)) for(let i=0;i<=8;i++) for(let j=0;j<=8-i;j++){ const p=i/8, r=j/8, k=1-p-r, z=zs[0]*k+zs[1]*p+zs[2]*r, x=a[ia*3]*k+a[ib*3]*p+a[ic*3]*r;
          if(Math.abs(x)<0.4){ const y=a[ia*3+1]*k+a[ib*3+1]*p+a[ic*3+1]*r; if(z>=L*0.5&&z<=L*0.6){ if(y>crown2) crown2=y; CR[0].push(y); } else if(z>=L*0.7&&z<=L*0.78) CR[1].push(y); } }
        if(Math.max(...zs)<L*0.17||Math.min(...zs)>L*0.27) continue;
        const e1=[a[ib*3]-a[ia*3],a[ib*3+1]-a[ia*3+1],a[ib*3+2]-a[ia*3+2]], e2=[a[ic*3]-a[ia*3],a[ic*3+1]-a[ia*3+1],a[ic*3+2]-a[ia*3+2]];
        const ar=0.5*Math.hypot(e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]), n=Math.max(1,Math.min(24,Math.round(Math.sqrt(ar)/0.25)));
        for(let i=0;i<=n;i++) for(let j=0;j<=n-i;j++){ const p=i/n, r=j/n, k=1-p-r, z=a[ia*3+2]*k+a[ib*3+2]*p+a[ic*3+2]*r; if(z<L*0.17||z>L*0.27) continue;
          X2.push(Math.abs(a[ia*3]*k+a[ib*3]*p+a[ic*3]*r)); Y2.push(a[ia*3+1]*k+a[ib*3+1]*p+a[ic*3+1]*r); } } });
    const q=(A,f)=>{ const s=A.slice().sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(f*s.length))]; };
    let bel=Y.length?q(Y,0.01):0, top=Y.length?q(Y,0.999):L*0.1, hw=X.length?q(X,0.99):(top-bel)/2;
    if(top-bel<L*0.05&&Y2.length>50){ X.length=0; Y.length=0; for(let i=0;i<X2.length;i++){ X.push(X2[i]); Y.push(Y2[i]); } bel=q(Y,0.01); top=q(Y,0.999); hw=q(X,0.99); }   // vertices too few on the skin (B767)
    // refine on the skin itself (the many window/door vertices on the sides pulled the old percentiles down):
    // crown and keel = median height of the vertices near the centreline, half-width = vertices near mid-height
    if(Y.length>50){ const mid=(bel+top)/2, hh=(top-bel)/2, cr=[], kl=[], sw=[];
      for(let i=0;i<Y.length;i++){ if(X[i]<hw*0.25){ (Y[i]>mid?cr:kl).push(Y[i]); } if(Math.abs(Y[i]-mid)<hh*0.25) sw.push(X[i]); }
      const t0=top, b0=bel, w0=hw; if(cr.length>5) top=q(cr,0.5); if(kl.length>5) bel=q(kl,0.5); if(sw.length>5) hw=q(sw,0.6);
      if(top-bel<(t0-b0)*0.7||hw<w0*0.6){ top=t0; bel=b0; hw=w0; } }   // inner parts (cabin floor, B767) fooled it: keep the plain percentiles
    if(!(top>bel)){ bel=0; top=L*0.1; } if(!(fin>top)) fin=top+(top-bel)*1.5;
    let top2=(crown2>bel+(top-bel)*0.5&&crown2<top-(top-bel)*0.1)?crown2:top;   // hump: lower crown behind the wing
    // rear crown line (Omar 2026-12-08: the A320 fin colour ran along the rear fuselage): many models sit a little nose-down, so the crown
    // rises towards the tail; measured at 0.55 and 0.74 L (median of the upper centreline points) and used behind the wing
    const up=A=>{ const m=A.filter(y=>y>(bel+top)/2); return m.length>20?q(m,0.5):null; }, c1=up(CR[0]), c2=up(CR[1]);
    let crn=null; if(c1!=null&&c2!=null&&Math.abs(c1-top2)<(top-bel)*0.35&&Math.abs(c2-c1)<(top-bel)*0.35){ const b=(c2-c1)/0.19; crn=[c1-b*0.55,b];   // crown(u) = crn[0] + crn[1]*u (m)
      top2=crn[0]+crn[1]*0.8; }
    // fin outline (side view): leading and trailing edge (u = z/L) at 12 heights between the crown and the fin tip,
    // so the tail logos sit in the middle of the real fin and lettering can follow its leading edge
    // fin outline: its faces (near the centre plane) are sampled in the side view; per height band the front-most and rear-most point
    const NB=12, le=new Array(NB).fill(null), te=new Array(NB).fill(null);
    for(const T of FV){ for(let i=0;i<=12;i++) for(let j=0;j<=12-i;j++){ const p=i/12, q=j/12, r=1-p-q, z=T[0]*p+T[2]*q+T[4]*r, y=T[1]*p+T[3]*q+T[5]*r;
        const f=(y-top2)/(fin-top2); if(f<0.06||f>1) continue; const b=Math.min(NB-1,Math.floor(f*NB)); if(le[b]==null||z<le[b]) le[b]=z; if(te[b]==null||z>te[b]) te[b]=z; } }
    for(const A of [le,te]){ let last=null; for(let b=0;b<NB;b++){ if(A[b]!=null) last=A[b]; else if(last!=null) A[b]=last; } last=null; for(let b=NB-1;b>=0;b--){ if(A[b]!=null) last=A[b]; else A[b]=last!=null?last:L*(A===le?0.8:0.98); } }
    return {L,bel,top,top2,fin,hw,semi,crn,fle:le.map(z=>z/L),fte:te.map(z=>z/L)}; }
  // Real airline artwork (logos and titles) for the liveries: public/liv/ (see public/models3d/CREDITS.md).
  // Loaded once; a livery painted before its images arrive is painted again when they do.
  const LOGO={}, LOGO_WAIT=new Set(), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const LOGO_FILES=['fg/art_THY.png','fg/art_PGT.png','fg/art_SXS.png','fg/art_CAI.png','fg/art_AJT.png','kkk_logo.png','kkk_title.png'];
  function logoImg(n){ if(typeof Image==='undefined') return null; let im=LOGO[n];
    if(!im){ im=LOGO[n]=new Image(); im.onload=()=>{ im.ok=true; for(const f of [...LOGO_WAIT]) f(); }; im.onerror=()=>console.warn('logo yüklenemedi',n); im.src='liv/'+n; }
    return im.ok?im:null; }
  if(typeof document!=='undefined') LOGO_FILES.forEach(logoImg);
  const LIVERY={};   // airline code -> painter(ctx, side helpers)
  const navy='#1f2f5c';
  function finBox(c,G,col){ c.fillStyle=col; c.fillRect(G.X(G.fu),0,G.W-G.X(G.fu),G.Y(G.cf)); }
  // the fin rectangle filled with a vertical gradient (top colour -> root colour)
  function finGrad(c,G,top,root){ const g=c.createLinearGradient(0,G.Y(1),0,G.Y(G.cf)); g.addColorStop(0,top); g.addColorStop(1,root); finBox(c,G,g); }
  // fuselage titles: image `n` with its left edge at u0, centred on height v, h = letter height in metres
  const title=(G,n,u0,v,hM)=>G.img(n,null,v,hM,{left:u0});
  // Real liveries (2026-12-08, Omar: "logos must look exactly like the real ones"): FlightGear 737-800 liveries painted from photos of the
  // real aircraft (FGMEMBERS/737-800YV, GPL; AJet composed from them by kaynak/tools/fg/fg_liveries.py). The B738 wears the texture itself
  // (TEXLIV); every other type gets the same artwork projected: the side strip (titles, belly paint) in three parts - the front anchored
  // at the nose and the rear at the tail at true proportions, the middle stretched - and the fin warped row by row onto its own fin.
  const FGGEO={"fusL":[0,0,1927,219,0,1925,1,211],"fusR":[0,219,1935,217,1,1934,2,206],"finL":[0,436,659,425,0,423,[544,540,538,536,532,528,526,522,518,516,512,508,506,502,498,496,492,490,486,484,480,476,474,470,466,464,460,458,454,450,448,444,442,438,434,432,428,424,420,418,414,412,408,404,402,398,396,392,388,386,382,380,376,372,370,366,362,360,356,354,350,346,344,340,336,334,330,326,324,320,316,314,310,308,304,300,298,294,292,288,284,281,277,262,244,225,207,189,170,152,133,115,97,78,60,42,24,6,0,0,1,135,207,261,327,417],[655,657,657,655,655,653,653,651,651,649,649,647,647,645,645,643,643,642,641,640,639,638,637,636,635,634,633,632,631,630,629,629,627,627,625,625,623,623,621,621,620,619,617,617,615,615,614,613,612,611,610,609,609,607,607,605,605,603,602,601,601,599,599,597,597,595,595,594,593,592,591,590,589,588,587,586,585,584,583,582,581,581,579,579,577,577,575,575,573,573,571,571,569,569,567,567,566,565,564,563,562,561,561,559,559,557]],"finR":[659,436,659,425,0,423,[545,543,541,539,535,531,529,525,521,519,515,513,509,505,503,499,495,493,489,485,483,479,477,473,469,467,463,461,457,453,451,447,443,441,437,435,431,427,425,421,417,415,411,407,405,401,397,395,391,389,385,383,379,375,371,369,365,363,359,357,353,349,347,343,339,337,333,329,327,323,319,317,313,311,307,303,301,297,293,291,287,283,277,270,251,233,214,196,178,159,141,122,104,86,69,51,33,15,3,1,1,98,182,238,298,374],[656,658,658,658,657,656,655,654,653,652,651,650,649,648,648,646,646,644,643,642,642,640,640,638,638,636,636,635,634,633,632,631,630,628,628,627,626,625,624,623,622,622,620,620,618,618,616,616,614,614,612,612,610,610,609,608,607,606,605,604,603,602,601,600,599,598,597,596,596,594,594,592,592,590,590,589,588,586,586,584,584,582,582,581,580,579,578,577,576,576,574,573,572,571,570,570,568,568,566,566,564,564,563,562,561,560]]};   // atlas rects: fus [x,y,w,h, nose col, tail col, crown row, belly row]; fin [x,y,w,h, top row, root row, LE[], TE[] every 4 rows]
  const FGART={THY:'THY',PGT:'PGT',SXS:'SXS',CAI:'CAI',TKJ:'AJT',AJA:'AJT'};
  const FGCOL={THY:['#c90019','#cf0a2c'],PGT:['#ffb000','#ffb400'],SXS:['#1d4e9e','#1d4e9e'],CAI:['#e2231a','#e2231a'],AJT:['#0c1b42','#0c1b42']};   // winglet, fin base
  const TEXLIV={B738:FGART};
  function fgLivery(k){ return G=>{ const c=G.c, im=logoImg('fg/art_'+k+'.png'); G.wing=FGCOL[k][0]; c.fillStyle='#ffffff'; c.fillRect(0,0,G.W,G.H); finBox(c,G,'#ffffff'); c.fillStyle=FGCOL[k][1]; if(!im){ G.miss(); return; }
    { const [sx,sy,sw,sh,c0,c1,r0,r1]=FGGEO[G.side?'fusR':'fusL'], yC=G.Y(G.cv), yB=G.Y(0), k=(yB-yC)/(r1-r0), y0=yC-r0*k-(yB-yC)*0.05, Hd=sh*k;   // 5 % up: the 737 window belt sits lower than on the Airbuses
      const kh=G.hM/(r1-r0)/G.mpu, L=c1-c0, fa=Math.round(L*0.45), ra=Math.round(L*0.6), X0=G.X(0), X1=G.X(1), front=fa*kh, rear=(L-ra)*kh;
      if(front+rear<X1-X0){ c.drawImage(im,sx+c0,sy,fa,sh,X0,y0,front+1,Hd); c.drawImage(im,sx+c0+ra,sy,L-ra,sh,X1-rear-1,y0,rear+1,Hd);
        c.drawImage(im,sx+c0+fa,sy,ra-fa,sh,X0+front,y0,X1-X0-front-rear,Hd); }
      else c.drawImage(im,sx+c0,sy,L,sh,X0,y0,X1-X0,Hd); }
    { const [fx,fy,fw,fh,rt,rr,le,te]=FGGEO[G.side?'finR':'finL'], n=le.length;
      for(let ty=Math.floor(G.Y(1))-2; ty<=Math.ceil(G.Y(G.cf-0.02)); ty++){ const v=1-ty/G.H, fr=clamp((v-G.cf)/(1-G.cf),0,1), r=rr-fr*(rr-rt);
        const i=clamp((r-rt)/4,0,n-1), i0=Math.floor(i), i1=Math.min(n-1,i0+1), t=i-i0, sL=le[i0]+(le[i1]-le[i0])*t, sT=te[i0]+(te[i1]-te[i0])*t;
        const tL=G.X(G.finLE(v)), tT=G.X(G.finTE(v)); if(sT-sL<2||tT-tL<1) continue;
        const near=v<G.cf+0.1;   // just above the crown the tail cone runs on behind the fin: no paint past the fin edges there
        if(near) c.fillRect(tL,ty,tT-tL,1.5); else c.fillRect(tL-(tT-tL)*0.03,ty,(tT-tL)*1.2,1.5);
        const e=near?0:0.06, a=Math.max(0,sL-(sT-sL)*e), b=Math.min(fw,sT+(sT-sL)*e), ka=(tT-tL)/(sT-sL);
        c.drawImage(im,fx+a,fy+r,b-a,1,tL-(sL-a)*ka,ty,(b-a)*ka,1.5); } } }; }
  for(const al in FGART) LIVERY[al]=fgLivery(FGART[al]);
  const fgTexC={}, fgMatC=new Map();
  function fgTex(k){ if(fgTexC[k]) return fgTexC[k]; const mats=[], t=new THREE.TextureLoader().load('liv/fg/b738_'+k+'.jpg',()=>{ t.ok=true; for(const m of mats){ m.map=t; m.needsUpdate=true; } mats.length=0; });
    t.flipY=false; t.encoding=THREE.LinearEncoding; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=4; t.mats=mats; return fgTexC[k]=t; }
  if(typeof document!=='undefined'&&typeof THREE!=='undefined'&&THREE.TextureLoader) for(const k of new Set(Object.values(FGART))) fgTex(k);   // preload: no flash of the model's own paint
  // AtlasGlobal: white, red atlasglobal titles, white fin with the red logo
  LIVERY.KKK=G=>{ G.wing='#ffffff'; G.body('#ffffff'); finBox(G.c,G,'#ffffff');
    const v=G.finV(0.5), ch=G.chordM(v); G.img('kkk_logo.png',G.finMid(v),v,Math.min(ch*0.62,G.finHM()*0.5));
    title(G,'kkk_title.png',0.1,G.tv,G.hM*0.22); };
  // general aviation (no airline): white with red / navy cheat lines and the registration (callsign) on the rear fuselage
  LIVERY.GA=G=>{ const c=G.c; G.wing='#ffffff'; G.body('#ffffff'); finBox(c,G,'#ffffff');
    const m=G.bv+(G.cv-G.bv)*0.42; G.band(m,m+(G.cv-G.bv)*0.08,0,1,'#c8102e'); G.band(m-(G.cv-G.bv)*0.06,m,0,1,navy);
    c.fillStyle='#c8102e'; c.beginPath(); c.moveTo(G.X(G.fu),G.Y(G.cv+0.05)); c.lineTo(G.X(1),G.Y(0.75)); c.lineTo(G.X(1),G.Y(0.62)); c.lineTo(G.X(G.fu),G.Y(G.cv)); c.fill();
    if(G.reg) G.text(G.reg,0.62,G.cv-(G.cv-G.bv)*0.25,(G.cv-G.bv)*0.3,navy,'bold'); };
  // no airline (or one without a livery): plain white, so no other airline's paint from the model file shows
  LIVERY.GEN=G=>{ const c=G.c; G.wing='#f4f5f6'; G.body('#f4f5f6'); finBox(c,G,'#f4f5f6'); G.band(G.bv,G.bv+(G.cv-G.bv)*0.22,0,1,'#d3d7db'); };
  const GA_TYPES={C172:1,BE40:1,GLF4:1,GLF5:1};
  function liveryKey(type,airline,cs){ if(LIVERY[airline]) return airline; if(GA_TYPES[type]) return 'GA'; return 'GEN'; }
  function liveryTex(type,key,reg){ const B=GLB[type].userData.liv, id='liv_'+type+'_'+key+(key==='GA'?'_'+reg:'');
    const fresh=!texCache[id];
    let wing=null; const paint=(c,W,H2)=>{ const H=H2/2, span=B.fin-B.bel, mpu=B.L/W, mpv=span/H; let missing=false; c.clearRect(0,0,W,H2);
      for(const side of [0,1]){ c.save(); c.translate(0,side*H); c.beginPath(); c.rect(0,0,W,H); c.clip();
        const G={c,W,H,reg,side,mpu,mpv,wing:null,ax:mpv/mpu,X:u=>u*W,Y:v=>(1-v)*H,bv:0,cv:(B.top-B.bel)/span,cf:((B.top2||B.top)-B.bel)/span,fu:0.7};
        G.tv=G.bv+(G.cv-G.bv)*0.8; G.th=(G.cv-G.bv)*0.22; G.hM=B.top-B.bel;   // hM: fuselage height (m)
        // fin helpers: f = 0 at the fin root .. 1 at the tip -> v; leading / trailing edge (u) at a height; chord and height in metres
        const NB=B.fle.length, at=(A,v)=>{ const t=clamp((v-G.cf)/(1-G.cf)*NB-0.5,0,NB-1), i=Math.floor(t), k=t-i; return A[i]+((A[Math.min(NB-1,i+1)])-A[i])*k; };
        G.finV=f=>G.cf+(1-G.cf)*f; G.finLE=v=>at(B.fle,v); G.finTE=v=>at(B.fte,v); G.finMid=v=>(at(B.fle,v)+at(B.fte,v))/2;
        G.chordM=v=>(at(B.fte,v)-at(B.fle,v))*B.L; G.finHM=()=>B.fin-(B.top2||B.top);
        G.leAng=()=>{ const v0=G.finV(0.15), v1=G.finV(0.85); return Math.atan2((v1-v0)*span,(at(B.fle,v1)-at(B.fle,v0))*B.L); };   // leading edge angle from horizontal (rad)
        G.body=col=>{ c.fillStyle=col; c.fillRect(0,G.Y(G.cv+0.02),G.X(G.fu),G.Y(0)-G.Y(G.cv+0.02)+2); c.fillRect(G.X(G.fu),G.Y(G.cf),W-G.X(G.fu),G.Y(0)-G.Y(G.cf)+2); };
        G.band=(v0,v1,u0,u1,col)=>{ c.fillStyle=col; c.fillRect(G.X(u0),G.Y(v1),G.X(u1)-G.X(u0),G.Y(v0)-G.Y(v1)); };
        // text and artwork read normally from either side: on the right side (+x, nose to the viewer's right) they are drawn mirrored.
        // In the local frame one unit = mpv metres on both axes, so artwork keeps its true proportions.
        G.text=(str,u,v,h,col,w)=>{ const px=h*H; c.save(); c.translate(G.X(u),G.Y(v)); c.scale(side?-1:1,1); c.scale(mpv/mpu,1);
          c.fillStyle=col; c.font=(w||'bold')+' '+Math.round(px)+'px Arial,Helvetica,sans-serif'; c.textAlign='center'; c.textBaseline='middle'; c.fillText(str,0,0); c.restore(); };
        // image n centred at (u,v) (or with its forward edge at o.left), hM metres high; o.len = length in metres instead; o.rot (rad) turns it
        G.miss=()=>{ missing=true; };
        G.img=(n,u,v,hM,o)=>{ o=o||{}; const im=logoImg(n); if(!im){ missing=true; return; }
          const ar=(im.naturalWidth||im.width)/(im.naturalHeight||im.height||1); let h=hM/mpv, w=h*ar; if(o.len){ w=o.len/mpv; h=w/ar; }
          if(o.left!=null) u=o.left+w*mpv/B.L/2;
          c.save(); c.translate(G.X(u),G.Y(v)); c.scale(side?-1:1,1); c.scale(mpv/mpu,1); if(o.rot) c.rotate(o.rot); c.drawImage(im,-w/2,-h/2,w,h); c.restore(); };
        LIVERY[key](G); c.restore(); wing=G.wing; }
      return missing; };
    let miss=false; const tex=canvasTex(id,2048,1024,(c,W,H2)=>{ miss=paint(c,W,H2); });
    if(fresh&&tex) tex.livWing=wing;
    if(fresh&&tex&&miss){   // some artwork is still loading: paint again when it arrives
      const again=()=>{ if(!paint(tex.image.getContext('2d'),tex.image.width,tex.image.height)) LOGO_WAIT.delete(again); tex.needsUpdate=true; }; LOGO_WAIT.add(again); }
    return tex; }
  const livMats=new Map();
  function livMaterial(m,tex,B){ const k=m.uuid+'|'+tex.uuid; if(livMats.has(k)) return livMats.get(k);
    const n=m.clone(); n.onBeforeCompile=sh=>{
      sh.uniforms.livMap={value:tex}; sh.uniforms.livB={value:new THREE.Vector4(B.L,B.bel,B.top,B.fin)}; sh.uniforms.livW={value:B.hw}; const wc=tex.livWing; sh.uniforms.livWing={value:wc?new THREE.Vector4(...new THREE.Color(wc).toArray(),1):new THREE.Vector4(0,0,0,0)}; sh.uniforms.livS={value:B.semi||1e3}; sh.uniforms.livT2={value:B.top2||B.top}; sh.uniforms.livCr={value:B.crn?new THREE.Vector3(B.crn[0],B.crn[1],1):new THREE.Vector3(0,0,0)};
      sh.vertexShader='attribute vec3 lvp;\nvarying vec3 vLvp;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vLvp=lvp;');
      sh.fragmentShader='uniform sampler2D livMap;\nuniform vec4 livB;\nuniform float livW;\nuniform vec4 livWing;\nuniform float livS;\nuniform float livT2;\nuniform vec3 livCr;\nvarying vec3 vLvp;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  { float u=vLvp.z/livB.x, v=(vLvp.y-livB.y)/(livB.w-livB.y), cv=(livB.z-livB.y)/(livB.w-livB.y), ax=abs(vLvp.x);
    float ee=pow(ax/livW,2.0)+pow((vLvp.y-(livB.y+livB.z)*0.5)/((livB.z-livB.y)*0.5),2.0);   // on the fuselage skin, not the wing root
    vec3 fn=normalize(cross(dFdx(vLvp),dFdy(vLvp))); vec2 rd=normalize(vec2(vLvp.x,(vLvp.y-(livB.y+livB.z)*0.5)*livW/max(0.01,(livB.z-livB.y)*0.5)));
    float skin=smoothstep(0.35,0.55,abs(dot(fn.xy,rd)));   // surface faces outward from the fuselage axis (wing roots and walkways don't)
    float cf=(livT2-livB.y)/(livB.w-livB.y), cr=u>0.7?cf:cv;   // crown under the fin (lower than cv on a B747)
    if(livCr.z>0.5) cr=mix(cv,(livCr.x+livCr.y*min(u,0.8)-livB.y)/(livB.w-livB.y),smoothstep(0.38,0.55,u));   // measured rear crown line
    float fus=step(ax,livW*1.06)*step(v,cr+0.03)*step(-0.02,v)*step(ee,1.3)*skin, fin=step(ax,livW*0.75)*step(cr+0.03,v)*step(0.55,u);
    fin=max(fin,step(ax,livW*0.75)*step(cr-0.02,v)*step(0.72,u)*step(0.5,abs(fn.x)));   // upright fin sides right down to the crown
    fin=max(fin,step(0.72,u)*step(cr+0.03,v)*step(v,cr+0.16)*step(ax,livW*1.06));   // fin root fairing (the model's own type name / stripes sit there)
    fin*=max(step(0.3,abs(fn.x)),step(cr+0.14,v));   // near the crown only upright faces: the tailplane root and the tail cone top stay unpainted
    vec4 L=texture2D(livMap,vec2(clamp(u,0.0,1.0),clamp(v,0.0,1.0)*0.5+(vLvp.x>0.0?0.0:0.5)));
    vec3 c=diffuseColor.rgb; float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
    // the livery covers all of the model's own paint (its airline/house colours, titles and logos); only the dark
    // details (cabin and cockpit windows, door seams) show through. Flat, so no old lettering shows as shading.
    // behind the rear doors there are no windows: paint it all (the model's own type name there, e.g. "A320", is covered)
    float sat=(mx-mn)/max(mx,0.001);   // strongly coloured paint (e.g. a navy belly or titles) is covered even when dark; grey/black windows are not
    float paint=(fin>0.5||u>0.865)?1.0:max(smoothstep(0.14,0.24,mx),smoothstep(0.3,0.45,sat)*step(0.2,mx));
    diffuseColor.rgb=mix(c,L.rgb*(fin>0.5?1.0:0.96+0.04*smoothstep(0.2,0.6,mx)),L.a*paint*max(fus,fin));
    // winglets (upright faces at the wing tips) take the airline colour instead of the model file's own airline paint
    float wt=step(livS*0.9,ax)*step(0.6,abs(fn.x))*(1.0-max(fus,fin));
    diffuseColor.rgb=mix(diffuseColor.rgb,livWing.rgb*(0.85+0.15*mx),livWing.a*wt*smoothstep(0.14,0.24,mx));
    // other airline colours of the model file on the engines, wings and tailplane (e.g. Delta, Boeing house stripes) become plain light grey
    float rest=(1.0-max(fus,fin))*(1.0-wt*livWing.a)*smoothstep(0.25,0.4,sat)*step(0.1,mx)*livWing.a;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.88)*(0.8+0.2*mx),rest); }`); };
    n.extensions={derivatives:true}; n.customProgramCacheKey=()=>'liv'; livMats.set(k,n); return n; }
  function applyLivery(m,type,airline,cs){
    if(TEXLIV[type]&&TEXLIV[type][airline]){ const t=fgTex(TEXLIV[type][airline]);   // the model's own UV texture, swapped for the airline's real one
      m.traverse(o=>{ if(!o.isMesh||!o.material.map) return; const id=o.material.uuid+'|'+t.uuid; let n=fgMatC.get(id); if(!n){ n=o.material.clone(); if(t.ok) n.map=t; else t.mats.push(n); fgMatC.set(id,n); } o.material=n; }); return; }   // the model's own paint shows until the texture has loaded
    const key=liveryKey(type,airline,cs); if(!key||!GLB[type]||!GLB[type].userData.liv) return;
    const reg=/^TC-?[A-Z]{3}$/.test(cs||'')?(cs.replace(/^TC-?/,'TC-')):(cs||'');
    const tex=liveryTex(type,key,reg), B=GLB[type].userData.liv; if(!tex) return;
    m.traverse(o=>{ if(o.isMesh&&o.geometry.attributes.lvp&&!o.material.transparent) o.material=livMaterial(o.material,tex,B); }); }

  // ---------- vehicles ----------
  // beacon glow: additive sprite with a fixed on-screen size, so the flash reads from the tower at any zoom
  let GLOWTEX=null; function glowTex(){ if(GLOWTEX) return GLOWTEX; const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d'), gr=x.createRadialGradient(32,32,0,32,32,32);
    gr.addColorStop(0,'rgba(255,255,255,1)'); gr.addColorStop(0.25,'rgba(255,255,255,0.85)'); gr.addColorStop(1,'rgba(255,255,255,0)'); x.fillStyle=gr; x.fillRect(0,0,64,64); GLOWTEX=new THREE.CanvasTexture(c); return GLOWTEX; }
  // lamp glows sit on (or inside) the geometry of the lamp they belong to: a sprite or point that cuts through a mesh gets a ragged,
  // flickering edge where the two depths are almost equal (worst on Apple GPUs). Draw it as if it stood b metres nearer the camera:
  // same place and size on screen, but clear of its own lamp, and still hidden by anything really in front of it.
  function nearBias(mat,b){ const B=(+b).toFixed(3), mv='mvPosition.xyz*=max(0.05,1.0-'+B+'/max(1e-3,length(mvPosition.xyz)));';
    mat.onBeforeCompile=sh=>{ if(mat.isSpriteMaterial) sh.vertexShader=sh.vertexShader.replace('vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );','vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ); '+mv);
      else sh.vertexShader=sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+mv+' gl_Position = projectionMatrix * mvPosition;'); };
    mat.customProgramCacheKey=()=>'nb'+B; return mat; }
  function glow(c){ const s=new THREE.Sprite(nearBias(new THREE.SpriteMaterial({map:glowTex(),color:c,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,sizeAttenuation:false}),3)); s.renderOrder=10; s.scale.set(0.016,0.016,1); s.visible=false; return s; }
  function lightBar(g,y,z,w,colors,fl,rate){ colors.forEach((c,i)=>{ const on=M(c,true), off=M(new THREE.Color(c).multiplyScalar(0.18).getStyle(),true);
      const m=box(w/colors.length*0.9,0.3,0.4,on); m.position.set(-w/2+(i+0.5)*w/colors.length,y,z); g.add(m);
      const sp=glow(c); sp.position.copy(m.position); sp.position.y+=0.2; g.add(sp); fl.push({m,on,off,sp,ph:i%2?0.5:0,rate:rate||2.2}); }); }
  function wheelsOn(g,xs,zs,r,w){ for(const z of zs) for(const x of xs){ const wh=wheel(r,w); wh.position.set(x,r,z); g.add(wh); } }
  const V={
    fire(){ // ARFF crash tender (Rosenbauer Panther style): long red body, sloped glazed cab, roof and bumper turrets, roller-shutter lockers, 6x6
      const g=new THREE.Group(), fl=[], red=M('#c8161d');
      const ch=box(2.9,0.7,11.2,M(DARK)); ch.position.set(0,1.05,0.2); g.add(ch);
      const cab=box(2.95,2.3,3.0,red); cab.position.set(0,2.35,-4.2); g.add(cab);
      const ws=box(2.8,1.25,0.12,M(GLASS)); ws.position.set(0,2.85,-5.72); ws.rotation.x=-0.28; g.add(ws);
      for(const sd of [-1,1]){ const sw=box(0.06,1.0,2.2,M(GLASS)); sw.position.set(sd*1.49,2.9,-4.2); g.add(sw); }
      const bd=box(3.0,2.75,7.8,red); bd.position.set(0,2.55,1.65); g.add(bd);
      for(const sd of [-1,1]) for(let i=0;i<4;i++){ const sh=box(0.04,1.7,1.6,M('#b8bec4')); sh.position.set(sd*1.52,2.45,-1.3+i*1.95); g.add(sh); }
      const st=box(3.04,0.22,11,M('#f5d300')); st.position.set(0,1.45,0.2); g.add(st);
      const tur=cyl(0.16,0.22,2.4,8,M(GREY)); tur.position.set(0,4.15,-4.3); tur.rotation.x=0.15; g.add(tur);
      const tb=box(0.9,0.5,0.9,M(GREY)); tb.position.set(0,3.75,-3.9); g.add(tb);
      const bt=cyl(0.1,0.14,1.4,8,M(GREY)); bt.position.set(0,1.0,-6.3); g.add(bt);
      const lad=box(0.6,0.12,6,M(GREY)); lad.position.set(0.9,3.98,1.6); g.add(lad);
      wheelsOn(g,[-1.3,1.3],[-3.9,1.3,3.6],0.72,0.62); lightBar(g,3.62,-4.4,2.4,['#0a3cff','#ff0010','#0a3cff','#ff0010'],fl,2.5);
      g.userData={flashers:fl,lights:{}}; return g; },
    police(){ // airport police SUV: white with navy/blue band and POLİS lettering, blue-red bar
      const g=new THREE.Group(), fl=[];
      const side=canvasTex('polis_side',512,128,(c,W,H)=>{ c.fillStyle='#f4f5f6'; c.fillRect(0,0,W,H); c.fillStyle='#14306e'; c.fillRect(0,H*0.45,W,H*0.28); c.fillStyle='#2a6fd6'; c.fillRect(0,H*0.73,W,H*0.07);
        c.fillStyle='#ffffff'; c.font='bold 40px Arial'; c.textAlign='center'; c.textBaseline='middle'; c.fillText('POLİS',W*0.5,H*0.6); });
      const sm=new THREE.MeshLambertMaterial({map:side});
      const b=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.95,4.7),[sm,sm,M(WHITE),M(DARK),M(WHITE),M(WHITE)]); b.position.y=0.85; g.add(b);
      const up=box(1.78,0.7,2.7,M(WHITE)); up.position.set(0,1.65,0.25); g.add(up);
      const gl=box(1.8,0.48,2.72,M(GLASS)); gl.position.set(0,1.67,0.25); g.add(gl);
      const hood=box(1.92,0.06,1.3,M('#14306e')); hood.position.set(0,1.34,-1.75); g.add(hood);
      wheelsOn(g,[-0.85,0.85],[-1.5,1.5],0.4,0.3); lightBar(g,2.08,0.0,1.3,['#0a3cff','#ff0010'],fl,3);
      g.userData={flashers:fl,lights:{}}; return g; },
    ambulance(){ // 112 ambulance van: white, red/yellow battenburg band, AMBULANS on the front, high roof
      const g=new THREE.Group(), fl=[];
      const side=canvasTex('amb_side',512,256,(c,W,H)=>{ c.fillStyle='#f6f6f4'; c.fillRect(0,0,W,H); for(let i=0;i<16;i++){ c.fillStyle=i%2?'#e01b22':'#ffd400'; c.fillRect(i*W/16,H*0.52,W/16,H*0.16); }
        c.fillStyle='#e01b22'; c.font='bold 56px Arial'; c.textAlign='center'; c.fillText('112',W*0.7,H*0.4); c.fillStyle='#1c4aa8'; c.font='bold 30px Arial'; c.fillText('ACİL',W*0.3,H*0.4); });
      const front=canvasTex('amb_front',256,128,(c,W,H)=>{ c.fillStyle='#f6f6f4'; c.fillRect(0,0,W,H); c.save(); c.translate(W,0); c.scale(-1,1); c.fillStyle='#e01b22'; c.font='bold 44px Arial'; c.textAlign='center'; c.fillText('AMBULANS',W/2,H*0.6); c.restore(); });
      const sm=new THREE.MeshLambertMaterial({map:side}), fm=new THREE.MeshLambertMaterial({map:front});
      const b=new THREE.Mesh(new THREE.BoxGeometry(2.05,2.5,5.0),[sm,sm,M(WHITE),M(DARK),M(WHITE),M(WHITE)]); b.position.set(0,1.6,0.6); g.add(b);
      const hood=new THREE.Mesh(new THREE.BoxGeometry(1.95,0.95,1.1),[M(WHITE),M(WHITE),fm,M(DARK),M(WHITE),M(WHITE)]); hood.position.set(0,0.95,-2.45); g.add(hood);
      const ws=box(1.85,0.8,0.1,M(GLASS)); ws.position.set(0,1.85,-1.92); ws.rotation.x=-0.35; g.add(ws);
      wheelsOn(g,[-0.92,0.92],[-2.1,2.0],0.4,0.3); lightBar(g,2.95,-1.6,1.5,['#0a3cff','#ff0010','#0a3cff'],fl,3);
      g.userData={flashers:fl,lights:{}}; return g; },
    follow(){ // yellow pickup with FOLLOW ME board and amber beacons
      const g=new THREE.Group(), fl=[], y=M('#f2c230');
      const b=box(1.9,0.9,5.2,y); b.position.y=0.8; g.add(b);
      const cab=box(1.8,0.8,2.0,y); cab.position.set(0,1.6,-0.9); g.add(cab);
      const gl=box(1.82,0.5,2.02,M(GLASS)); gl.position.set(0,1.65,-0.9); g.add(gl);
      const board=box(1.6,0.7,0.12,M('#111')); board.position.set(0,2.4,0.4); g.add(board);
      for(let i=0;i<4;i++){ const c=box(0.4,0.35,0.13,M('#f2c230')); c.position.set(-0.6+i*0.4,2.4+(i%2?0.17:-0.17),0.4); g.add(c); }
      wheelsOn(g,[-0.85,0.85],[-1.7,1.7],0.4,0.3); lightBar(g,2.05,-0.9,1.4,['#ff9a00','#ff9a00'],fl,1.8);
      g.userData={flashers:fl,lights:{}}; return g; },
    bus(){ // low-floor apron bus, white with black glass band
      const g=new THREE.Group();
      const b=box(3.0,2.8,13.8,M(WHITE)); b.position.y=1.7; g.add(b);
      for(const sd of [-1,1]){ const gl=box(0.05,1.6,12.6,M(GLASS)); gl.position.set(sd*1.51,1.9,0); g.add(gl); }
      const fr=box(2.8,1.8,0.06,M(GLASS)); fr.position.set(0,2.0,-6.92); g.add(fr);
      const roof=box(2.6,0.25,8,M('#d8dbe0')); roof.position.set(0,3.2,0); g.add(roof);
      wheelsOn(g,[-1.3,1.3],[-4.4,4.2],0.5,0.4);
      g.userData={flashers:[],lights:{}}; return g; },
    catering(){ // truck: white cab, white box on scissor lift, yellow platform
      const g=new THREE.Group();
      const cab=box(2.4,2.3,2.2,M(WHITE)); cab.position.set(0,1.7,-3.6); g.add(cab);
      const ws=box(2.2,0.9,0.1,M(GLASS)); ws.position.set(0,2.2,-4.72); g.add(ws);
      const ch=box(2.3,0.5,7,M(DARK)); ch.position.set(0,0.9,0.2); g.add(ch);
      const sc=box(1.8,1.0,5,M(DARK)); sc.position.set(0,1.6,0.8); sc.rotation.x=0.08; g.add(sc);
      const bx=box(2.5,2.6,6.2,M(WHITE)); bx.position.set(0,3.4,0.9); g.add(bx);
      const pf=box(2.5,0.15,1.8,M('#f2b705')); pf.position.set(0,4.8,-2.9); g.add(pf);
      const rl=box(2.5,0.9,0.06,M('#f2b705')); rl.position.set(0,5.3,-3.8); g.add(rl);
      wheelsOn(g,[-1.1,1.1],[-3.4,2.6],0.5,0.4);
      const fl=[]; lightBar(g,2.95,-3.6,0.5,['#ff9a00'],fl,1.5);
      g.userData={flashers:fl,lights:{}}; return g; },
  };
  // towbarless pushback tug (TLD/Goldhofer style): low yellow chassis, side cab, nose-wheel cradle at the front.
  // Origin = cradle centre (where the aircraft nose wheel sits); the tug body extends toward +z behind it.
  // towbarless pushback tug (Goldhofer AST / TLD TPX class, as used on the LTAC apron): low yellow body, U-shaped frame open at
  // the rear where the nose wheel is clamped and lifted, low side cab, four big wheels. Origin = centre of the cradle (nose wheel).
  function tug(){ const g=new THREE.Group(), fl=[], y=M('#f2b705'), yd=M('#d79f00'), blk=M(DARK), grey=M('#4a4f55'), steel=M('#9aa1a8');
    const chev=canvasTex('tug_chev',256,64,(c,W,H)=>{ c.fillStyle='#f2b705'; c.fillRect(0,0,W,H); c.fillStyle='#16181b';
      for(let x=-H;x<W+H;x+=48){ c.beginPath(); c.moveTo(x,H); c.lineTo(x+24,H); c.lineTo(x+24+H,0); c.lineTo(x+H,0); c.fill(); } });
    const CH=chev?new THREE.MeshLambertMaterial({map:chev}):y;
    const logo=canvasTex('tug_side',512,128,(c,W,H)=>{ c.fillStyle='#f2b705'; c.fillRect(0,0,W,H); c.fillStyle='#16181b'; c.fillRect(0,H*0.78,W,H*0.12);
      c.font='bold 46px Arial'; c.textBaseline='middle'; c.fillText('PUSHBACK',24,H*0.4); c.fillStyle='#c8102e'; c.fillRect(W-150,H*0.18,110,H*0.42); c.fillStyle='#fff'; c.font='bold 34px Arial'; c.fillText('TGS',W-128,H*0.4); });
    const SD=logo?new THREE.MeshLambertMaterial({map:logo}):y;
    // side beams of the U-frame around the cradle (open towards -z, the aircraft side)
    for(const sd of [-1,1]){ const b=new THREE.Mesh(new THREE.BoxGeometry(0.75,0.95,3.4),[y,y,y,blk,y,CH]); b.position.set(sd*1.42,0.78,-0.1); g.add(b);
      const fe=box(0.8,0.12,1.9,blk); fe.position.set(sd*1.42,1.32,-0.6); g.add(fe); }
    // main body: lower hull, upper deck with sloped front, chevron bumper at the cradle end of the body
    const hull=new THREE.Mesh(new THREE.BoxGeometry(3.6,0.95,5.9),[SD,SD,y,blk,y,y]); hull.position.set(0,0.82,4.55); g.add(hull);
    const deck=box(3.5,0.35,4.2,yd); deck.position.set(-0.25,1.45,5.2); g.add(deck);
    const nose=box(3.5,0.5,1.0,y); nose.position.set(0,1.05,7.35); nose.rotation.x=-0.45; g.add(nose);
    const bump=box(3.7,0.4,0.35,blk); bump.position.set(0,0.62,7.75); g.add(bump);
    const rb=new THREE.Mesh(new THREE.BoxGeometry(3.62,0.5,0.12),CH); rb.position.set(0,1.0,1.58); g.add(rb);
    // engine grille and exhaust on the deck, handrail, steps
    for(let k=0;k<6;k++){ const gr=box(1.6,0.05,0.12,blk); gr.position.set(-0.7,1.64,4.0+k*0.35); g.add(gr); }
    const ex=cyl(0.07,0.07,0.9,8,grey); ex.rotation.x=0; ex.geometry.rotateX(Math.PI/2); ex.position.set(-1.55,2.0,6.6); g.add(ex);
    const hr=box(0.05,0.05,1.8,steel); hr.position.set(1.75,2.05,3.9); g.add(hr);
    for(const z of [3.1,4.7]){ const p=box(0.05,0.5,0.05,steel); p.position.set(1.75,1.8,z); g.add(p); }
    const step=box(0.5,0.06,0.5,blk); step.position.set(1.95,0.55,4.0); g.add(step);
    // low side cab (operator faces the aircraft when pushing)
    const cab=new THREE.Group(); cab.position.set(1.05,1.62,5.6); g.add(cab);
    const cb=box(1.4,0.55,1.9,y); cb.position.set(0,0.27,0); cab.add(cb);
    const glass=box(1.36,0.85,1.8,M(GLASS)); glass.position.set(0,0.98,0); cab.add(glass);
    for(const [px,pz] of [[-0.68,-0.92],[0.68,-0.92],[-0.68,0.92],[0.68,0.92]]){ const pl=box(0.07,0.88,0.07,blk); pl.position.set(px,0.98,pz); cab.add(pl); }
    const roof=box(1.5,0.12,2.0,y); roof.position.set(0,1.47,0); cab.add(roof);
    const seat=box(0.5,0.5,0.5,grey); seat.position.set(0,0.7,0.3); cab.add(seat);
    const mir=box(0.05,0.25,0.35,blk); mir.position.set(0.85,1.15,-0.9); cab.add(mir);
    // cradle: black base plate, wheel clamp paddles, lifting ramp and hydraulic rams
    const cr=box(2.0,0.22,1.9,blk); cr.position.set(0,0.3,0); g.add(cr);
    for(const sd of [-1,1]){ const cl=box(0.18,0.55,1.0,grey); cl.position.set(sd*0.78,0.65,0.15); g.add(cl);
      const ram=cyl(0.09,0.09,1.4,8,steel); ram.position.set(sd*0.9,0.75,1.0); ram.rotation.x=0.35; g.add(ram); }
    const ramp=box(1.9,0.1,0.8,grey); ramp.position.set(0,0.22,-1.25); ramp.rotation.x=0.2; g.add(ramp);
    const gate=box(1.7,0.4,0.15,grey); gate.position.set(0,0.62,1.02); g.add(gate);
    // four big wheels with yellow hubs; the rear pair sits beside the cradle in the U-frame
    const W=[]; for(const [z,r] of [[-0.9,0.6],[6.2,0.62]]) for(const sd of [-1,1]){ const wg=new THREE.Group(); wg.position.set(sd*1.55,r,z);
      const t=wheel(r,0.55); wg.add(t); const hub=cyl(r*0.45,r*0.45,0.58,10,y); hub.geometry.rotateY(Math.PI/2); wg.add(hub); g.add(wg); W.push({n:wg,r}); }
    // lights: amber beacon on the cab roof, headlights, red tail lights
    lightBar(g,3.2,5.6,0.35,['#ff9a00'],fl,1.6); fl.forEach(f=>{ f.m.position.x=1.05; if(f.sp) f.sp.position.x=1.05; });
    for(const sd of [-1,1]){ const hl=box(0.35,0.18,0.06,M('#fff6d0',true)); hl.position.set(sd*1.3,0.98,7.82); g.add(hl);
      const tl=box(0.3,0.15,0.06,M('#d01020',true)); tl.position.set(sd*1.42,1.1,-1.82); g.add(tl); }
    g.userData={flashers:fl,lights:{},tugWheels:W}; return g; }
  const VTYPE={'Fire truck':'fire','Police':'police','Ambulance':'ambulance','Follow-me':'follow','Passenger bus':'bus','Catering truck':'catering'};
  // real vehicle models (glTF): the file's front axis is turned to -z, the model is scaled to the vehicle's real length,
  // centred and set on the ground; the beacons of the hand-made model are kept on top of it
  const VGLB={}, VLEN={'Fire truck':12,'Police':4.6,'Ambulance':6.5,'Follow-me':4.4,'Passenger bus':13.8,'Catering truck':9};
  function useVehGLB(type,root,axis){
    const piv=new THREE.Group(); piv.add(root); piv.rotation.y={'+x':Math.PI/2,'-x':-Math.PI/2,'+z':Math.PI,'-z':0}[axis]||0; piv.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(piv), k=(VLEN[type]||6)/(box.max.z-box.min.z);
    piv.scale.setScalar(k); piv.position.set(-(box.min.x+box.max.x)/2*k,-box.min.y*k,-(box.min.z+box.max.z)/2*k);
    root.traverse(o=>{ if(!o.isMesh) return; const old=Array.isArray(o.material)?o.material[0]:o.material; if(old.map) old.map.encoding=THREE.LinearEncoding;
      o.material=new THREE.MeshLambertMaterial({map:old.map||null,color:old.map?'#ffffff':old.color,side:THREE.DoubleSide,alphaTest:old.alphaTest||0,transparent:!!old.transparent,opacity:old.opacity}); });
    const t=new THREE.Group(); t.add(piv); t.userData.h=(box.max.y-box.min.y)*k; VGLB[type]=t; }
  function vehicle(type){ const f=V[VTYPE[type]]||V.follow, g=f(); const T=VGLB[type]; if(!T) return g;
    // keep only the beacons (and their glow) of the hand-made vehicle, lifted to the roof of the real model
    const keep=new Set(); for(const fl of g.userData.flashers||[]){ keep.add(fl.m); if(fl.sp) keep.add(fl.sp); }
    // sit the beacon bar on the real roof under it (a ray straight down), not on top of the model's bounding box
    const bars=[...keep].filter(o=>o.isMesh), bot=Math.min(...bars.map(o=>o.position.y-0.15)), zc=bars.reduce((t,o)=>t+o.position.z,0)/Math.max(1,bars.length)*0.6;
    if(T.userData.roof==null||T.userData.roofZ!==zc){ T.updateMatrixWorld(true); const rc=new THREE.Raycaster(new THREE.Vector3(0,T.userData.h+5,zc),new THREE.Vector3(0,-1,0)), hit=rc.intersectObject(T,true)[0];
      T.userData.roof=hit?hit.point.y:T.userData.h; T.userData.roofZ=zc; }
    const dy=T.userData.roof+0.02-bot-0.06;   /* bar made slimmer (0.18 m) like a real roof light bar */
    for(const c of [...g.children]) if(!keep.has(c)) g.remove(c); else { c.position.y+=dy; c.position.z*=0.6; if(c.isMesh) c.scale.y=0.6; else c.position.y-=0.12; }
    g.add(T.clone()); return g; }
  // flasher animation: call every frame with time in seconds
  function animate(g,t,state){
    const u=g.userData; if(!u) return;
    (u.flashers||[]).forEach(f=>{ const on=((t*f.rate+f.ph)%1)<0.45; f.m.material=on?f.on:f.off; if(f.sp) f.sp.visible=on; });
    // engines: spool up after Start-Up (~4 s), run down after Switch Off (~8 s); speed in rad/s, time-based so any frame rate turns the same
    const dt=u.lastT==null?0:Math.max(0,Math.min(0.1,t-u.lastT)); u.lastT=t;
    const on=!!(state&&state.eng); u.spool=Math.max(0,Math.min(1,(u.spool||0)+(on?dt/4:-dt/8)));
    const run=u.spool*(state&&state.ias>5?1:0.8);
    if(u.props&&u.props.length) u.props.forEach(p=>p.rotation.z+=run*(p.userData.blades===2?24:20)*dt);
    if(u.fans&&u.fans.length) u.fans.forEach(f=>f.rotation.z+=run*8*dt);
    if(u.blur) u.blur.forEach(b=>{ b.visible=u.spool>0.15; b.material.opacity=0.28*u.spool; });
  }
  return { _GLB:GLB, nearBias, aircraft, vehicle, tug, animate, useGLB, useVehGLB, hasVehGLB:t=>!!VGLB[t], hasGLB:t=>!!GLB[t], SPEC:S, VTYPE };
})();
// ---------- fire effect for a crash (GND-05) ----------
MODELS.fire=function(size){ const g=new THREE.Group(), k=size||1, parts=[];
  const fm=[new THREE.MeshBasicMaterial({color:'#ff7a00',transparent:true,opacity:0.85,depthWrite:false}),new THREE.MeshBasicMaterial({color:'#ffd23a',transparent:true,opacity:0.8,depthWrite:false}),new THREE.MeshBasicMaterial({color:'#ff3b00',transparent:true,opacity:0.75,depthWrite:false})];
  const sm=new THREE.MeshLambertMaterial({color:'#2d2d2d',transparent:true,opacity:0.55,depthWrite:false});
  for(let i=0;i<14;i++){ const c=new THREE.Mesh(new THREE.ConeGeometry(2.2*k,7*k,7),fm[i%3]); c.position.set((Math.random()-0.5)*14*k,3.5*k,(Math.random()-0.5)*14*k); c.userData={ph:Math.random()*6,s:0.7+Math.random()*0.8}; g.add(c); parts.push(c); }
  const smoke=[]; for(let i=0;i<10;i++){ const m=new THREE.Mesh(new THREE.SphereGeometry(4*k,8,6),sm); m.userData={ph:Math.random(),x:(Math.random()-0.5)*8*k,z:(Math.random()-0.5)*8*k}; g.add(m); smoke.push(m); }
  g.userData={flashers:[],fire:{parts,smoke,k}}; return g; };
MODELS.animateFire=function(g,t){ const F=g.userData.fire; if(!F) return;
  F.parts.forEach(c=>{ const u=c.userData, f=0.75+0.35*Math.sin(t*9+u.ph)+0.15*Math.sin(t*23+u.ph*2); c.scale.set(u.s*f,u.s*(0.8+0.5*f),u.s*f); c.position.y=3.5*F.k*u.s*(0.8+0.5*f); });
  F.smoke.forEach(m=>{ const u=m.userData, ph=((t*0.12+u.ph)%1); m.position.set(u.x+ph*12*F.k,10*F.k+ph*60*F.k,u.z); m.scale.setScalar(0.6+ph*2.2); }); };
