global.window=global;require('../dist/fluid.js');
const assert=require('node:assert/strict');
for(const [w,h,rate] of [[390,844,60],[375,780,30],[1280,720,60],[390,844,120]]){
 const top=w<h?.477:.505;const fluid=new Fluid(w,h,h*top), n=fluid.n;
 let t=0;
 function step(gx,gy,seconds){
   const frames=Math.round(seconds*rate);
   for(let i=0;i<frames;i++,t+=1/rate){
     const x=typeof gx==='function'?gx(t):gx,y=typeof gy==='function'?gy(t):gy;
     fluid.step(1/rate,x*2.4*h,y*2.4*h);
     assert(Number.isFinite(fluid.energy()));
   }
 }
 function check(name,x,y,tolerance=.025){
   let X=0,Y=0;
   assert.equal(fluid.n,n);
   for(let i=0;i<n;i++){
     assert(fluid.x[i]>0 && fluid.x[i]<w && fluid.y[i]>0 && fluid.y[i]<h);
     assert(Number.isFinite(fluid.vx[i]+fluid.vy[i]));
     X+=fluid.x[i];Y+=fluid.y[i];
   }
   X/=w*n;Y/=h*n;
   console.log(w,h,rate,name,'CoM',X.toFixed(3),Y.toFixed(3),'E',fluid.energy().toFixed(3));
   assert(Math.abs(X-x)<tolerance && Math.abs(Y-y)<tolerance);
   assert(fluid.energy()<.09);
 }
 step(0,1,1);check('upright',.5,(1+top)*.5);
 assert(Math.abs(fluid.surface(w/2)-h*top)<3);
 step(0,-1,9);check('inverted',.5,(1-top)*.5);
 step(1,0,11);check('right',(1+top)*.5,.5);
 assert.equal(fluid.surface(0),h);
 step(-1,0,11);check('left',(1-top)*.5,.5);
 step(x=>5*Math.sin(52*x),x=>5*Math.cos(45*x),1.25);
 assert(fluid.energy()>.2);
 step(0,1,9);check('after shake',.5,(1+top)*.5);
 fluid.stir(w*.5,h*.7,w*1.5,-h*1.75,h*.1);step(0,1,.05);assert(fluid.energy()>.08);
 step(0,1,7);check('after stir',.5,(1+top)*.5);
}
