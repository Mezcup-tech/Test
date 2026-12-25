// Integration check. The same 2D canvas primitives used by the page run
// offscreen here. Only this test needs @napi-rs/canvas.
const { readFileSync }=require('node:fs');
const { join }=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {createCanvas}=require('@napi-rs/canvas');
global.window=global;
global.document={createElement:()=>createCanvas(1,1)};
for(const name of ['fluid','landscape','sea','ice','snow']){
  vm.runInThisContext(readFileSync(join(__dirname,'../dist/',name+'.js'),'utf8'),{filename:name+'.js'});
}
Math.random=randomStream(8276345);
for(const [W,H,reduced] of [[390,844,false],[375,780,true],[1280,720,false]]){
  const level=H*(W<H ? .477 : .505),dt=1/30;
  const land={level,name:'Noémie',frozen:createCanvas(W,Math.round(H-level))};
  const fluid=new Fluid(W,H,level),sea=new Sea(W,H,1,fluid,land);
  const ice=new Ice(W,H,1,fluid,land),snow=new Snow(W,H,reduced);
  const ink=land.frozen.getContext('2d');
  ink.font='44px serif';ink.textAlign='center';ink.fillStyle='red';
  ink.fillText('Joyeux Noël',W*.5,55);ink.fillText(land.name,W*.5,107);
  const c=createCanvas(W,H).getContext('2d');
  function letters(){
    c.clearRect(0,0,W,H);ice.draw(c);
    const pix=c.getImageData(0,0,W,H).data;
    let count=0;
    for(let i=0;i<pix.length;i+=4) if(pix[i]>175&&pix[i+1]<105&&pix[i+2]<135)count++;
    return count;
  }
  let t=0;
  function tick(angle,shock=0){
    const gx=Math.sin(angle),gy=Math.cos(angle);
    const m={gx,gy,x:gx+shock*Math.sin(t*35),y:gy+shock*Math.cos(t*38),shake:shock};
    fluid.step(dt,m.x*2.4*H,m.y*2.4*H);
    sea.update(dt,m);ice.update(dt,t,m);snow.step(dt,t,m,fluid,ice,sea);
    t+=dt;
    assert.ok(Number.isFinite(fluid.energy()+ice.thickness));
    for(const p of ice.pieces)assert.ok(Number.isFinite(p.x+p.y+p.angle+p.vx+p.vy));
  }
  function hold(angle,duration,shock=0){for(let i=0;i<duration*30;i++)tick(angle,shock)}
  function verify(label,depth){
    const fraction=ice.ice.reduce((a,b)=>a+b,0)/ice.n*ice.frame.limit/depth;
    console.log(W,H,label,Math.round(fraction*100)+'%',ice.pieces.length+' loose pieces');
    assert.ok(fraction>.43&&fraction<.56);
    assert.ok(ice.snow.some(v=>v>0));assert.equal(ice.pieces.length,0);
  }
  hold(0,20);verify('upright after 20 seconds',H-level);
  const before=letters();
  ice.breakAt(W/2,H*.60,1);
  assert.ok(ice.pieces.length>=4&&before>0);
  assert.ok(letters()>.88*before);
  hold(0,22);verify('refrozen',H-level);
  hold(Math.PI/2,.3);assert.ok(ice.pieces.length>0);
  hold(Math.PI/2,30);verify('sideways',W*(1-level/H));
  hold(Math.PI,30);verify('inverted',H-level);
  hold(0,1.1,4);assert.ok(ice.pieces.length>0);
  hold(0,30);verify('after shake',H-level);
}
