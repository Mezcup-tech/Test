/* Each flake has a terminal speed, drag time and drift determined by depth.
   The same particle crosses the waterline, floats on the flow, then melts. */
(() => {
  'use strict';
  const rand = Math.random, tau = Math.PI * 2;
  const {sin, cos, abs, min, max} = Math;
  const DOT = 0, PEARL = 1, SOFT = 2, CRYSTAL = 3, GLINT = 4;
  let sprites;
  function sprite(kind) {
    const canvas = document.createElement('canvas');
    const side = canvas.width = canvas.height = kind === CRYSTAL ? 112 : 48;
    const c = canvas.getContext('2d');
    c.scale(side / 64, side / 64);
    c.translate(32, 32);
    const g = c.createRadialGradient(0,0,0,0,0,32);
    const stops = kind === CRYSTAL ? [[0,'#fffffff2'],[.32,'#d1efff44'],[1,'#c7e9ff00']] :
      kind === SOFT ? [[0,'#fffcedef'],[.33,'#fffaeecf'],[.55,'#fffdf071'],[1,'#fff4d900']] :
      kind === GLINT ? [[0,'#ffffff'],[.15,'#fffad3'],[.34,'#ffe9b558'],[1,'#ffe6ac00']] :
      [[0,'#fff'],[.22,kind === DOT ? '#f5ffff' : '#fff9e5'],[.35,'#ffffffd9'],
       [.49,kind === DOT ? '#e2f5ff45' : '#ffebbe66'],[1,'#fff7dd00']];
    for (const [at,color] of stops) g.addColorStop(at,color);
    c.fillStyle = g;
    c.fillRect(-32,-32,64,64);
    if (kind === CRYSTAL) {
      c.lineCap = c.lineJoin = 'round';
      c.lineWidth = 3;
      c.strokeStyle = '#fffefa';
      for (let i=0; i<6; i++) {
        c.beginPath();
        c.moveTo(0,0); c.lineTo(0,-26);
        c.moveTo(-6,-21); c.lineTo(0,-15); c.lineTo(6,-21);
        c.moveTo(-4.4,-7.6); c.lineTo(0,-11); c.lineTo(4.4,-7.6);
        c.stroke();
        c.rotate(tau/6);
      }
    } else if (kind === GLINT) {
      c.fillStyle = '#fffef5';
      c.beginPath();
      c.moveTo(0,-26);
      c.quadraticCurveTo(1.7,-1.7,23,0);
      c.quadraticCurveTo(1.7,1.7,0,26);
      c.quadraticCurveTo(-1.7,1.7,-23,0);
      c.quadraticCurveTo(-1.7,-1.7,0,-26);
      c.fill();
    }
    return canvas;
  }

  window.Snow = class Snow {
    constructor(W,H,reduced=false) {
      this.W=W; this.H=H; this.reduced=reduced;
      this.touch = {};
      this.particles=[];
      sprites ||= [DOT,PEARL,SOFT,CRYSTAL,GLINT].map(sprite);
      const n = Math.round(max(128,min(490,205*Math.pow(W*H/330000,.71))) * (reduced ? .42 : 1));
      const scale = max(.86,min(1.42,Math.sqrt(min(W,H)/390)));
      const speed = max(.75,min(1.45,H/815)) * (reduced ? .42 : 1);
      const crystals = Math.round(n/45);
      for (let i=0; i<n; i++) {
        const d = rand(), phase = rand()*tau;
        const kind = i<crystals ? CRYSTAL : i%37===0 ? GLINT :
          d>.955 ? SOFT : rand()<.36 ? PEARL : DOT;
        const size = scale * (kind===CRYSTAL ? 13+8*rand() :
          kind===SOFT ? 12+12*rand() : kind===GLINT ? 9+8*rand() : 2.8+7.8*d*d);
        const fall = speed * (24 + 46*d*d + 12*rand());
        const a = kind===SOFT ? .31+.22*rand() : kind===CRYSTAL ? .82+.17*rand() : .61+.38*rand();
        const p = {
          x:rand()*W, y:rand()*H*.66, vx:0, vy:fall, fall,
          kind, size, phase, speed:.65+rand()*1.25, angle:phase, spin:(rand()-.5)*1.6,
          alpha:a, opacity:a, fade:1, drag:6+7*(1-d), age:-1, depth:d
        };
        // Open with a few crystals distributed across the picture.
        if (kind===CRYSTAL) {
          p.x = ((i*.618 + .15 + rand()*.12)%1)*W;
          p.y = (.06+.55*(i+rand())/crystals)*H;
        }
        this.particles.push(p);
      }
      this.roll=0;
    }

    spawn(p,gx,gy,fluid) {
      const {W,H}=this;
      if (rand()*(abs(gy)*W+abs(gx)*H) < abs(gy)*W) {
        p.x=rand()*W; p.y=gy>0 ? -3 : H+3;
      } else {
        p.x=gx>0 ? -3 : W+3; p.y=rand()*H;
      }
      // A wave can sweep nearly all the flakes away together. Let some come
      // back into focus in dry air to avoid an artificial line at the edge.
      if (fluid.energy()>.24 && rand()<.73) {
        for(let i=0; i<4; i++) {
          const x=W*rand(), y=H*rand();
          if (fluid.sample(x,y,this.touch).density<.01) {
            p.x=x; p.y=y; p.fade=0;
            break;
          }
        }
      }
      p.opacity=0;
      p.vx=gx*p.fall; p.vy=gy*p.fall;
      p.age=-1;
    }

    step(dt,t,motion,fluid,ice,sea) {
      const {W,H,touch,reduced}=this;
      const {gx,gy}=motion;
      const calm = gy>.975 && fluid.energy()<.15;
      const clock = t*(reduced ? .36 : 1);
      const wind = .19*sin(clock*.69)+.08*cos(clock*1.6);
      const impulse = min(1,(motion.shake||0)*3) * H * (reduced ? .34 : 1.75);
      const ax = ((motion.x??gx)-gx)*impulse, ay = ((motion.y??gy)-gy)*impulse;
      this.roll = Math.atan2(-gx,gy);
      if (!this.placed && fluid.level) {
        for (const p of this.particles) p.y*=max(0,fluid.level-4)/(.66*H);
        this.placed=true;
      }
      for (const p of this.particles) {
        if (p.age>=0) {
          p.age+=dt;
          fluid.sample(p.x,p.y,touch);
          if (p.age>1.22 || touch.density<.04 || touch.density>.95 ||
              p.x<0 || p.y<0 || p.x>W || p.y>H) {
            this.spawn(p,gx,gy,fluid);
            continue;
          }
          // Advect with the local flow and gently seek the half-full contour.
          const correction = min(1,dt*14) * (fluid.dx||12) * (.5-touch.density);
          p.x+=touch.vx*dt+gx*correction;
          p.y+=touch.vy*dt+gy*correction;
          if (calm) p.y+=(fluid.surface(p.x)-p.y)*min(1,dt*16);
          continue;
        }
        const u = clock*p.speed+p.phase;
        const drift = p.fall*(wind + .23*sin(u) + .09*cos(2.4*u));
        const fall = p.fall*(1+.11*cos(.83*u));
        const k = 1-Math.exp(-dt*p.drag);
        p.vx += k*(gx*fall + gy*drift + ax/p.drag - p.vx);
        p.vy += k*(gy*fall - gx*drift + ay/p.drag - p.vy);
        p.x+=p.vx*dt; p.y+=p.vy*dt;
        p.angle+=dt*p.spin*(reduced ? .3 : 1);
        p.fade=min(1,p.fade+dt*2);
        p.opacity=p.alpha*p.fade*(.86+.14*cos(u*1.8));
        if (p.kind===GLINT) p.opacity*=.45+.55*Math.pow(.5+.5*cos(u*2.15),3);
        if (p.x < -12 || p.y < -12 || p.x>W+12 || p.y>H+12) {
          this.spawn(p,gx,gy,fluid);
          continue;
        }
        if (p.x<0 || p.y<0 || p.x>W || p.y>H) continue;
        const r = min(3,p.size*.185);
        fluid.sample(p.x+gx*r,p.y+gy*r,touch);
        if (touch.density<.43) continue;
        if (calm && abs(fluid.surface(p.x)-p.y)<16) p.y=fluid.surface(p.x);
        if (ice.land(p.x,p.y,r)) {
          this.spawn(p,gx,gy,fluid);
        } else {
          p.age=0;
          if (r>.96) sea?.ripple?.(p.x,p.y,r);
        }
      }
    }

    draw(c) {
      c.save();
      c.lineWidth=.75;
      c.strokeStyle='#e3faff';
      for (const p of this.particles) {
        if (p.age>=0) {
          const fade=1-p.age/1.22;
          const radius = (6+7*p.depth)*(1-Math.exp(-p.age*4));
          c.globalAlpha=.52*fade*fade;
          c.beginPath();
          c.ellipse(p.x,p.y,radius,radius*.25,this.roll,0,tau);
          c.stroke();
          c.globalAlpha=fade*.92;
          const size=min(8,p.size)*(.45+.55*fade);
          c.drawImage(sprites[DOT],p.x-size/2,p.y-size/2,size,size);
          continue;
        }
        const size=p.size;
        c.globalAlpha=p.opacity;
        if (p.kind===CRYSTAL || p.kind===GLINT) {
          c.save();
          c.translate(p.x,p.y);
          c.rotate(p.angle);
          c.drawImage(sprites[p.kind],-size/2,-size/2,size,size);
          c.restore();
        } else {
          c.drawImage(sprites[p.kind],p.x-size/2,p.y-size/2,size,size);
        }
      }
      c.restore();
    }
  };
})();
