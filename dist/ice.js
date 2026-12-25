'use strict';
// Coordinates (u,z) run along the free surface and into the liquid. Inverting
// the area of a rectangle projected onto gravity gives the resting waterline.
function waterFrame(w,h,fill,gx,gy){
  const u=Math.abs(gx)*w,v=Math.abs(gy)*h, a=Math.max(u,v),b=Math.min(u,v);
  const depth=fill*a>b*.5?fill*a+b*.5:Math.sqrt(2*fill*a*b);
  const normal=(a+b)*.5-depth;
  const cx=w*.5+normal*gx, cy=h*.5+normal*gy;
  let lo=-Infinity,hi=Infinity;
  for(const [x,m,width] of [[cx,gy,w],[cy,-gx,h]]){
    if(Math.abs(m)<1e-6)continue;
    const i=-x/m,j=(width-x)/m;
    lo=Math.max(lo,Math.min(i,j));hi=Math.min(hi,Math.max(i,j));
  }
  return {x:cx+lo*gy,y:cy-lo*gx,angle:Math.atan2(-gx,gy),gx,gy,len:hi-lo,limit:depth*.52};
}
function icePattern(w,h,rng){
  const a=surface(w,h,1.3);
  const grd=a.createLinearGradient(0,0,0,h);
  for(const [k,c] of [[0,'#e3faff'],[.11,'#b5e3f6'],[.42,'#87c6e7'],[.86,'#619fc8'],[1,'#93ddf4']])grd.addColorStop(k,c);
  a.fillStyle=grd;a.fillRect(0,0,w,h);
  for(let i=0;i<w*.12;i++){
    const x=rng()*w,y=rng()*h;
    a.beginPath();a.moveTo(x,y);a.lineTo(x+rng()*60,y-h*.33);
    a.lineTo(x+rng()*44,y+h*.68);
    a.fillStyle=rng()>.3?'#edffff16':'#377c9c1a';a.fill();
  }
  for(let i=0;i<w*h*.032;i++){
    let x=w*rng(),y=rng()*h;
    a.fillStyle='rgba(247,255,255,'+(.08+rng()*.52)+')';
    const radius=.17+1.24*rng()**5;
    a.beginPath();a.arc(x,y,radius,0,6.284);a.fill();
    if(rng()<.08){
      a.strokeStyle='#e2faff45';a.lineWidth=.4;a.beginPath();a.moveTo(x,y);
      for(let j=0;j<3;j++){x+=rng()*12-5;y-=rng()*8;a.lineTo(x,y)}
      a.stroke();
    }
  }
  const px=a.getImageData(0,0,a.canvas.width,a.canvas.height),d=px.data;
  for(let i=0;i<d.length;i+=4){
    const value=(rng()+rng()-1)*12;
    d[i]+=value;d[i+1]+=value;d[i+2]+=value;
  }
  a.putImageData(px,0,0);
  return a.canvas;
}
function polygon(a,pts){
  a.beginPath();a.moveTo(pts[0].x,pts[0].y);
  for(let j=1;j<pts.length;j++)a.lineTo(pts[j].x,pts[j].y);
  a.closePath();
}
// Clip the frozen layer by the perpendicular bisectors of all nearby seeds.
// Each shard owns its polygon, texture coordinates and angular momentum.
function fracture(w,h){
  const sites=[],cells=[];
  const nc=clamp(Math.round(w/72),5,16),nr=clamp(Math.round(h/57),1,3);
  for(let j=0;j<nr;j++)for(let i=0;i<nc;i++)
    sites.push({x:(i+.15+.7*Math.random())*w/nc,y:(j+.12+.76*Math.random())*h/nr});
  for(const a of sites){
    let poly=[{x:0,y:-16},{x:w,y:-16},{x:w,y:h},{x:0,y:h}];
    for(const b of sites){
      if(a===b)continue;
      const dx=b.x-a.x,dy=b.y-a.y,k=(b.x*b.x+b.y*b.y-a.x*a.x-a.y*a.y)*.5;
      const next=[];
      let p=poly[poly.length-1],s=p.x*dx+p.y*dy-k;
      for(const q of poly){
        const t=q.x*dx+q.y*dy-k;
        if(t*s<0){
          const r=s/(s-t);next.push({x:p.x+(q.x-p.x)*r,y:p.y+(q.y-p.y)*r});
        }
        if(t<=0)next.push(q);
        p=q;s=t;
      }
      poly=next;
    }
    cells.push(poly);
  }
  return cells;
}
function poseShard(p){
  const c=Math.cos(p.angle)*p.scale,s=Math.sin(p.angle)*p.scale;
  for(let j=0;j<p.vertices.length;j++){
    const v=p.vertices[j],a=p.world[j];
    a.x=p.x+v.x*c-v.y*s;a.y=p.y+v.y*c+v.x*s;
  }
}
function collide(a,b){
  const dx=b.x-a.x,dy=b.y-a.y;
  if(dx*dx+dy*dy>(a.r*a.scale+b.r*b.scale)**2)return;
  let overlap=1e8,nx=0,ny=0;
  // Separating-axis test on both sets of polygon normals.
  for(const body of [a,b]){
    let v=body.world[body.world.length-1];
    for(const p of body.world){
      const size=Math.hypot(p.x-v.x,p.y-v.y)||1;
      const x=(p.y-v.y)/size,y=(v.x-p.x)/size;v=p;
      let minA=Infinity,maxA=-Infinity,minB=Infinity,maxB=-Infinity;
      for(const q of a.world){const k=q.x*x+q.y*y;minA=Math.min(minA,k);maxA=Math.max(maxA,k)}
      for(const q of b.world){const k=q.x*x+q.y*y;minB=Math.min(minB,k);maxB=Math.max(maxB,k)}
      const pen=Math.min(maxA,maxB)-Math.max(minA,minB);
      if(pen<=0)return;
      if(pen<overlap){const dir=dx*x+dy*y>0?1:-1;overlap=pen;nx=x*dir;ny=y*dir}
    }
  }
  const push=overlap*.48;
  a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push;
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
  if(closing>0){
    const j=closing*.59;
    a.vx-=nx*j;a.vy-=ny*j;b.vx+=nx*j;b.vy+=ny*j;
    const spin=clamp((dx*ny-dy*nx)*j/(a.r*b.r),-2.6,2.6);
    a.omega+=spin;b.omega+=spin;
  }
  poseShard(a);poseShard(b);
}
class Ice {
  constructor(W,H,d,fluid,land){
    Object.assign(this,{W,H,d,fluid,landscape:land});
    this.cold=0;this.pieces=[];this.frame=null;this.cooldown=0;this.probe={};
    this.thickness=0;
  }
  init(gx,gy){
    const f=this.frame=waterFrame(this.W,this.H,1-this.fluid.level/this.H,gx,gy);
    this.startX=gx;this.startY=gy;
    this.n=Math.ceil(f.len/3)+1;
    this.ice=new Float32Array(this.n);this.snow=new Float32Array(this.n);
    this.sheet=surface(f.len*1.15+4,f.limit*1.12+29,Math.min(this.d,1.55));
    this.crystal=icePattern(f.len+4,f.limit*1.12,randomStream(346));
    this.thickness=0;this.lastDraw=-Infinity;this.lastName=null;
  }
  land(x,y,size){
    const f=this.frame;
    if(!f||this.cold<.3)return false;
    const u=(x-f.x)*f.gy-(y-f.y)*f.gx,z=(x-f.x)*f.gx+(y-f.y)*f.gy;
    if(Math.abs(z)>this.fluid.radius*5||u<-2||u>f.len+2)return false;
    const i=clamp(Math.round(u/f.len*(this.n-1)),0,this.n-1);
    if(this.ice[i]>.014){
      const a=this.snow;
      for(let j=Math.max(i-4,0);j<=Math.min(i+4,a.length-1);j++){
        a[j]=Math.min(11,a[j]+Math.max(.16,size*.14)*Math.exp(-.16*(i-j)**2));
      }
      return true;
    }
    this.ice[i]=Math.max(.005,this.ice[i]);
    return false;
  }
  update(dt,t,m){
    const E=this.fluid.energy(),gx=m.gx,gy=m.gy;
    const shock=m.shake>.32;
    const moving=E>.095||m.shake>.14;
    this.cooldown=Math.max(0,this.cooldown-dt);
    if(this.frame&&(shock||E>.31||gx*this.startX+gy*this.startY<.965))this.breakAt(this.W*.5,this.H*.5,shock?1.2:.55);
    this.cold=moving||this.cooldown?0:this.cold+dt;
    if(this.cold>.26&&!this.frame)this.init(gx,gy);
    if(this.frame){
      const f=this.frame, goal=waterFrame(this.W,this.H,1-this.fluid.level/this.H,gx,gy);
      const drift=clamp(7*dt);
      const oldAngle=f.angle;
      f.angle+=Math.atan2(Math.sin(goal.angle-f.angle),Math.cos(goal.angle-f.angle))*drift;
      f.gx=-Math.sin(f.angle);f.gy=Math.cos(f.angle);
      f.x+=(goal.x-f.x)*drift;f.y+=(goal.y-f.y)*drift;
      f.len+=(goal.len-f.len)*drift;
      const a=this.ice,b=this.snow;
      if(!moving){
        // A propagating freezing front, seeded only by flakes or returning ice.
        const lateral=dt*1.42/Math.max(1,f.len/420);
        let last=0,max=0;
        for(let i=0;i<this.n;i++){
          const v=a[i],side=Math.max(last,a[i+1]||0);
          const val=v>0?v+dt/18.8:0;
          a[i]=Math.min(1,Math.max(val,side-lateral*.13,side>.006?.00025:0));
          last=v;max=Math.max(max,a[i]);
          if(i&&i<this.n-1)b[i]+=dt*.95*(b[i-1]+b[i+1]-2*b[i]);
        }
        this.thickness=max*f.limit;
      }
      if(this.thickness>.1&&(t-this.lastDraw> .095||this.lastName!==this.landscape.name||Math.abs(oldAngle-f.angle)>.001)){
        this.raster();this.lastDraw=t;this.lastName=this.landscape.name;
      }
    }
    if(this.pieces.length)this.stepShards(dt,m);
  }
  raster(){
    const a=this.sheet,f=this.frame,{W,H,ice,snow,n,landscape:land}=this;
    const w=f.len,h=f.limit, dx=w/(n-1);
    const edge=i=>ice[i]*h*(.975+.028*Math.sin(i*.39)+.016*Math.sin(i*1.76)+.025*Math.cos(i*.16));
    const top=i=>-Math.min(ice[i]*h,1.5+snow[i]+.7*Math.sin(i*.74));
    a.clearRect(0,0,a.canvas.width,a.canvas.height);a.save();a.translate(0,16);
    a.beginPath();a.moveTo(0,top(0));
    for(let i=1;i<n;i++)a.lineTo(i*dx,top(i));
    for(let i=n-1;i>=0;i--)a.lineTo(i*dx,edge(i));
    a.closePath();a.clip();
    a.globalAlpha=.84;a.drawImage(this.crystal,0,-13,w,h*1.12+13);
    a.globalAlpha=1;
    a.lineJoin='round';a.beginPath();
    for(let i=0;i<n;i++)a.lineTo(i*dx,edge(i));
    a.strokeStyle='#c2fbffbe';a.lineWidth=3.5;a.stroke();
    a.save();a.rotate(-f.angle);a.translate(-f.x,-f.y);
    a.globalAlpha=.92;
    a.drawImage(land.frozen,0,land.level,W,H-land.level);
    a.restore();
    a.beginPath();a.moveTo(0,-16);a.lineTo(w,-16);
    for(let i=n-1;i>=0;i--)a.lineTo(i*dx,top(i)+Math.min(2+snow[i]*.32,5));
    a.fillStyle='#f9ffff';a.fill();
    a.restore();
  }
  breakAt(x,y,strength=1){
    const f=this.frame;
    this.cold=0;this.cooldown=.95;
    if(!f)return;
    if(this.thickness>2){
      this.raster();
      const src=this.sheet.canvas,ratio=src.width/(Math.ceil(src.width/Math.min(this.d,1.55)));
      const cells=fracture(f.len,this.thickness*1.035);
      for(const cell of cells){
        const ux=cell.reduce((s,p)=>s+p.x,0)/cell.length,uz=cell.reduce((s,p)=>s+p.y,0)/cell.length;
        const height=this.ice[clamp(Math.round(ux/f.len*(this.n-1)),0,this.n-1)]*f.limit;
        if(height<1.6||uz>height+4)continue;
        const X=f.x+ux*f.gy+uz*f.gx,Y=f.y-ux*f.gx+uz*f.gy;
        if(X<0||Y<0||X>this.W||Y>this.H)continue;
        const verts=cell.map(p=>({x:p.x-ux,y:p.y-uz})), r=Math.max(...verts.map(p=>Math.hypot(p.x,p.y)));
        const img=surface(2*r+4,2*r+4,Math.min(this.d,1.55));img.translate(r+2,r+2);
        polygon(img,verts);img.clip();
        img.drawImage(src,-ux,-uz-16,src.width/ratio,src.height/ratio);
        img.globalCompositeOperation='source-atop';img.strokeStyle='#e7ffffe5';img.lineWidth=3.2;img.stroke();
        const dist=Math.hypot(X-x,Y-y),force=strength*(50+200*Math.exp(-dist/150));
        const water=this.fluid.sample(X,Y,this.probe);
        this.pieces.push({x:X,y:Y,vx:water.vx+force*((X-x)/(dist+2)+Math.random()-.5),
          vy:water.vy+force*((Y-y)/(dist+2)-.58),angle:f.angle,omega:(Math.random()-.5)*7,
          r,img:img.canvas,scale:1,life:1,vertices:verts,world:verts.map(()=>({x:0,y:0}))});
      }
      if(this.pieces.length>50)this.pieces.splice(0,this.pieces.length-50);
    }
    this.frame=this.sheet=this.crystal=null;
    this.thickness=0;
  }
  stepShards(dt,m){
    const {W,H,pieces,fluid,probe}=this;
    const gravity=2.4*H;
    for(let j=pieces.length-1;j>=0;j--){
      const p=pieces[j];
      poseShard(p);
      const center=fluid.sample(p.x,p.y,probe);
      let wet=2*center.density,ux=center.vx*wet,uy=center.vy*wet,torque=0;
      for(const v of p.world){
        const q=fluid.sample(v.x,v.y,probe);
        wet+=q.density;ux+=q.vx*q.density;uy+=q.vy*q.density;
        torque+=q.density*((v.x-p.x)*m.gy-(v.y-p.y)*m.gx);
      }
      const sub=wet/(p.world.length+2),g=gravity*(1-sub/ .76);
      const drag=clamp(dt*(.52+sub*6));
      const vx=ux/Math.max(.1,wet),vy=uy/Math.max(.1,wet);
      p.vx+=(vx-p.vx)*drag+g*m.x*dt;p.vy+=(vy-p.vy)*drag+g*m.y*dt;
      p.omega=clamp((p.omega-dt*torque*gravity/(p.r*p.r*p.world.length))*Math.exp(-dt*(.7+sub*2.6)),-5,5);
      p.x+=dt*p.vx;p.y+=dt*p.vy;p.angle+=dt*p.omega;
      if(sub>.1&&Math.hypot(p.vx-vx,p.vy-vy)>55){
        fluid.stir(p.x,p.y,(p.vx-vx)*dt*.48,(p.vy-vy)*dt*.48,p.r*p.scale);
      }
      p.life-=dt*(.047+.05*sub+.033*fluid.energy());
      const f=this.frame;
      if(f&&this.cold>.45){
        const u=(p.x-f.x)*f.gy-(p.y-f.y)*f.gx;
        const z=(p.x-f.x)*f.gx+(p.y-f.y)*f.gy;
        const i=clamp(Math.round(u/f.len*(this.n-1)),0,this.n-1);
        // Freeze at a floe's contact points as it settles back into the sheet.
        if(Math.abs(z)<p.r*.85){
          for(let k=Math.max(0,i-5);k<=Math.min(this.n-1,i+5);k++){
            this.ice[k]=Math.min(1,this.ice[k]+.12*dt*p.life*(1-Math.abs(i-k)/7));
          }
          p.life-=dt*(.08+this.ice[i]*.62);p.omega*=Math.exp(-dt*3);
        }
      }
      if(p.life<.025){pieces.splice(j,1);continue}
      p.scale=Math.sqrt(p.life);poseShard(p);
      for(const v of p.world){
        const x=clamp(v.x,0,W)-v.x,y=clamp(v.y,0,H)-v.y;
        if(x||y){
          if(x*p.vx<0)p.vx*=-.33;
          if(y*p.vy<0)p.vy*=-.33;
          p.x+=x;p.y+=y;p.omega*=.88;poseShard(p);
        }
      }
    }
    for(let j=0;j<pieces.length;j++)for(let k=0;k<j;k++)collide(pieces[j],pieces[k]);
    for(const p of pieces){
      let dx=0,dy=0;
      for(const v of p.world){
        dx+=clamp(v.x+dx,0,W)-v.x-dx;
        dy+=clamp(v.y+dy,0,H)-v.y-dy;
      }
      p.x+=dx;p.y+=dy;
    }
  }
  draw(a){
    for(const p of this.pieces){
      a.save();a.translate(p.x,p.y);a.rotate(p.angle);a.scale(p.scale,p.scale);
      a.globalAlpha=clamp(2.35*p.life);a.drawImage(p.img,-p.r-2,-p.r-2,p.r*2+4,p.r*2+4);a.restore();
    }
    if(!this.frame||this.thickness<=.1)return;
    const f=this.frame,src=this.sheet.canvas;
    a.save();a.translate(f.x,f.y);a.rotate(f.angle);
    a.drawImage(src,0,-16,src.width/Math.min(this.d,1.55),src.height/Math.min(this.d,1.55));a.restore();
  }
}
