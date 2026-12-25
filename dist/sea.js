'use strict';
// Tileable, directional wave spectra. Several swell and capillary wave bands
// travel at different speeds. Sample their slopes, not a row of the picture.
let spectrum;
function waveSpectrum(){
  if(spectrum)return spectrum;
  const n=256,random=randomStream(12025);
  const x=new Float32Array(n*n),y=new Float32Array(n*n);
  const sine=Float32Array.from({length:n},(_,i)=>Math.sin(i*Math.PI/128));
  let xx=0,yy=0;
  for(let j=0;j<35;j++){
    const f=2+Math.floor(random()**1.5*13),a=(random()-.5)*1.78;
    const kx=Math.round(f*Math.sin(a)),ky=Math.round(f*Math.cos(a));
    const offset=random()*n|0;
    const ax=kx/f,ay=ky/f;
    xx+=ax*ax/2;yy+=ay*ay/2;
    for(let k=0,v=0;v<n;v++){
      let p=offset+v*ky;
      for(let u=0;u<n;u++,k++,p+=kx){
        const s=sine[p&255];x[k]+=ax*s;y[k]+=ay*s;
      }
    }
  }
  const sx=1/Math.sqrt(xx),sy=1/Math.sqrt(yy);
  for(let i=0;i<x.length;i++){x[i]*=sx;y[i]*=sy}
  return spectrum={x,y};
}
function waveAt(tile,x,y){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  const l=u&255,r=(u+1)&255,t=(v&255)<<8,d=((v+1)&255)<<8;
  return (tile[t+l]*(1-a)+tile[t+r]*a)*(1-b)+(tile[d+l]*(1-a)+tile[d+r]*a)*b;
}

// The same displacement, illumination and coverage map drives the GPU
// and 2D samplers, including on phones where WebGL has been disabled.
class WaterLens {
  constructor(W,H,d,land){
    const scale=Math.min(d,1.65,Math.sqrt(1600000/(W*H)));
    this.W=W;this.H=H;this.land=land;
    const ref=surface(W,H,scale);
    // Cover every texel even when rounding a fractional device pixel ratio.
    ref.setTransform(ref.canvas.width/W,0,0,ref.canvas.height/H,0,0);
    // Behind a breaker, see the town through moving, blue-green water.
    const inset=H*.055;
    ref.drawImage(land.land,0,0,W,H);
    const wash=ref.createLinearGradient(0,0,0,land.level);
    wash.addColorStop(0,'rgba(8,106,147,.42)');
    wash.addColorStop(.85,'rgba(11,104,144,.49)');
    wash.addColorStop(1,'rgba(33,134,160,.60)');
    ref.fillStyle=wash;ref.fillRect(0,0,W,land.level+1);
    ref.drawImage(land.reflection,0,land.level,W,H-land.level);
    // Feather the sand/water boundary inside a wave passing the shoreline.
    const blend=surface(W,inset,scale);
    blend.drawImage(land.reflection,0,0,land.reflection.width,1,0,0,W,inset);
    blend.globalCompositeOperation='destination-in';
    const fade=blend.createLinearGradient(0,0,0,inset);
    fade.addColorStop(0,'#0000');fade.addColorStop(1,'#000');
    blend.fillStyle=fade;blend.fillRect(0,0,W,inset);
    ref.drawImage(blend.canvas,0,land.level-inset,W,inset);
    this.ref=ref;
    this.canvas=document.createElement('canvas');
    this.canvas.width=ref.canvas.width;this.canvas.height=ref.canvas.height;
    try{this.startGPU()}catch(e){this.dispose()}
    if(!this.gl)this.startCPU();
  }
  startGPU(){
    const gl=this.gl=this.canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,
      premultipliedAlpha:true,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
    if(!gl||!gl.createShader){this.gl=null;return}
    const p=gl.createProgram();
    function attach(type,source){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,source);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      attribute vec2 point;
      varying vec2 uv;
      void main(){
        gl_Position=vec4(point,0.,1.);
        uv=vec2(.5,.5)+point*vec2(.5,-.5);
      }`);
    attach(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec2 uv;
      uniform sampler2D scene,flow,letters;
      uniform vec2 pixels;
      uniform float level,rough;
      void main(){
        vec4 field=texture2D(flow,uv);
        if(field.a<.004){gl_FragColor=vec4(0.);return;}
        vec2 shift=(field.rg*255.-128.)*pixels;
        vec2 border=pixels*9.;
        vec2 p=clamp(uv+shift,border,1.-border);
        float z=(uv.y-level)/(1.-level);
        float swell=max(rough,1.-smoothstep(-.115,.0,z));
        vec3 col=texture2D(scene,p).rgb;
        if(swell>.002){
          vec2 foamUV=vec2(uv.x,.66+.23*uv.y)+shift*1.6;
          vec3 sea=texture2D(scene,clamp(foamUV,border,1.-border)).rgb;
          col=mix(col,sea*vec3(.75,1.08,1.09)+vec3(.0,.032,.05),swell*.48);
        }
        if(z>0. && z<.64){
          vec4 ink=texture2D(letters,vec2(uv.x,z)+shift*vec2(1.38,2.1));
          col=mix(col,ink.rgb,ink.a*.142);
        }
        float light=(field.b*255.-55.)/255.;
        col+=light*mix(vec3(.37,.84,.96),vec3(1.,.992,.89),smoothstep(.0,.23,light));
        gl_FragColor=vec4(col*field.a,field.a);
      }`);
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const a=gl.getAttribLocation(p,'point');
    gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
    for(const [i,name] of ['scene','flow','letters'].entries()){
      gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,dir,gl.CLAMP_TO_EDGE);
      for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,f,gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(p,name),i);
    }
    this.rough=gl.getUniformLocation(p,'rough');
    gl.uniform1f(gl.getUniformLocation(p,'level'),this.land.level/this.H);
    gl.uniform2f(gl.getUniformLocation(p,'pixels'),.2/this.W,.2/this.H);
    gl.activeTexture(gl.TEXTURE0);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.ref.canvas);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Water texture');
  }
  dispose(){
    this.gl?.getExtension?.('WEBGL_lose_context')?.loseContext();this.gl=null;
  }
  draw(a,map,w,h,rough){
    let gl=this.gl;
    if(gl&&gl.isContextLost()){this.gl=null;this.startCPU();gl=null}
    if(gl){
      if(this.ink!==this.land.submerged){
        this.ink=this.land.submerged;
        gl.activeTexture(gl.TEXTURE2);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,this.ink);
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,map);
      gl.uniform1f(this.rough,rough);
      gl.drawArrays(gl.TRIANGLES,0,3);
      layer(a,this.canvas,this.W,this.H);
    }else this.drawCPU(a,map,w,h,rough);
  }
  startCPU(){
    const k=Math.min(1,Math.sqrt(460000/(this.W*this.H)));
    const paint=this.cpu=surface(this.W,this.H,k);
    const {width:w,height:h}=paint.canvas;
    paint.setTransform(1,0,0,1,0,0);
    paint.drawImage(this.ref.canvas,0,0,w,h);
    this.photo=paint.getImageData(0,0,w,h).data;
    this.result=paint.createImageData(w,h);
    this.ink=null;
  }
  drawCPU(a,map,n,m,rough){
    const {width:w,height:h,data:out}=this.result,{photo,land,W,H}=this;
    const ox=.2*w/W,oy=.2*h/H,level=land.level/H;
    if(this.ink!==land.submerged){
      this.ink=land.submerged;
      this.letterPixels=this.ink.getContext('2d').getImageData(0,0,this.ink.width,this.ink.height).data;
    }
    const ink=this.letterPixels,iw=this.ink.width,ih=this.ink.height;
    for(let y=0,dst=0;y<h;y++){
      const v=clamp((y+.5)*m/h-.5,0,m-1.0001),j=v|0,fy=v-j;
      const z=(y/h-level)/(1-level),blend=.48*Math.max(rough,clamp(-z*8.7));
      for(let x=0;x<w;x++,dst+=4){
        const u=clamp((x+.5)*n/w-.5,0,n-1.0001),i=u|0,fx=u-i;
        const l=(j*n+i)*4,b=l+4*n;
        if(!(map[l+3]|map[l+7]|map[b+3]|map[b+7])){out[dst+3]=0;continue}
        const p=(1-fx)*(1-fy),q=fx*(1-fy),r=(1-fx)*fy,s=fx*fy;
        const dx=(map[l]*p+map[l+4]*q+map[b]*r+map[b+4]*s-128)*ox;
        const dy=(map[l+1]*p+map[l+5]*q+map[b+1]*r+map[b+5]*s-128)*oy;
        const light=map[l+2]*p+map[l+6]*q+map[b+2]*r+map[b+6]*s-55;
        out[dst+3]=map[l+3]*p+map[l+7]*q+map[b+3]*r+map[b+7]*s;
        const X=clamp(x+dx,1,w-2.001),Y=clamp(y+dy,1,h-2.001);
        const source=((X|0)+(Y|0)*w)*4,row=source+4*w;
        const ax=X-(X|0),ay=Y-(Y|0);
        const k1=(1-ax)*(1-ay),k2=ax*(1-ay),k3=(1-ax)*ay,k4=ax*ay;
        let red=photo[source]*k1+photo[source+4]*k2+photo[row]*k3+photo[row+4]*k4;
        let green=photo[source+1]*k1+photo[source+5]*k2+photo[row+1]*k3+photo[row+5]*k4;
        let blue=photo[source+2]*k1+photo[source+6]*k2+photo[row+2]*k3+photo[row+6]*k4;
        if(blend>.002){
          const k=4*((clamp(x+dx*1.6,1,w-2)|0)+w*(clamp(.66*h+.23*y+1.6*dy,1,h-2)|0));
          red+=(photo[k]*.75-red)*blend;green+=(photo[k+1]*1.08+8-green)*blend;blue+=(photo[k+2]*1.09+13-blue)*blend;
        }
        if(z>0&&z<.64){
          const k=4*((clamp((x+1.38*dx)*iw/w,0,iw-1)|0)+iw*(clamp((z+2.1*dy/h)*ih,0,ih-1)|0));
          const f=ink[k+3]*.142/255;
          red+=(ink[k]-red)*f;green+=(ink[k+1]-green)*f;blue+=(ink[k+2]-blue)*f;
        }
        const glint=clamp(light/58);
        out[dst]=red+light*(.37+.63*glint);out[dst+1]=green+light*(.84+.15*glint);out[dst+2]=blue+light*(.96-.07*glint);
      }
    }
    this.cpu.putImageData(this.result,0,0);layer(a,this.cpu.canvas,W,H);
  }
}

// The optical field and the free surface are driven by the very same FLIP
// particles. Each marker carries a little of its original colour as it mixes.
class Sea {
  constructor(W,H,d,fluid,land){
    Object.assign(this,{W,H,d,fluid,land});
    const k=clamp(2.2/fluid.radius,.265,.65);
    const w=this.mw=Math.ceil(W*k),h=this.mh=Math.ceil(H*k);
    const size=w*h;
    for(const key of ['field','u','v','tint','light','coverage','ringX','ringY'])this[key]=new Float32Array(size);
    this.map=new Uint8Array(size*4);
    this.bubbles=[];this.ripples=[];this.last={};this.rough=0;
    this.salt=new Float32Array(fluid.n);
    for(let i=0;i<fluid.n;i++)this.salt[i]=(fluid.y[i]-fluid.level)/(H-fluid.level)-.5;
  }
  ripple(x,y,size){
    if(this.ripples.length<24)this.ripples.push({x,y,size,life:0});
  }
  update(dt,m){
    const {fluid:f,bubbles,land,last:p}=this;
    const a=f.energy();
    const target=clamp(a*.94+.8*(1-clamp(m.gy))+Math.abs(m.gx)*.47);
    this.rough+=(target-this.rough)*(1-Math.exp(-dt*(target>this.rough?7:2.6)));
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
  reconstruct(){
    const {fluid:f,W,H,mw:w,mh:h,field:F,u,v,tint,salt,coverage,light}=this;
    const ix=w/W,iy=h/H,R=3.82*f.radius*ix,sq=1/(R*R);
    const mid=Math.PI*R*R/3/(ix*iy*W*(H-f.level)/f.n);
    F.fill(0);u.fill(0);v.fill(0);tint.fill(0);
    for(let i=0;i<f.n;i++){
      const x=f.x[i]*ix-.5,y=f.y[i]*iy-.5,vx=f.vx[i]/H,vy=f.vy[i]/H;
      const x0=Math.max(0,Math.ceil(x-R)),x1=Math.min(w-1,Math.floor(x+R));
      const y0=Math.max(0,Math.ceil(y-R)),y1=Math.min(h-1,Math.floor(y+R));
      for(let row=y0;row<=y1;row++){
        const line=1-(row-y)*(row-y)*sq;
        for(let j=x0,k=row*w+x0;j<=x1;j++,k++){
          const s=line-(j-x)*(j-x)*sq;
          if(s<=0)continue;
          const weight=s*s;
          F[k]+=weight;u[k]+=vx*weight;v[k]+=vy*weight;tint[k]+=salt[i]*weight;
        }
      }
    }
    const e=f.energy(),threshold=mid*(.44-e*.085);
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
      const edge=Math.min(x,w-1-x,y,h-1-y);
      const q=F[k]/threshold*(edge<2?.98+.97*(2-edge)/2:1);
      coverage[k]=clamp((q-.84)*3.2);
      light[k]=0;
      if(q<.5)continue;
      u[k]/=F[k];v[k]/=F[k];tint[k]/=F[k];
      if(q>1.68||edge<1)continue;
      const g=(F[k+w]-F[k-w])*.65+(F[k+1]-F[k-1])*.35;
      const speed=clamp((Math.abs(u[k])+Math.abs(v[k]))*2.7);
      const edgeLight=clamp(1-Math.abs(q-1.08)*2.8);
      // A thin shaded trough behind the meniscus and broken foam at speed.
      light[k]=edgeLight*((g>-.12?19:-12)+speed*127)-clamp(1-Math.abs(q-1.39)*4.5)*(5+speed*27);
    }
  }
  disturbances(m){
    const {ringX:X,ringY:Y,mw:w,mh:h,W,H}=this;
    X.fill(0);Y.fill(0);
    for(const r of this.ripples){
      const size=r.size,life=r.life;
      const reach=(1-Math.exp(-life*2.3))*(12+size*5.2);
      const kx=W/w,ky=H/h,range=reach+9,dx=range/kx,dy=range/ky;
      const x=r.x/kx,y=r.y/ky,amp=clamp(1-life/1.35)*(.85+size*.6);
      for(let j=Math.max(0,Math.floor(y-dy));j<h&&j<=y+dy;j++){
        for(let i=Math.max(0,Math.floor(x-dx));i<w&&i<=x+dx;i++){
          const u=(i-x)*kx,v=(j-y)*ky;
          const a=u*m.gy-v*m.gx,b=(v*m.gy+u*m.gx)*2.35;
          const d=Math.sqrt(a*a+b*b),delta=d-reach;
          if(delta>7||delta< -11)continue;
          const q=Math.cos(delta*.67)*amp/(1+delta*delta*.053)/(d+1);
          X[i+j*w]+=q*u;Y[i+j*w]+=q*v*2.35;
        }
      }
    }
  }
  optics(t,m){
    const {W,H,mw:w,mh:h,map,field,coverage,rough,fluid,ringX,ringY,u,v,tint,light}=this;
    const {x:tx,y:ty}=waveSpectrum(),level=fluid.level,depth=H-level;
    const sx=W/w,sy=H/h,sz=clamp(H/820,.65,1.52);
    const energy=fluid.energy();
    const A=t*5.2,B=t*7.8,C=t*10.6;
    this.disturbances(m);
    for(let y=0,k=0;y<h;y++){
      const py=(y+.5)*sy-level;
      const z=clamp(py/depth);
      // Wave spacing grows with distance from the quay, just as in the
      // source photograph. Integrate the spacing to avoid a fold near shore.
      const Y=(py<0?py*1.14:depth*1.42*Math.log(1+z*2.23))/sz;
      const stretch=.96/(sz*(.83+.47*z));
      const foreground=clamp((z-.53)*3.2);
      const lift=clamp(z*7+.04+rough*.94);
      const swell=(.42+lift*.62+z*.51+rough*1.3)*sz;
      const sparkling=lift*(1-.55*foreground);
      for(let x=0;x<w;x++,k++){
        const off=k*4;
        if(!field[k]||coverage[k]===0){
          map[off]=map[off+1]=128;map[off+2]=55;map[off+3]=0;continue;
        }
        const driftX=u[k],driftY=v[k],motion=clamp(Math.abs(driftX)+Math.abs(driftY));
        const X=(x+.5)*sx*stretch;
        const ox=driftX*19,oy=driftY*14;
        const a=X*.63-A-ox,b=Y*.73+B-oy;
        const c=X*1.21+Y*.23+B-ox,d=Y*1.64-X*.16-C-oy;
        const ax=waveAt(tx,a,b),ay=waveAt(ty,a,b);
        const bx=waveAt(tx,c,d),by=waveAt(ty,c,d);
        const small=waveAt(ty,X*2.72-Y*.37+C,Y*3.65+X*.33+C*1.37);
        const dx=((ax*1.3+bx*.63+.20*small)*swell+(ringX[k]-driftX*10)*sz)*Math.min(1,x*.18,(w-1-x)*.18);
        const dy=((ay*.97+by*.44+.19*small)*swell+(ringY[k]-driftY*9)*sz)*Math.min(1,y*.18,(h-1-y)*.18);
        // Only facets facing the light flash gold. Finer crossed waves
        // focus softer moving bands of turquoise over the submerged rocks.
        const slope=ay*.72+by*.62+small*.46;
        const glint=clamp((slope-1.97)*1.32)*clamp(1.18-Math.abs(ax*.76+bx*.5));
        const streak=clamp(1-Math.abs(ax*.66+by*.63+small*.34)*4.1);
        const caustic=(streak*streak*24-1.85)*foreground*(.69+.22*ay);
        const l=(slope*4.4+glint*glint*89)*sparkling+caustic+light[k]*(1+small*.24)
            +(ringY[k]*11+ringX[k]*6)+energy*tint[k]*26+motion*9;
        map[off]=clamp(128.5+5*dx,0,255);map[off+1]=clamp(128.5+5*dy,0,255);
        map[off+2]=clamp(55.5+l,0,255);map[off+3]=coverage[k]*255;
      }
    }
  }
  draw(a,t,m,asleep=false){
    const {W,H,d,land}=this;
    if(!this.lens)this.lens=new WaterLens(W,H,d,land);
    if(!asleep||!this.maskReady){this.reconstruct();this.maskReady=true}
    this.optics(t,m);
    this.lens.draw(a,this.map,this.mw,this.mh,this.rough);
    a.strokeStyle='#e7fcff';a.fillStyle='white';a.lineWidth=.8;
    for(const b of this.bubbles){
      a.globalAlpha=Math.min(.73,b.life*1.4);
      a.beginPath();a.arc(b.x,b.y,b.r,0,Math.PI*2);
      if(b.r<1.6)a.fill();else a.stroke();
    }
    a.globalAlpha=1;
  }
}
