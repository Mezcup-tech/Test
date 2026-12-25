'use strict';
// A single level set reconstructed from the FLIP markers is used everywhere,
// including spray. Density and its gradient give the meniscus and the wet edge.
class Sea {
  constructor(W,H,d,fluid,land){
    Object.assign(this,{W,H,fluid,land});
    const k=clamp(2.2/fluid.radius,.27,.68);
    this.mask=surface(W,H,k);this.mw=this.mask.canvas.width;this.mh=this.mask.canvas.height;
    const size=this.mw*this.mh;
    this.field=new Float32Array(size);
    this.image=this.mask.createImageData(this.mw,this.mh);
    this.rim=surface(W,H,k);
    this.light=this.mask.createImageData(this.mw,this.mh);
    this.paint=surface(W,H,Math.min(d,1.32));
    this.bubbles=[];this.ripples=[];this.last={};
    this.salt=new Float32Array(fluid.n);this.mixers=[];
    const rng=randomStream(11);
    for(let i=0;i<fluid.n;i++){
      this.salt[i]=(fluid.y[i]-fluid.level)/(H-fluid.level);
      if(rng()<.27)this.mixers.push(i);
    }
  }
  ripple(x,y,size){
    if(this.ripples.length<18)this.ripples.push({x,y,size,life:0});
  }
  update(dt,m){
    const {fluid:f,bubbles,land,last:p}=this;
    const a=f.energy();
    for(let i=bubbles.length-1;i>=0;i--){
      const b=bubbles[i];
      f.sample(b.x,b.y,p);
      b.life-=dt;
      if(b.life<=0||b.x<0||b.x>this.W||b.y<0||b.y>this.H){bubbles.splice(i,1);continue}
      const w=clamp(p.density*3);
      b.vx+=(p.vx-b.vx)*clamp(dt*8)*w+m.x*this.H*dt*(1-w)*2.1;
      b.vy+=(p.vy-b.vy)*clamp(dt*8)*w+m.y*this.H*dt*(1-w)*2.1;
      b.x+=(b.vx-m.gx*b.r*16*w)*dt;b.y+=(b.vy-m.gy*b.r*16*w)*dt;
    }
    if(a>.045){
      for(let j=0;j<a*dt*1050 && bubbles.length<275;j++){
        const i=Math.random()*f.n|0, x=f.x[i],y=f.y[i];
        const speed=Math.hypot(f.vx[i],f.vy[i])/this.H;
        if(speed<.08||f.sample(x,y,p).density>.78&&Math.random()>.06)continue;
        const r=.5+Math.random()**2*2.7;
        bubbles.push({x,y,vx:f.vx[i]*(1+Math.random()*.38),vy:f.vy[i]*(1+Math.random()*.4),life:Math.random()*1.25+.3,r});
      }
    }
    for(let i=this.ripples.length-1;i>=0;i--){
      if((this.ripples[i].life+=dt)>1.35)this.ripples.splice(i,1);
    }
  }
  reconstruct(t){
    const {fluid:f,W,H,mw:w,mh:h,field:F,image,rim,mask,light}=this;
    const ix=w/W,iy=h/H,R=3.82*f.radius*ix,sq=1/(R*R);
    const mid=Math.PI*R*R/3/(ix*iy*W*(H-f.level)/f.n);
    F.fill(0);
    for(let i=0;i<f.n;i++){
      const x=f.x[i]*ix-.5,y=f.y[i]*iy-.5;
      const x0=Math.max(0,Math.ceil(x-R)),x1=Math.min(w-1,Math.floor(x+R));
      const y0=Math.max(0,Math.ceil(y-R)),y1=Math.min(h-1,Math.floor(y+R));
      for(let row=y0;row<=y1;row++){
        const line=1-(row-y)*(row-y)*sq;
        for(let j=x0,u=row*w+x0;j<=x1;j++,u++){
          const s=line-(j-x)*(j-x)*sq;
          if(s>0)F[u]+=s*s;
        }
      }
    }
    const a=image.data,b=light.data,e=f.energy();
    const threshold=mid*(.44-e*.085);
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
      const off=k*4;
      if(!F[k]){a[off+3]=b[off+3]=0;continue}
      // Replicate fluid at solid boundaries only, so the water touches the glass.
      const edge=Math.min(x,w-1-x,y,h-1-y);
      const q=F[k]/threshold*(edge<2?.98+.97*(2-edge)/2:1);
      a[off+3]=255*clamp((q-.84)*3.2);
      if(q>1.55||q<.74||edge<1){b[off+3]=0;continue}
      const g=(F[k+w]-F[k-w])*.65+(F[k+1]-F[k-1])*.35;
      const edgeLight=clamp(1-Math.abs(q-1.08)*2.8);
      b[off]=g>-.12?185:63;b[off+1]=g>-.12?231:167;b[off+2]=253;
      b[off+3]=edgeLight*(100+115*e);
    }
    mask.putImageData(image,0,0);rim.putImageData(light,0,0);
  }
  draw(a,t,m,asleep=false){
    const {W,H,fluid:f,land:L,paint:c,ripples}=this;
    const E=f.energy(),depth=H-L.level;
    if(!asleep||!this.maskReady){this.reconstruct(t);this.maskReady=true}
    const up=clamp(m.gy),rough=clamp(E+.85*(1-up)+Math.abs(m.gx)*.44);
    // Reflection strips refract continuously. Water that climbs over the
    // town also carries a displaced view of the buildings through its body.
    c.globalCompositeOperation='source-over';c.globalAlpha=1;
    c.fillStyle='#063c68';c.fillRect(0,0,W,H);
    const ref=L.reflection, ry=ref.height/depth;
    const strip=Math.max(3,Math.round(H/210));
    const s=up>.995&&E<.05?Math.max(0,Math.floor(L.level-H*.09)):0;
    for(let y=s;y<H;y+=strip){
      const frac=(y-L.level)/depth;
      const travel=Math.sin(y*.049+t*1.53)*.48+Math.sin(y*.147-t*1.9)*.35+Math.sin(y*.26+t)*.17;
      let dx=travel*(2.5+rough*16)+Math.sin(y*.044-t*.8)*rough*14;
      let dy=Math.sin(y*.064+t)*(.88+rough*4.8);
      for(const r of ripples){
        const dist=Math.abs(y-r.y);
        if(dist<18)dy+=Math.sin(dist*.52-12*r.life)*clamp(1-r.life)*(.8-dist*.035);
      }
      const y0=clamp(Math.abs(y-L.level+dy),0,depth-strip-1);
      c.drawImage(ref,0,ry*y0,ref.width,strip*ry,dx-32,y,W+64,strip+.4);
      if(y<L.level-4||rough>.04){
        const alpha=clamp((L.level-y-5)/48)*.66;
        c.fillStyle='rgba(0,79,127,'+clamp(alpha+rough*.36)+')';
        c.fillRect(0,y,W,strip);
        if(alpha>0){
          c.globalAlpha=alpha*.7;
          const yy=clamp(y+dy*2,0,H-strip);
          c.drawImage(L.land,0,L.land.height*yy/H,L.land.width,L.land.height*strip/H,dx*.48-10,y,W+20,strip+.1);
          c.globalAlpha=1;
        }
      }
    }
    // Downsampling the impression before refraction softens the submerged writing.
    c.globalAlpha=.104;
    const sub=L.submerged;
    for(let y=0;y<depth*.56;y+=3){
      const warp=Math.sin(y*.25-t*2)*2.4+Math.sin(y*.16+t)*2.4;
      c.drawImage(sub,0,y*sub.height/depth,sub.width,3*sub.height/depth,warp,L.level+y,W,3.1);
    }
    c.globalAlpha=1;
    if(E>.08){
      c.globalCompositeOperation='lighter';
      for(const i of this.mixers){
        const speed=Math.min(1,Math.hypot(f.vx[i],f.vy[i])/H);
        if(speed<.075)continue;
        c.fillStyle=this.salt[i]>.47?'#44cffd':'#fde7c8';
        c.globalAlpha=Math.min(.04,speed*.046);
        c.beginPath();c.ellipse(f.x[i],f.y[i],f.radius*(1+speed*1.3),f.radius*.83,Math.atan2(f.vy[i],f.vx[i]),0,6.284);c.fill();
      }
      c.globalAlpha=1;
    }
    c.globalCompositeOperation='destination-in';layer(c,this.mask.canvas,W,H);
    c.globalCompositeOperation='source-over';
    layer(a,c.canvas,W,H);layer(a,this.rim.canvas,W,H);
    a.strokeStyle='#e7fcff';a.fillStyle='white';a.lineWidth=.85;
    for(const b of this.bubbles){
      a.globalAlpha=Math.min(.84,b.life*1.4);
      a.beginPath();a.arc(b.x,b.y,b.r,0,Math.PI*2);
      if(b.r<1.6)a.fill();else a.stroke();
    }
    a.globalAlpha=1;
  }
}
