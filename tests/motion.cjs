global.window=new EventTarget();
global.screen=window.screen={orientation:{angle:0}};
require('../dist/motion.js');
global.CardMotion=window.CardMotion;
(async()=>{
      let now=0;
      performance.now=()=>now;
      const outputs=[];
      const expect=(value,expected,msg,err=.02)=>{
        if(typeof expected==='number' ? !(Math.abs(value-expected)<err) : value!==expected){
          throw new Error(msg + ' expected ' + expected + ', got ' + value);
        }
      };
      const fire=(type,props)=>window.dispatchEvent(Object.assign(new Event(type),props));
      const pose=(beta,gamma)=>fire('deviceorientation',{beta,gamma});
      const acc=(x,y,z,linear)=>fire('devicemotion',{accelerationIncludingGravity:{x,y,z},acceleration:linear,interval:16});
      const dt=1/60,G=9.80665;
      let m=new CardMotion();
      const tick=(repeat=1)=>{
        let sample;
        for(let i=0;i<repeat;++i) {
          now+=1000*dt;
          sample=m.sample(dt);
        }
        return sample;
      };
      let s=tick();
      expect(s.active,false,'fallback');
      pose(null,null);
      acc(null,null,null);
      expect(tick().active,false,'invalid');
      for(const [b,g,x,y] of [[90,0,0,1],[0,90,1,0],[0,-90,-1,0],[-90,0,0,-1],[0,0,0,0],[45,90,.707,.707]]) {
        pose(b,g); s=tick(18);
        expect(s.x,x,'gravity x'); expect(s.y,y,'gravity y');
        outputs.push([b,g,s.x.toFixed(2),s.y.toFixed(2)]);
      }
      Object.defineProperty(screen.orientation,'angle',{configurable:true,value:90});
      pose(0,-90); s=tick(18);
      expect(s.x,0,'landscape x');expect(s.y,1,'landscape y');
      m.portraitLocked=true;
      s=tick();
      expect(s.x,-1,'locked landscape x');expect(s.y,0,'locked landscape y');
      m.portraitLocked=false; m.sceneAngle=-90;
      s=tick();
      expect(s.x,-1,'css landscape x');expect(s.y,0,'css landscape y');
      Object.defineProperty(screen.orientation,'angle',{configurable:true,value:0});
      m.sceneAngle=0;
      pose(90,0); s=tick(18);
      acc(3*G,G,0,{x:3*G,y:0,z:0});
      now+=6;
      acc(-3*G,G,0,{x:-3*G,y:0,z:0});
      s=tick();
      expect(s.shake,3,'pulse'); if(Math.abs(s.x)<.1)throw Error('pulse lost');
      outputs.push(['fast shake',s.shake,s.x]);
      s=tick(40);
      expect(s.shake,0,'settling'); expect(s.y,1,'settled y');expect(s.x,0,'settled x');
      pose(90,0);acc(0,G,8*G,{x:0,y:0,z:8*G});s=tick();
      if(Math.abs(s.x)<1)throw Error('z ignored');
      outputs.push(['z shake',s.shake,s.x,s.y]);
      m.destroy();m=new CardMotion();
      acc(0,G,0);s=tick();expect(s.y,1,'raw android');
      for(let i=0;i<60;++i){acc(0,-G,0);s=tick()}
      expect(s.y,-1,'raw inverted');expect(s.shake,0,'raw settled');
      outputs.push(['accelerometer only',s.y]);
      m.destroy(); Object.defineProperty(navigator,'userAgent',{value:'iPhone Safari',configurable:true});
      m=new CardMotion();acc(0,-G,0);s=tick();expect(s.y,1,'raw ios');
      outputs.push(['iOS polarity',s.y]);
      pose(90,0);acc(0,G,0);s=tick();expect(s.y,1,'correct polarities');expect(s.shake,0,'correction');
      m.destroy();
      let count=0;
      window.DeviceMotionEvent={requestPermission:async()=>{++count;return 'granted'}};
      m=new CardMotion();
      expect(m.permission,'prompt','waiting');
      fire('pointerup',{});fire('touchend',{}); fire('click',{});
      await Promise.resolve();
      expect(count,1,'permission count');
      expect(m.permission,'granted','accept');
      pose(-90,0);s=tick();
      expect(s.active,true,'grant');expect(s.y,-1,'orientation granted');
      outputs.push(['granted',count]);
      m.destroy();
      window.DeviceMotionEvent={requestPermission:async()=>{++count;return 'denied'}};
      m=new CardMotion();
      fire('touchend',{});await Promise.resolve();fire('click',{});
      expect(count,2,'deny once');
      pose(90,0);
      expect(tick().active,false,'fallback after denied');
      outputs.push(['denied',m.permission]);

console.table(outputs);
})().catch(err=>{console.error(err);process.exit(1)});
