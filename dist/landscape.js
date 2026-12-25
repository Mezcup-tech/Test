'use strict';
// All drawings use the same coordinates on the glass. The sand, water and
// fractured ice each sample the same handwriting in their own material.
const clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v));
function randomStream(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function surface(w,h,d=1){
  const c=document.createElement('canvas');
  c.width=Math.ceil(w*d);c.height=Math.ceil(h*d);
  const a=c.getContext('2d');a.scale(d,d);return a;
}
function layer(ctx,canvas,w,h){ctx.drawImage(canvas,0,0,w,h)}
// Horizontal ledges are in image space, so deposits stay on the architecture
// while the browser changes the size and aspect ratio of the postcard.
const contours={
  // Coordinates on the uncropped Riviera photograph at 1600 px wide.
  hill:[0,253,16,243,52,244,96,260,175,261,218,285,256,277,309,246,369,247,429,228,459,229,478,222,538,216,563,213,590,216,637,204,700,199,748,193,810,190,828,186,834,161,843,180,867,178,897,177,916,161,954,169,976,182,1017,194,1034,191,1053,196,1072,185,1112,195,1141,173,1163,151,1175,182,1206,174,1249,203,1320,174,1361,142,1372,153,1406,136,1440,112,1484,96,1527,77,1543,88,1571,69,1599,67],
  roofs:[[0,255,37,254],[36,256,147,264],[102,269,180,275],[144,256,206,270],[0,318,252,319],[279,265,305,262],[304,254,338,254],[328,245,368,243],[326,258,370,260],[370,238,415,242],[413,226,474,229],[457,204,548,198],[457,229,497,229],[490,244,551,246],[511,233,557,235],[544,195,580,195],[554,218,583,220],[583,174,601,174],[584,157,600,157],[605,245,616,245],[618,238,683,238],[630,209,683,216],[658,192,708,197],[680,222,718,224],[685,233,711,233],[697,203,745,203],[721,185,756,185],[720,228,750,229],[743,192,817,197],[747,183,799,186],[754,217,801,217],[755,239,801,239],[770,208,823,210],[785,233,825,236],[799,200,837,206],[804,225,845,231],[838,192,873,196],[848,206,888,213],[854,233,879,233],[858,242,873,243],[875,188,918,194],[880,216,923,221],[875,232,919,231],[870,247,924,250],[878,271,921,272],[903,225,954,236],[930,215,956,218],[918,177,986,189],[921,198,978,205],[944,242,989,241],[927,252,956,251],[962,223,993,226],[989,243,1023,231,1054,235],[1040,244,1097,253],[1060,222,1109,225],[1086,235,1140,246],[1137,245,1220,244],[1151,254,1224,254],[1184,213,1213,206,1251,213],[1181,177,1211,176],[1200,164,1244,163],[1245,178,1317,169],[1232,258,1300,249],[1255,276,1300,268],[1298,250,1380,245],[1337,214,1458,198,1600,184],[1348,264,1519,253],[1364,157,1427,140],[1383,177,1473,162],[1471,125,1546,111],[1513,152,1596,138],[1532,246,1600,239],[274,313,554,316,800,319,1056,320],[1080,316,1599,316]]
};
class Landscape {
  constructor(W,H,d,img,wide,level,name){
    Object.assign(this,{W,H,d,img,level,wide});
    const L=this.map=contours;
    const iw=img.naturalWidth,ih=img.naturalHeight,water=wide?522:788,sy=level/water;
    this.sx=Math.max(W/iw,Math.min(W/iw*(wide?2.12:1.28),sy));
    this.ox=(W-this.sx*iw)*(wide?.5:.105);this.sy=sy;
    const a=surface(W,H,d);this.land=a.canvas;
    a.drawImage(img,0,0,iw,water,this.ox,0,this.sx*iw,level+.5);
    const sky=a.createLinearGradient(0,0,0,level);
    sky.addColorStop(0,'#072e7175');sky.addColorStop(.52,'#13397013');sky.addColorStop(1,'#1225530a');
    a.fillStyle=sky;a.fillRect(0,0,W,level);
    // Fine-grained wet sand, darkening as it slopes away from the lamps.
    const rng=randomStream(778), row=Math.floor(d*(level-4));
    let px=a.getImageData(0,row,a.canvas.width,a.canvas.height-row),v=px.data,i=0;
    for(let y=0;y<px.height;y++){
      const depth=y/px.height, light=Math.sin(y/d*.23)*2.1;
      for(let x=0;x<px.width;x++,i+=4){
        const g=(rng()+rng()+rng()-1.5)*31+light+Math.sin(x/d*.042+Math.sin(.053*y/d))*3+
          3*Math.sin(y/d*.42+x/d*.013)+4*Math.cos(x/d*.022);
        const hue=rng()*7, m=clamp(y/(11*d));
        v[i]=v[i]*(1-m)+(195-48*depth+g+hue)*m;
        v[i+1]=v[i+1]*(1-m)+(155-32*depth+g)*m;
        v[i+2]=v[i+2]*(1-m)+(125-12*depth+g-hue)*m;
        v[i+3]=255;
      }
    }
    a.save();a.setTransform(1,0,0,1,0,0);a.putImageData(px,0,row);a.restore();
    const grad=a.createLinearGradient(0,level-36,0,H);
    grad.addColorStop(0,'#805d4900');grad.addColorStop(.4,'#efaa5e25');grad.addColorStop(1,'#19325556');
    a.fillStyle=grad;a.fillRect(0,level-36,W,H-level+36);
    const sea=surface(W,H-level,d);
    sea.drawImage(img,0,water,iw,ih-water,this.ox,0,this.sx*iw,H-level);
    const night=sea.createLinearGradient(0,0,0,H-level);
    night.addColorStop(0,'#022c500b');night.addColorStop(.35,'#00477822');night.addColorStop(1,'#011e485c');
    sea.fillStyle=night;sea.fillRect(0,0,W,H-level);
    this.reflection=sea.canvas;
    this.snowMap(rng);
    this.setName(name);
  }
  snowMap(rng){
    const {W,H,d,sx,sy,ox,map}=this;
    const roof=surface(W,H,d),hill=surface(W,H,d);
    this.roof=roof.canvas;this.hill=hill.canvas;
    for(const a of [hill,roof]){
      const scale=this.wide?1.5:1920/848;
      a.translate(ox,0);a.scale(sx*scale,sy*scale);
      if(!this.wide)a.translate(-534,0);
    }
    function line(arr,fn) {
      for(let i=2;i<arr.length;i+=2){
        for(let x=arr[i-2];x<arr[i];x+=.65){
          fn(x,arr[i-1]+(arr[i+1]-arr[i-1])*(x-arr[i-2])/(arr[i]-arr[i-2]));
        }
      }
    }
    const {wide}=this;
    line(map.hill,(x,y)=>{
      if(x>540&&x<627)return;
      const bottom=y+(x>1200?61:31);
      for(let j=0;j<68;j++){
        const s=rng()**1.5,wy=y+s*(bottom-y);
        hill.fillStyle='rgba(225,240,255,'+(.34*(1-s)*(.55+.35*Math.sin(x*.087+wy*.09)+.1*rng()))+')';
        hill.fillRect(x+Math.sin(wy*.06)*s*8,wy,1+rng()*3,1+rng()*3);
      }
    });
    for(const row of map.roofs){
      const size=(wide?3.9:4.7)*(.65+.65*rng());
      line(row,(x,y)=>{
        const h=size*(.72+.24*Math.cos(x*.17)+rng()*.4);
        roof.fillStyle='#a5c3de';roof.fillRect(x,y-1,2,h*.65);
        roof.fillStyle='#f6fbff';roof.fillRect(x,y-h,2,h);
        roof.fillStyle='#fff9'; roof.fillRect(x,y-h-1,1.3,1);
        if(rng()<.04)roof.fillRect(x,y,1.2,h*rng()*2);
      });
    }
  }
  setName(name){
    const {W,H,d,level}=this;
    const depth=H-level,bh=depth*.51,sz=Math.min(W*.176,bh*(name ? .55 : .64));
    const a=surface(W,depth,d);this.sand=a.canvas;
    const b=surface(W,depth,d);this.frozen=b.canvas;
    const c=surface(W/2,depth/2);
    c.scale(.5,.5);
    const paint=(x,word,y,size)=>{
      x.textAlign='center'; x.textBaseline='middle';
      x.font='700 '+size+'px Caveat,cursive';
      const factor=Math.min(1,W*.86/Math.max(1,x.measureText(word).width));
      const u=size*factor*.021;
      x.font='700 '+size*factor+'px Caveat,cursive';
      x.lineJoin='round';
      const write=(color,dx,dy)=>{x.fillStyle=color;x.fillText(word,W*.5+dx*u,y+dy*u)};
      if(x===a){
        write('#ffeed1bd',.72,1.25);write('#744c3988',-1,-1.15);
        write('#553423',-.3,-.56);write('#966142',.48,.67);
      }else if(x===b){
        write('#f6ffff',.65,1.4);write('#234e75',-.5,-.75);write('#44799b',.15,.42);
      }else{
        write('#032241',-1,-1);write('#b4e4f8',.52,.62);
      }
    };
    for(const ctx of [a,b,c]){
      paint(ctx,'Joyeux Noël',bh*(name ? .37 : .54),sz);
      if(name)paint(ctx,name,bh*.76,sz*.79);
    }
    const haze=surface(W/2,depth/2);
    haze.filter='blur('+Math.max(1.05,sz*.013)+'px)';
    haze.drawImage(c.canvas,0,0);
    this.submerged=haze.canvas;
    // Leave the grain of the sand visible through the walls of each groove.
    const relief=a.getImageData(0,0,a.canvas.width,a.canvas.height),v=relief.data;
    const random=randomStream(377);
    for(let i=0;i<v.length;i+=4){
      if(!v[i+3])continue;
      const grain=(random()+random()-1)*36;
      v[i]+=grain;v[i+1]+=grain;v[i+2]+=grain;
    }
    a.save();a.setTransform(1,0,0,1,0,0);a.putImageData(relief,0,0);a.restore();
    this.name=name;
  }
  draw(a,age){
    const {W,H,level}=this;
    layer(a,this.land,W,H);
    a.globalAlpha=.95*clamp(age/36);layer(a,this.hill,W,H);
    a.globalAlpha=.94*clamp(age/27);layer(a,this.roof,W,H);
    a.globalAlpha=.74;a.drawImage(this.sand,0,level,W,H-level);a.globalAlpha=1;
  }
}
