/* ============ 3D particle tooth — draggable, cusps sculptées ============ */
(function(){
  const cv = document.getElementById('tooth');
  const ctx = cv.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W,H,DPR;
  function size(){DPR=Math.min(devicePixelRatio||1,2);const r=cv.getBoundingClientRect();
    W=r.width;H=r.height;cv.width=W*DPR;cv.height=H*DPR;ctx.setTransform(DPR,0,0,DPR,0,0)}
  size();addEventListener('resize',size);

  /* Molaire anatomique : couronne à DEUX CUSPIDES (bosses + sillon central) en haut,
     deux racines séparées par une arche en bas. */
  function buildParticles(){
    const pts=[], N=1100;
    for(let i=0;i<N;i++){
      const a=(i/N)*Math.PI*2, ca=Math.cos(a), sa=Math.sin(a);
      const w=0.62*(1+0.25*Math.max(0,-sa));          // couronne plus large
      const r=w/(1+0.35*Math.abs(ca*ca*ca));          // profil carré
      let X=ca*r, Y=sa*r;
      if(Y<0){                                        // sommet : cusps
        const cusp=0.10*Math.exp(-(Math.pow(Math.abs(X)-0.30,2))/0.016);
        const groove=0.055*Math.exp(-(X*X)/0.018);    // sillon central
        Y=Y - cusp + groove;
      } else {                                        // base : deux racines
        const g=Math.abs(X);
        const notch=Math.exp(-(g*g)/0.012);
        Y=sa*r*1.55 - notch*0.62;
      }
      pts.push([X,Y]);
    }
    return pts;
  }
  const outline=buildParticles();
  const P=[];
  /* remplissage : interpolation vers le centre -> toujours à l'intérieur du contour */
  const CY=0.02; // centre de masse approx.
  for(let i=0;i<outline.length;i++){
    const [ox,oy]=outline[i];
    for(let k=0;k<2;k++){
      const t=Math.sqrt(Math.random());
      const x=ox*t, y=CY+(oy-CY)*t;
      const z=(Math.random()*2-1)*0.32*(1-t*0.55);
      P.push({x,y,z,s:Math.random()<0.12?2.1:1.2,tw:Math.random()*6.28});
    }
  }
  /* particules de contour, plus brillantes */
  for(const [X,Y] of outline){
    for(let k=0;k<2;k++){
      P.push({x:X,y:Y,z:(Math.random()*2-1)*0.10,s:2.4,tw:Math.random()*6.28,edge:true});
    }
  }

  /* interaction : rotation à la souris / au doigt */
  let rotY=0.5, rotX=-0.12, vel=0, auto=0.004, dragging=false,lx=0,ly=0;
  cv.addEventListener('pointerdown',e=>{dragging=true;lx=e.clientX;ly=e.clientY;cv.setPointerCapture(e.pointerId)});
  cv.addEventListener('pointermove',e=>{if(!dragging)return;
    vel=(e.clientX-lx)*0.005; rotY+=vel; rotX+=(e.clientY-ly)*0.003;
    rotX=Math.max(-0.7,Math.min(0.7,rotX)); lx=e.clientX;ly=e.clientY;});
  cv.addEventListener('pointerup',()=>dragging=false);
  cv.addEventListener('pointercancel',()=>dragging=false);

  const gold=(a)=>`rgba(232,197,107,${a})`;
  const goldD=(a)=>`rgba(160,113,32,${a})`;
  let t0=0;
  function frame(ts){
    t0=ts/1000;
    if(!dragging){vel*=0.94; rotY+=vel+(reduced?0:auto);}
    const cx=W/2, cy=H/2, S=Math.min(W,H)*0.34;
    ctx.clearRect(0,0,W,H);
    const cY=Math.cos(rotY),sY=Math.sin(rotY),cX=Math.cos(rotX),sX=Math.sin(rotX);
    const proj=[];
    for(const p of P){
      const x1=p.x*cY+p.z*sY, z1=-p.x*sY+p.z*cY;
      const y1=p.y*cX - z1*sX, z2=p.y*sX + z1*cX;
      const f=1.9/(2.6+z2);
      proj.push({sx:cx+x1*S*f, sy:cy+y1*S*f, f, z:z2, p});
    }
    proj.sort((a,b)=>b.z-a.z);
    for(const q of proj){
      const tw=0.72+0.28*Math.sin(t0*2.2+q.p.tw);
      const a=Math.max(0,Math.min(1,(q.f-0.35)*0.95))*(q.p.edge?0.95*tw:0.55*tw);
      if(a<=0.02)continue;
      const r=q.p.s*q.f*(q.p.edge?1.25:1);
      ctx.beginPath();
      ctx.fillStyle=q.p.edge?gold(a):goldD(a*0.9);
      ctx.arc(q.sx,q.sy,Math.max(0.4,r),0,6.283);
      ctx.fill();
      if(q.p.edge&&r>1.6){
        ctx.fillStyle=`rgba(255,240,200,${a*0.5})`;
        ctx.fillRect(q.sx-0.4,q.sy-0.4,0.8,0.8);
      }
    }
    if(!reduced)requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

const menuButton=document.querySelector('.menu-toggle');const mainNav=document.getElementById('main-nav');
menuButton?.addEventListener('click',()=>{const open=menuButton.getAttribute('aria-expanded')==='true';menuButton.setAttribute('aria-expanded',String(!open));mainNav.classList.toggle('open',!open);});
mainNav?.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>{mainNav.classList.remove('open');menuButton?.setAttribute('aria-expanded','false');}));
document.getElementById('appointment-form')?.addEventListener('submit',event=>{event.preventDefault();const data=new FormData(event.currentTarget);const lines=['Bonjour, je souhaite demander un rendez-vous au Cabinet Dentaire Le Phénix.','Nom : '+data.get('name'),'Téléphone : '+data.get('phone'),'Motif : '+data.get('reason'),data.get('period')?'Période souhaitée : '+data.get('period'):'','Merci de me confirmer vos disponibilités.'].filter(Boolean);window.open('https://wa.me/2250777276097?text='+encodeURIComponent(lines.join(String.fromCharCode(10))),'_blank','noopener,noreferrer');});
/* ============ card tilt + glint ============ */
document.querySelectorAll('.tilt').forEach(c=>{
  c.addEventListener('pointermove',e=>{
    const r=c.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;
    c.style.transform=`rotateY(${(px-0.5)*10}deg) rotateX(${(0.5-py)*8}deg) translateZ(6px)`;
    c.style.setProperty('--mx',px*100+'%');c.style.setProperty('--my',py*100+'%');
  });
  c.addEventListener('pointerleave',()=>{c.style.transform='';});
});

/* ============ subtle scroll rise (content always visible) ============ */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.style.transform='none';io.unobserve(e.target)}}),{threshold:0.1});
document.querySelectorAll('.rv').forEach((el,i)=>{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.style.transform='translateY(14px)';
  el.style.transitionDelay=(i%3)*0.06+'s';
  io.observe(el);
});
