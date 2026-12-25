/*
 * Free-surface 2D FLIP/PIC. World coordinates are CSS units, positive y down.
 * A one-cell halo surrounds a staggered (MAC) velocity grid. Cell index i,j
 * owns its left and top faces. Only the particles carry mass across steps.
 */
(() => {
  'use strict';
  class Fluid {
    constructor(W,H,level) {
      this.W=W; this.H=H; this.level=level;
      const depth=H-level, cell=Math.sqrt(W*depth/480);
      const cols=this.cols=Math.max(8,Math.round(W/cell));
      const rows=this.rows=Math.max(8,Math.round(H/cell));
      const dx=this.dx=W/cols, dy=this.dy=H/rows;
      const lines=Math.max(2,Math.round(depth/dy)*2), spacing=depth/lines;
      this.n=2*cols*lines;
      const stride=this.stride=cols+2, size=stride*(rows+2);
      this.radius=Math.min(dx/2,spacing)*.5;
      for(const field of ['x','y','vx','vy']) this[field]=new Float32Array(this.n);
      for(const field of ['u','v','wu','wv','preU','preV','mass','p','rhs','inv'])
        this[field]=new Float32Array(size);
      this.active=new Int32Array(size);
      this.wet=new Uint8Array(size);
      this.heights=new Float32Array(stride);
      this.head=new Int32Array(4*size);
      this.next=new Int32Array(this.n);
      this.restMass=2*dy/spacing;
      this._energy=0; this.lastDt=0;
      for(let j=1;j<=rows;j++) for(let i=1;i<=cols;i++){
        this.inv[i+j*stride]=1/(4-(i===1 || i===cols)-(j===1 || j===rows));
      }
      let seed=8123;
      const jitter=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5)*.045;
      for(let j=0,k=0;j<lines;j++) for(let i=0;i<cols*2;i++,k++){
        this.x[k]=(i+.5+jitter())*dx*.5;
        this.y[k]=level+(j+.5+jitter())*spacing;
      }
      this.heights.fill(level);
      this._scatter();
    }

    // Local impulse with a smooth compact kernel. The input is a change in
    // velocity, so the caller can use either a tap or a time-scaled drag.
    stir(x,y,vx,vy,radius) {
      const r2=radius*radius;
      if(!r2) return;
      for(let k=0;k<this.n;k++){
        const a=this.x[k]-x,b=this.y[k]-y,d=1-(a*a+b*b)/r2;
        if(d>0){
          this.vx[k]+=vx*d*d;
          this.vy[k]+=vy*d*d;
        }
      }
      this._energy=Math.max(.15,this._energy);
    }
    energy(){return this._energy;}
    surface(x){
      const f=Math.max(1,Math.min(this.cols,x/this.dx+.5)),i=f|0;
      return this.heights[i]+(this.heights[i+1]-this.heights[i])*(f-i);
    }

    // Pass a reusable object here to avoid allocations in the render loop.
    sample(x,y,out={}){
      const s=this.stride;
      const a=Math.min(this.cols,Math.max(1,x/this.dx+.5));
      const b=Math.min(this.rows,Math.max(1,y/this.dy+.5));
      const i=a|0,j=b|0,t=a-i,r=b-j,k=i+j*s;
      const {mass,u,v}=this;
      const l=(1-t)*(1-r),m=t*(1-r),n=(1-t)*r,o=t*r;
      out.density=Math.min(1,(mass[k]*l+mass[k+1]*m+mass[k+s]*n+mass[k+s+1]*o)/this.restMass);
      out.vx=(u[k]+u[k+1])*.5;
      out.vy=(v[k]+v[k+s])*.5;
      return out;
    }

    step(dt,ax,ay){
      if(!(dt>0)) return;
      dt=Math.min(.05,dt);
      // Extra grid solves only for long frames and fast flows.
      const speed=this._rms || 0;
      const steps=Math.min(4,Math.max(1,Math.ceil(dt/.034),
        Math.ceil((speed+dt*Math.hypot(ax,ay))*dt/(1.55*this.dx))));
      const h=dt/steps;
      for(let i=0;i<steps;i++){
        this._scatter();
        this._project(h,ax,ay);
        this._gather(h);
        this._separate();
      }
      this._measure();
    }

    _scatter(){
      const {x,y,vx,vy,u,v,wu,wv,wet,mass,stride:s}=this;
      const ix=1/this.dx,iy=1/this.dy;
      u.fill(0);v.fill(0);wu.fill(0);wv.fill(0);mass.fill(0);wet.fill(0);
      for(let k=0;k<this.n;k++){
        const a=x[k]*ix+1,b=y[k]*iy+1;
        const i=a|0,j=b|0,ic=(a-.5)|0,jc=(b-.5)|0;
        const sx=a-ic-.5, sy=b-jc-.5;
        wet[i+s*j]=1;
        const c=ic+s*jc;
        mass[c]+=(1-sx)*(1-sy); mass[c+1]+=sx*(1-sy);
        mass[c+s]+=(1-sx)*sy; mass[c+s+1]+=sx*sy;
        let f=i+s*jc, t=a-i, r=sy;
        let l=(1-t)*(1-r),m=t*(1-r),n=(1-t)*r,o=t*r;
        const U=vx[k], V=vy[k];
        wu[f]+=l; wu[f+1]+=m; wu[f+s]+=n; wu[f+s+1]+=o;
        u[f]+=l*U; u[f+1]+=m*U; u[f+s]+=n*U; u[f+s+1]+=o*U;
        f=ic+s*j; t=sx; r=b-j;
        l=(1-t)*(1-r);m=t*(1-r);n=(1-t)*r;o=t*r;
        wv[f]+=l; wv[f+1]+=m; wv[f+s]+=n; wv[f+s+1]+=o;
        v[f]+=l*V; v[f+1]+=m*V; v[f+s]+=n*V; v[f+s+1]+=o*V;
      }
      // Reflect the kernel at the vessel walls, including the corners.
      for(let j=0;j<=this.rows+1;j++){
        const c=j*s;
        mass[c+1]+=mass[c]; mass[c+s-2]+=mass[c+s-1];
      }
      for(let i=1;i<=this.cols;i++){
        mass[s+i]+=mass[i]; mass[s*this.rows+i]+=mass[s*(this.rows+1)+i];
      }
    }

    _project(dt,ax,ay){
      const {cols,rows,stride:s,wet,active,p,rhs,inv,mass,u,v,preU,preV,wu,wv}=this;
      const gx=ax*dt, gy=ay*dt;
      // Preserve the unprojected field for the FLIP increments. Faces that
      // border air on both sides must not contribute to interpolation.
      let count=0;
      for(let j=1;j<=rows+1;j++) for(let i=1,c=j*s+1;i<=cols+1;i++,c++){
        if(wet[c]) active[count++]=c;
        else p[c]=0;
        if(wet[c] || wet[c-1]){
          preU[c]=wu[c]>0?u[c]/wu[c]:0;
          u[c]=(i===1 || i===cols+1)?0:preU[c]+gx;
        }else u[c]=0;
        if(wet[c] || wet[c-s]){
          preV[c]=wv[c]>0?v[c]/wv[c]:0;
          v[c]=(j===1 || j===rows+1)?0:preV[c]+gy;
        }else v[c]=0;
      }
      const rest=this.restMass, gain=.048*this.dx/dt;
      const carry=this.lastDt?Math.min(1.5,dt/this.lastDt):0;
      const first=this.lastDt===0;
      this.lastDt=dt;
      for(let k=0;k<count;k++){
        const c=active[k];
        // Correct density drift on both sides of the target in the bulk.
        // A low density at the free surface is expected and needs no repair.
        const interior=wet[c-1]+wet[c+1]+wet[c-s]+wet[c+s]===Math.round(1/inv[c]);
        const err=mass[c]/rest-1;
        rhs[c]=u[c]-u[c+1]+v[c]-v[c+s]+gain*(interior?Math.min(1,Math.max(-.35,err)):Math.max(0,err));
        p[c]=first?Math.max(0,gy*((c/s|0)-this.rows+Math.round((this.H-this.level)/this.dy))):p[c]*carry;
      }
      // SOR pressure projection, with p in velocity units. Air pressure is
      // zero. The diagonal omits solid neighbours for no-throughflow walls.
      // Clamping tensile pressure lets liquid detach on a complete inversion.
      for(let it=0;it<19;it++) for(let k=0;k<count;k++){
        const c=active[k];
        const target=(rhs[c]+p[c-1]+p[c+1]+p[c-s]+p[c+s])*inv[c];
        p[c]=Math.max(0,p[c]+1.78*(target-p[c]));
      }
      for(let k=0;k<count;k++){
        const c=active[k], q=p[c];
        u[c]-=q;u[c+1]+=q;v[c]-=q;v[c+s]+=q;
      }
      for(let j=1;j<=rows;j++) u[j*s+1]=u[j*s+cols+1]=0;
      for(let i=1;i<=cols;i++) v[s+i]=v[(rows+1)*s+i]=0;
    }

    _gather(dt){
      const {x,y,vx,vy,u,v,preU,preV,wet,stride:s}=this;
      const ix=1/this.dx,iy=1/this.dy;
      const flip=Math.pow(.92,60*dt), drag=Math.exp(-1.16*dt);
      const cap=2.6*this.dx/dt;
      for(let k=0;k<this.n;k++){
        const a=x[k]*ix+1,b=y[k]*iy+1;
        const i=a|0,j=b|0,ic=(a-.5)|0,jc=(b-.5)|0;
        let f=i+s*jc, t=a-i, r=b-jc-.5;
        let l=(wet[f]|wet[f-1])*(1-t)*(1-r),
            m=(wet[f+1]|wet[f])*t*(1-r),
            n=(wet[f+s]|wet[f+s-1])*(1-t)*r,
            o=(wet[f+s+1]|wet[f+s])*t*r;
        let norm=1/(l+m+n+o);
        const picX=(l*u[f]+m*u[f+1]+n*u[f+s]+o*u[f+s+1])*norm;
        const oldX=(l*preU[f]+m*preU[f+1]+n*preU[f+s]+o*preU[f+s+1])*norm;
        f=ic+s*j; t=a-ic-.5; r=b-j;
        l=(wet[f]|wet[f-s])*(1-t)*(1-r);
        m=(wet[f+1]|wet[f+1-s])*t*(1-r);
        n=(wet[f+s]|wet[f])*(1-t)*r;
        o=(wet[f+s+1]|wet[f+1])*t*r;
        norm=1/(l+m+n+o);
        const picY=(l*v[f]+m*v[f+1]+n*v[f+s]+o*v[f+s+1])*norm;
        const oldY=(l*preV[f]+m*preV[f+1]+n*preV[f+s]+o*preV[f+s+1])*norm;
        const U=Math.max(-cap,Math.min(cap,drag*(picX+flip*(vx[k]-oldX))));
        const V=Math.max(-cap,Math.min(cap,drag*(picY+flip*(vy[k]-oldY))));
        vx[k]=U;vy[k]=V;
        x[k]+=U*dt; y[k]+=V*dt;
      }
    }

    _separate(){
      // Short-range particle regularisation prevents grid-scale voids after
      // impacts. A half-cell linked list visits each nearby pair only once.
      const {x,y,vx,vy,head,next,stride,dx,dy,W,H}=this;
      const s=2*stride, ix=2/dx,iy=2/dy;
      const d=Math.min(this.radius*1.94,.492*dy),d2=d*d,b=d*.5;
      head.fill(-1);
      for(let k=0;k<this.n;k++){
        let X=Math.min(W-b,Math.max(b,x[k])),Y=Math.min(H-b,Math.max(b,y[k]));
        if(x[k]!==X) vx[k]*=-.05;
        if(y[k]!==Y) vy[k]*=-.05;
        const center=((X*ix)|0)+1+s*(((Y*iy)|0)+1);
        for(let base=center-s;base<=center+s;base+=s) for(let c=base-1;c<=base+1;c++){
          for(let q=head[c];q!==-1;q=next[q]){
            const a=X-x[q],e=Y-y[q],r=a*a+e*e;
            if(r<d2 && r>1e-8){
              const move=.43*(d/Math.sqrt(r)-1);
              X+=move*a;Y+=move*e;
              x[q]-=move*a;y[q]-=move*e;
            }
          }
        }
        next[k]=head[center];head[center]=k;
        x[k]=X;y[k]=Y;
      }
      for(let k=0;k<this.n;k++){
        x[k]=Math.max(b,Math.min(W-b,x[k]));
        y[k]=Math.max(b,Math.min(H-b,y[k]));
      }
    }

    _measure(){
      const {x,y,vx,vy,heights,cols,dx,H}=this;
      heights.fill(H);
      let energy=0;
      for(let k=0;k<this.n;k++){
        const i=(x[k]/dx|0)+1;
        if(y[k]<heights[i]) heights[i]=y[k];
        energy+=vx[k]*vx[k]+vy[k]*vy[k];
      }
      // Reject isolated spray when looking for the continuous upper surface.
      let left=heights[1];
      heights[cols+1]=heights[cols];
      for(let i=1;i<=cols;i++){
        const mid=heights[i],right=heights[i+1];
        const median=Math.max(Math.min(left,mid),Math.min(Math.max(left,mid),right));
        heights[i]=median===H?H:Math.max(0,median-this.radius);
        left=mid;
      }
      this._rms=Math.sqrt(energy/this.n);
      this._energy=Math.min(1,this._rms/(H*.25));
    }
  }
  window.Fluid=Fluid;
})();
