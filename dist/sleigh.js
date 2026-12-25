'use strict';
// The team is drawn in profile. The lacquered coach, gifts, and coats are
// painted once at high resolution. Legs, the waving arm and traces pivot
// separately, so a change in flight speed never stretches the illustration.
class Sleigh {
  constructor(W,H) {
    this.W=W; this.H=H;
    this.scale=Math.min(W*.66,H*.415,465)/538;

    this.coach=this.paint(-8,0,226,152,c=>this.coachArt(c));
    this.coat=this.paint(-64,-72,160,103,c=>this.deerArt(c));
    this.mitten=this.paint(-15,-48,32,58,c=>{
      this.shape(c,'M-9 4Q-13 -6 -6 -26L8 -26Q13 -15 10 3Z',this.color(c,-10,0,10,0,'#ff4533','#b00020','#750e24'));
      this.shape(c,'M-6 -26Q-11 -41 -4 -43C5 -47 8 -40 7 -35Q14 -38 12 -32L6 -25Z','#14493d','#263437',1.2);
      this.shape(c,'M-7 -29Q-14 -28 -10 -21Q-4 -17 9 -21Q14 -26 9 -29Z','#fff8e4');
    });
    this.limbs=[false,true].map(far=>{
      const fur=far?'#61312b':'#9e4e25',bone=far?'#46262b':'#733320';
      return [
        this.paint(-11,-9,23,42,c=>{
          this.shape(c,'M-9 -2Q-8 -10 3 -6C15 -2 5 13 3.2 23Q3 30 -3.2 27C-3 15 -11 9 -9 -2Z',fur);
          if(!far)this.shape(c,'M-6 2Q-6 12 0 17Q-4 9 -3 2Z','#db853e');
        }),
        this.paint(-6,-5,13,35,c=>{
          this.shape(c,'M-3.5 0Q0 -5 3.5 -1L1.7 16 3 21 -3 21 -2 15Z',bone);
          this.shape(c,'M-3 17L2 17 4 21 -3 22Z','#ffdfab');
          this.shape(c,'M-3 21L3 20Q7 24 5 27H-3Z','#261627');
        })
      ];
    });
    const random=randomStream(2512);
    this.dust=Array.from({length:62},(_,i)=>({phase:random(),v:(random()-.5)*53,r:1+3.1*random(),star:i%6===0}));
    this.spark=this.paint(-20,-20,40,40,c=>{
      const g=c.createRadialGradient(0,0,0,0,0,20);
      g.addColorStop(0,'#ffffe4');g.addColorStop(.21,'#ffd267b0');g.addColorStop(1,'#ffcb5400');
      c.fillStyle=g;c.fillRect(-20,-20,40,40);
      this.shape(c,'M0 -15Q1 -1 12 0Q1 1 0 15Q-1 1 -12 0Q-1 -1 0 -15','#fffde0');
    });
  }
  paint(x,y,w,h,fn) {
    const c=surface(w,h,2);
    c.translate(-x,-y);c.lineJoin=c.lineCap='round';fn(c);
    return {image:c.canvas,x,y,w,h};
  }
  put(c,{image,x,y,w,h}) {c.drawImage(image,x,y,w,h)}
  color(c,x,y,u,v,...colors) {
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g;
  }
  shape(c,d,fill,ink,w=1) {
    const path=new Path2D(d);
    if(fill){c.fillStyle=fill;c.fill(path)}
    if(ink){c.strokeStyle=ink;c.lineWidth=w;c.stroke(path)}
  }
  dot(c,x,y,r,color) {
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,6.284);c.fill();
  }
  coachArt(c) {
    const path=(...a)=>this.shape(c,...a),dot=(...a)=>this.dot(c,...a);
    const gold=this.color(c,0,80,0,138,'#ffef9f','#ed9826','#ffe18e','#ffbd4b');
    const red=this.color(c,0,74,0,123,'#ff5136','#ce1020','#8c0b22','#510e25');
    const white=this.color(c,95,41,95,88,'#fffdf3','#fff7db','#c0d7e6');
    // Far runner, supports and curled tips.
    const runners='M18 127Q11 125 9 132Q6 141 26 140H156C202 140 217 111 202 103C188 96 184 113 196 113M53 118Q50 136 35 140M141 117Q146 135 166 139M129 117Q123 135 109 139M32 130L159 130';
    path(runners,null,'#70321d',6);path(runners,null,gold,3.8);
    path('M17 139H161Q183 138 194 128',null,'#fff9c9',1.8);
    path('M18 71L170 81 162 107H34Z','#4a1623');
    // A velvet bag, three wrapped presents and gold ribbon.
    path('M14 82Q-1 53 33 46L25 31 39 34 49 26 54 46Q84 47 79 87Z',
      this.color(c,12,50,59,80,'#f5782b','#dd2423','#811529'),'#7d2c26',2);
    path('M32 45Q45 50 55 42',null,gold,4);
    const box=(x,y,w,h,a,col)=>{
      c.save();c.translate(x,y);c.rotate(a);
      c.fillStyle=col;c.fillRect(0,0,w,h);c.fillStyle='#ffcb53';c.fillRect(w*.4,0,w*.19,h);c.fillRect(-1,h*.28,w+2,3);
      c.translate(w*.5,0);
      path('M0 0C-7 -14 -15 -3 0 0C6 -13 14 -3 0 0Z',null,'#ffe479',2.4);c.restore();
    };
    box(1,53,26,29,-.28,'#147258');box(54,50,26,32,.16,'#166a65');box(34,58,25,26,-.1,'#af1c43');
    // Santa's coat, belt, face, beard and stocking cap.
    path('M65 95C58 72 69 47 92 43Q130 40 136 98Z',this.color(c,70,53,112,97,'#ff5637','#cf0018','#721431'),'#8a1226',2);
    path('M76 78Q83 87 134 82L135 96 76 89Z','#232436');
    path('M106 84H120V94H106Z',null,'#f8b32f',3);
    path('M88 51Q92 43 112 46L152 71 147 82 112 70Z','#a50c22');
    path('M140 64L150 68 146 84 134 79Z',white);
    dot(153,76,8,'#143c36');
    path('M83 41C74 36 76 56 70 60Q77 64 84 61C73 75 94 87 108 88Q107 84 108 83Q139 87 136 63Q127 66 128 47Z',white,'#c7e0f0',1.2);
    path('M86 34Q118 15 126 43Q130 61 113 68Q97 66 92 54Q78 50 86 34Z','#ffb381');
    dot(98,49,6,'#ef7260');dot(119,49,5.5,'#ee7456');
    path('M87 36Q82 51 98 57Q95 74 119 66Q127 64 129 54Q140 67 129 77Q116 85 105 78Q101 81 99 84Q85 79 86 68Q70 69 78 54Q72 44 87 36Z',white);
    path('M97 42Q101 38 107 41M116 40Q120 37 123 40',null,'#fff9e6',3);
    dot(105,46,2.1,'#422329');dot(120,45,2,'#422329');
    path('M102 57Q113 73 123 56Z','#7d1b25');
    path('M113 53Q105 47 100 54Q96 58 92 55Q94 67 113 58Q130 65 134 54Q129 57 125 52Q121 48 113 53','#fffbec');
    dot(113.5,50.7,5.2,'#ef6243');dot(112,49,1.8,'#ffbc8f');
    path('M78 36Q78 24 85 23Q69 17 54 31C74 1 110 1 122 30Z',
      this.color(c,85,6,95,36,'#ff6944','#e40c22','#8e0b24'),'#9c1420',1.5);
    path('M79 30Q100 19 123 26Q131 35 123 38Q104 33 81 43Q73 43 79 30Z','#fff8e6');
    dot(55,30,8,'#fff8df');
    // Side panel, pinstripe, gilded swirl and star on the coach.
    const panel='M5 69C27 61 38 82 82 88Q130 97 158 89Q164 87 165 80C154 81 152 67 164 65C185 60 196 95 167 115Q151 127 120 125L54 125C23 123 29 94 14 84Q5 85 5 76Z';
    path(panel,red,'#7c2418',6);path(panel,null,gold,3.2);
    path('M14 73C52 73 56 106 155 94Q178 92 170 76M40 107Q44 119 64 119H144Q163 119 176 100',null,'#fff2b0',2.3);
    path('M83 109Q56 93 53 104Q52 111 62 110M118 109Q145 103 144 110Q143 114 137 113',null,'#f49738',2);
    path('M100 96L104 104 114 106 106 111 109 119 100 114 91 119 94 110 86 105 96 104Z','#ffda67');
  }
  deerArt(c) {
    const path=(...a)=>this.shape(c,...a),dot=(...a)=>this.dot(c,...a);
    const fur=this.color(c,-12,-23,10,17,'#f4af5d','#b8612c','#7d3726');
    path('M-34 -11Q-54 -19 -62 -7Q-57 3 -33 -2Z','#fff2c4','#9d512d',3);
    // Branching antlers. The brighter edge catches light from above.
    const rack='M51 -32Q32 -42 29 -65M37 -48Q22 -45 15 -58M30 -49L23 -63M35 -52L41 -63M56 -34Q52 -48 60 -61M55 -48Q68 -51 69 -60M54 -49L50 -65';
    path(rack,null,'#60321f',4.6);path(rack,null,'#f1b668',1.7);
    path('M-44 4C-44 -9 -35 -14 -20 -12Q-3 -10 12 -11Q26 -12 36 -30Q39 -43 53 -37C66 -37 63 -29 74 -26Q86 -24 81 -15Q78 -10 64 -12L55 -13Q49 26 13 16Q-2 14 -17 10Q-42 19 -44 4Z',fur,'#6d3522',1.6);
    path('M-39 6Q-27 -9 -19 -4Q-9 -7 10 -6L24 -5Q15 -11 -3 -9L-28 -11Q-40 -9 -39 6Z','#e7a65c');
    path('M34 -22Q18 -8 19 -3Q30 11 22 17Q32 17 40 11L38 15Q51 11 54 -13Q50 -17 46 -20Z','#fff0c8');
    path('M62 -22Q68 -19 78 -22Q85 -12 71 -12Q58 -13 57 -19Z','#ffe3b4');
    path('M42 -31Q23 -41 23 -31Q25 -22 41 -25Z','#8a4527','#633223',1.3);
    path('M38 -29Q29 -35 27 -30Q29 -27 38 -29','#f7be84');
    dot(56,-27,3.3,'#211624');dot(57,-28,1.2,'#fff5cd');
    path('M66 -17Q70 -14 76 -17',null,'#6e2921',1.4);
    dot(81,-22,4.6,'#351824');
    path('M28 -19Q39 -5 53 -6',null,'#7c1720',8);
    path('M28 -20Q39 -6 53 -7',null,'#ee1c24',4.7);
    for(const [x,y] of [[31,-16],[39,-10],[51,-4]]){
      dot(x,y,x===51?5.3:2.4,'#e6961e');dot(x-1,y-1,x===51?3.5:1.9,'#ffdf67');dot(x-1.6,y-2,1.2,'white');
    }
    path('M3 -12Q6 4 -2 13',null,'#712021',5);
    path('M3 -12Q6 4 -2 13',null,'#f4bf49',1.6);
  }
  deer(c,phase,lead) {
    const leg=(front,far)=>{
      const stride=phase+(far?1.39:0)+(front?0:.84);
      const sign=front?-1:1, reach=Math.sin(stride);
      const upper=sign*(.39+reach*.86);
      const ankle=sign*(.39+.56*Math.cos(stride)-.39*reach);
      const [u,v]=this.limbs[+far];
      c.save();c.translate((front?22:-29)+(far?5:-3),front?9:4);c.rotate(upper);this.put(c,u);
      c.translate(0,24);c.rotate(ankle);this.put(c,v);c.restore();
    };
    for(const front of [false,true])leg(front,true);
    this.put(c,this.coat);
    for(const front of [false,true])leg(front,false);
    if(lead) {
      c.save();c.translate(81,-22);
      c.shadowColor='#ff5931';c.shadowBlur=6;
      this.dot(c,0,0,6.5,'#ef1723');c.shadowBlur=0;this.dot(c,-1,-2,2.2,'#fff5ba');c.restore();
    }
  }
  draw(c,time,reduced) {
    const {W,H,scale:s}=this, t=reduced?0:time;
    const span=W+s*598;
    const x=(W*.395+s*280+t*span/13.8)%(span*1.085)-s*280;
    if(x<-s*278||x>W+s*505)return;
    const p=x/W, wave=Math.sin(p*5.7-.64);
    const y=H*(.092+.015*wave)+s*3*Math.sin(t*2.7);
    const phase=t*5.4;
    c.save();c.translate(x,y);c.rotate(.049*Math.cos(p*5.7-.64)-.025);
    c.scale(s,s);c.translate(-269,-76);
    c.lineJoin=c.lineCap='round';
    // Glowing sparks disperse and extinguish behind the runners.
    for(const q of this.dust) {
      const age=(q.phase+t*.58)%1;
      const dx=62-age*276,dy=136+age*(q.v-31)+6*Math.sin(age*8-t*2);
      const pulse=.68+.32*Math.sin(age*21+q.phase*132);
      c.globalAlpha=(1-age*age)*pulse;
      if(q.star){
        const r=(10+q.r*2.4)*pulse;c.drawImage(this.spark.image,dx-r,dy-r,r*2,r*2);
      }else this.dot(c,dx,dy,q.r*(1-.6*age),'#ffedaa');
    }
    c.globalAlpha=1;
    const a=phase-1.45,b=phase;
    const first=81+5*Math.sin(a),lead=67+5*Math.sin(b);
    const sway=2.3*Math.sin(phase*.5);
    // Traces attach to the same animated shoulders throughout the gallop.
    for(const [color,width] of [['#703624',4],['#ffda78',1.9]]){
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();
      c.moveTo(151,76+sway);c.quadraticCurveTo(243,119+sway,319,first-15);
      c.moveTo(173,96+sway);c.quadraticCurveTo(240,136,283,first);
      c.moveTo(321,first-10);c.quadraticCurveTo(387,106,481,lead-12);
      c.stroke();
    }
    c.save();c.translate(100,75+sway);c.rotate(.027*Math.sin(t*2.4));c.translate(-100,-75);
    c.save();c.translate(127,63);c.rotate(.67+Math.sin(phase)*.31);this.put(c,this.mitten);c.restore();
    this.put(c,this.coach);
    c.restore();
    for(const [xx,yy,u,isLead] of [[285,first,a,false],[449,lead,b,true]]){
      c.save();c.translate(xx,yy);c.rotate(-.07+.088*Math.cos(u));this.deer(c,u,isLead);c.restore();
    }
    c.restore();
  }
}
