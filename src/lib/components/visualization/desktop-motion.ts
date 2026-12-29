import { availableMonitors, getCurrentWindow, type Monitor } from '@tauri-apps/api/window';
import { invoke } from '@tauri-apps/api/core';
import { life,hobbies } from './desktop-life';
import { avatar } from './desktop-avatar';

export const modeKey = 'companion.desktop.mode';
export const pinKey = 'companion.desktop.pin';
type Edge = [left:number,right:number,top:number,id:number,frameLeft:number,frameRight:number,bottom:number,state:number,depth:number];
const smooth=(t:number)=>{const u=clamp(t,0,1);return u*u*(3-2*u)};
const front=(edge:Edge)=>!!(edge[7]&1);
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
function area(m: Monitor) {
  const { position: p, size: s } = m.workArea || m;
  return { x: p.x, y: p.y, right: p.x + s.width, bottom: p.y + s.height };
}

export function desktopMotion(move: (x: number, y: number) => void, save: (x: number, y: number) => void, paused: () => boolean) {
  let mode = localStorage.getItem(modeKey) || 'casual', pinned = localStorage.getItem(pinKey) === '1';
  let x = 0, y = 0, w = 0, h = 0, scale = 1, vx = 0, vy = 0, dest = 0;
  let destinationY = 0, peek = false, startX = 0, startY = 0, takeoff = 0;
  let previous = 0, next = performance.now() + 5500, until = 0, refreshAt = 0, frame = 0;
  let monitors: Monitor[] = [], edges: Edge[] = [], support: Edge | undefined;
  let waitForEdges=0;
  let speed = 0, pace = .23, lastChoice = '', detachedUntil = 0;
  let firstWalk = true, manualSeat = false, seekSeat = false;
  let stopped = false, busy = false, suspended = false, menu = false, generation = 0, perched = false;
  const win = getCurrentWindow();
  let lastScan=0,lookUntil=0,lookSide=0,holdX=0,seatRatio=.5;
  let lastAvoid=0, retreatUntil=0;
  let stepFrom=0,stepTo=0,stepAt=-Infinity;
  let nextTrick=Infinity, lastLeap=-Infinity;
  function clearContact(){
    avatar.sill=null;
    avatar.climb=0;
    avatar.cover=null;
    avatar.balance=0;
    avatar.shuffle=0;
    avatar.squeeze=0;
    avatar.lean=0;
    nextTrick=Infinity;
  }
  function rest() {
    clearContact();
    if(avatar.action==='peek'){
      x=dest-w*avatar.center;
      avatar.lean=0;
      place();
    }
    waitForEdges=0;manualSeat = seekSeat = false;
    avatar.action = 'idle'; support = undefined; perched = false;
    next = performance.now() + (mode === 'free' ? 5500 : 12500) * (1 + Math.random()) / avatar.tempo;
  }
  let restore:{x:number;y:number}|undefined;
  function perform(name:string,seconds:number,px:number,py:number,automatic=false){
    if(name!=='stop'&&(['cling','jump','fall','land','hide'].includes(avatar.action)||avatar.sleeping||suspended||avatar.action==='grab'||(automatic&&(avatar.activity||life.busy))))return 'VRM_BUSY';
    if(name==='point'){
      if(!w||!monitors.length)return 'VRM_LOADING';
      if(!monitors.some(m=>px>=m.position.x&&px<m.position.x+m.size.width&&py>=m.position.y&&py<m.position.y+m.size.height))return 'SCREEN_OUT_OF_BOUNDS';
      if(pinned||mode==='fixed'){
        if(px<x||px>x+w||py<y||py>y+h)return 'VRM_PINNED';
      }else{
        rest();
        restore??={x,y};
        const screen=monitors.find(m=>px>=m.position.x&&px<m.position.x+m.size.width&&py>=m.position.y&&py<m.position.y+m.size.height)!;
        x=px-w*(px<screen.position.x+screen.size.width*.5?.16:.84);
        y=py-h*clamp((py-screen.position.y)/screen.size.height,.12,.87);
        place();
      }
    }else if(['walk','peek','jump'].includes(avatar.action))rest();
    if(name==='stop')life.stop();
    else if(hobbies.includes(name))life.start(name,seconds);
    avatar.perform(hobbies.includes(name)?'stop':name,seconds);
    if(name==='point')avatar.target={x:(px-x)/scale,y:(py-y)/scale};
    next=avatar.until+3500;
    return '';
  }
  function stop() {
    restore=undefined;
    avatar.perform('stop');
    avatar.lead=avatar.lowering=avatar.dragVertical=avatar.dragSpeed=0;
    generation++; rest(); suspended = true;
  }
  function place() {
    move(Math.round(x), Math.round(y));
  }
  function persist() {
    save(Math.round(x / scale), Math.round(y / scale));
  }
  function drop() {
    clearContact();
    manualSeat = false; avatar.action = 'fall'; support = undefined; perched = false;
  }
  async function refresh() {
    if (busy) return;
    const token = generation;
    busy = true;
    try {
      const [screens, pos, size, dpi, ledges, opened] = await Promise.all([
        availableMonitors(), win.outerPosition(), win.innerSize(), win.scaleFactor(),
        (mode === 'fixed' || pinned) && !seekSeat && !manualSeat ? [] : invoke<Edge[]>('companion_ledges').catch(() => []),
        invoke<boolean>('companion_menu_visible').catch(() => false)
      ]);
      if (token !== generation || stopped) {refreshAt=0;return;}
      waitForEdges=0;
      const now=performance.now();
      const elapsed=Math.max(32,now-lastScan);
      if(lastScan && !suspended && !opened && !paused()){
        const fresh=ledges.find(e=>front(e)&&!edges.some(old=>old[3]===e[3]));
        if(fresh){
          lookSide=Math.sign((fresh[4]+fresh[5])/2-x-w*.5);
          lookUntil=now+1750;
        }
      }
      lastScan=now;
      if(support && !suspended && !opened && !paused()){
        const old=support;
        const margin=Math.max(28*dpi,w*.105);
        const same=ledges.filter(e=>e[3]===old[3]);
        const target=same[0];
        const desired=target?target[4]+seatRatio*(target[5]-target[4]):0;
        const safe=same.map(edge=>{
          const monitor=screens.find(m=>edge[2]>=area(m).y+h*(avatar.hip-avatar.crown+.012)&&edge[2]<area(m).bottom&&edge[1]>area(m).x&&edge[0]<area(m).right);
          if(!monitor)return null;
          const lo=Math.max(edge[0],area(monitor).x)+margin,hi=Math.min(edge[1],area(monitor).right)-margin;
          return hi>=lo?{edge,center:clamp(desired,lo,hi)}:null;
        }).filter(v=>v!==null).sort((a,b)=>Math.abs(a.center-desired)-Math.abs(b.center-desired))[0];
        const dx=target?target[4]-old[4]:0,dy=target?target[2]-old[2]:0;
        const swift=Math.hypot(dx,dy)>Math.max(w*.31,elapsed*1.65*dpi);
        if(!safe||swift||Math.abs(safe.center-desired)>w*.55){
          const pushed=target && (target[7]&2);
          avatar.startle=now;
          detachedUntil=now+650;
          vx=swift?clamp(dx*320/elapsed,-450*dpi,450*dpi):pushed?(x+w/2>desired?1:-1)*260*dpi:0;
          vy=pushed?-290*dpi:0;
          drop();
        }else{
          support=safe.edge;
          if(avatar.action==='jump')dest=safe.center;
          else{
            const resize=target[5]-target[4]!==old[5]-old[4]||Math.abs(safe.center-desired)>1;
            if(resize&&Math.abs(safe.center-holdX)>2){
              stepFrom=x+w*.5; stepTo=safe.center;stepAt=now;
            }else if(dx){stepFrom+=dx;stepTo+=dx}
            holdX=safe.center;
            if(dx||dy||resize){
              avatar.balance=clamp(-dx/(elapsed*dpi),-1,1);
              avatar.bump=now;
            }
          }
        }
      }
      monitors = screens; menu = opened; edges = ledges;
      if (avatar.action === 'idle' && !suspended) { x = pos.x; y = pos.y; }
      w = size.width; h = size.height; scale = dpi;
      if (avatar.action === 'walk' && !monitors.some(m => {
        const bounds = area(m);
        return dest >= bounds.x && dest <= bounds.right && destinationY === bounds.bottom;
      })) rest();
    } finally { busy = false; }
  }
  function seat(edge: Edge | undefined, bottom: number, now: number, manual: boolean, climbing=false) {
    clearContact();
    support = edge;
    if(edge)refreshAt=0;
    holdX=x+w*.5;
    stepAt=-Infinity;
    if(edge)seatRatio=clamp((holdX-edge[4])/(edge[5]-edge[4]),0,1);
    nextTrick=edge&&!manual&&mode!=='fixed'&&!pinned?now+4100:Infinity;
    perched = !edge;
    manualSeat = manual;
    avatar.action = 'sit';
    until = now + (manual ? 45000 : 11500);
    if(climbing)return;
    y = (edge?.[2] ?? bottom) - h * avatar.hip;
    place();
  }
  function leap(e:Edge,center:number,now:number){
    clearContact();
    avatar.perform('stop');
    support=e;dest=center;
    seatRatio=clamp((center-e[4])/(e[5]-e[4]),0,1);
    avatar.action='jump';startX=x;startY=y;takeoff=now;manualSeat=false;
    refreshAt=0;
  }
  function catchEdge(edge:Edge,now:number){
    seat(edge,edge[2],now,false,true);
    avatar.action='cling';
    takeoff=now;
    nextTrick=Infinity;
    refreshAt=0;
  }
  function tick(now: number) {
    if (stopped) return;
    frame = requestAnimationFrame(tick);
    const dt = Math.min(.05, (now - previous) / 1000);
    previous = now;
    if (suspended || document.hidden) return;
    if(restore&&(!avatar.target||now>=avatar.until)){
      x=restore.x;y=restore.y;restore=undefined;avatar.target=null;generation++;place();return;
    }
    if(avatar.target&&now<avatar.until)return;
    if(now>=avatar.until)avatar.target=null;
    if (now >= refreshAt) {
      refreshAt = now + (support ? 55 : avatar.action==='fall'?90:750);
      void refresh().catch(() => { });
    }
    if (!w || !monitors.length || now<waitForEdges) return;
    if ((avatar.listening||avatar.sleeping||life.busy) && (avatar.action==='walk'||avatar.action==='peek')) {rest();persist()}
    if (avatar.sleeping && !seekSeat && avatar.action==='idle' && !pinned && mode!=='fixed' && !menu){
      avatar.action='sit';perched=true;until=now+8000;
    }
    if (paused() || menu) {
      if (avatar.action === 'walk' || avatar.action === 'peek') rest();
      return;
    }
    const cx = x + w * avatar.center;
    if(avatar.action==='fall' && (pinned||mode==='fixed')){rest();persist();return}
    const areas = monitors.map(area);
    const distance = (a: ReturnType<typeof area>) => Math.hypot(cx - clamp(cx, a.x, a.right), y + h / 2 - clamp(y + h / 2, a.y, a.bottom));
    const a = areas.sort((a, b) => distance(a) - distance(b))[0];
    const pad = w * .22;
    const floor = a.bottom - h * avatar.foot;
    if(avatar.action==='idle' && avatar.frame>0 && !pinned && mode!=='fixed' && !restore && y>floor+10*scale){
      y=Math.max(floor,y-h*dt);
      place();
      if(y<=floor+10*scale)persist();
      return;
    }
    if (avatar.action === 'idle' && distance(a) > Math.min(w, h) * .2) {
      x = clamp(x, a.x, a.right - w); y = clamp(y, a.y, a.bottom - h); place(); persist(); return;
    }
    const full=edges.find(e=>front(e)&&!(e[7]&2)&&monitors.some(m=>e[4]<=m.position.x&&e[5]>=m.position.x+m.size.width&&e[2]<=m.position.y&&e[6]>=m.position.y+m.size.height));
    if(!pinned&&mode!=='fixed'&&full&&!seekSeat&&!manualSeat){
      if(mode==='free'&&cx>=full[4]&&cx<full[5]&&now>retreatUntil){
        const other=areas.find(b=>b.right<=full[4]||b.x>=full[5]);
        if(other){
          rest();x=(other.x+other.right-w)/2;y=other.bottom-h*avatar.foot;place();persist();retreatUntil=now+5000;
        }
      }
      if(avatar.action==='idle'){next=now+4000;return}
    }
    const interesting=edges.find(([l,r,t])=>t>a.y+h*.15 && t<a.bottom-25 && Math.abs((l+r)/2-cx)<w*1.6);
    avatar.interest=interesting && !avatar.listening && !avatar.sleeping && (avatar.action==='sit'||now>next-2400) ? Math.sign((interesting[0]+interesting[1])/2-cx):0;
    if(now<lookUntil&&!avatar.sleeping)avatar.interest=lookSide;
    const hipLine = y + h * avatar.hip;
    const headRoom = h * Math.max(.22, avatar.hip - avatar.crown);
    const valid = ([l,r,t]: Edge) => t >= a.y + headRoom && t < a.bottom - 20 && cx >= l + pad*.45 && cx <= r - pad*.45;
    if (seekSeat) {
      seekSeat = false;
      const nearest = edges.filter(valid).sort((a,b)=>Math.abs(a[2]-hipLine)-Math.abs(b[2]-hipLine))[0];
      seat(nearest,a.bottom,now,true);
      return;
    }
    if ((pinned || mode === 'fixed') && !manualSeat) return;
    if(support&&['sit','cling','hide'].includes(avatar.action)){
      const elapsed=now-stepAt;
      avatar.shuffle=elapsed<500?Math.sin(elapsed*Math.PI/500):0;
      x=(elapsed<500?stepFrom+(stepTo-stepFrom)*smooth(elapsed/500):holdX)-w*.5;
      const top=support[2];
      if(avatar.action==='cling'){
        const t=clamp((now-takeoff)/1650,0,1);
        avatar.climb=smooth((t-.26)/.74);
        const unit=clamp(avatar.hip-avatar.crown,.18,.45)/1.53;
        const line=avatar.hip-unit*(1.22*(1-avatar.climb)+.06*Math.sin(t*Math.PI*4)*(1-avatar.climb));
        y=top-h*line;
        avatar.sill=(top-y)/scale;
        if(t>=1)seat(support,top,now,false);
        place();return;
      }
      if(avatar.action==='hide'){
        if(support[6]-top<h*(avatar.hip-avatar.crown+.15)||holdX<support[0]+pad*.7||holdX>support[1]-pad*.7){
          seat(support,top,now,true);until=now+2800;return;
        }
        const t=(now-takeoff)/1000;
        const hide=smooth(t/.85)-smooth((t-3.85)/.95);
        const reveal=smooth((t-1.08)/.65)-smooth((t-3.05)/.58);
        const line=avatar.hip+(avatar.crown-.012-avatar.hip)*hide+.105*reveal;
        y=top-h*line;
        avatar.cover={left:(support[4]-x)/scale,right:(support[5]-x)/scale,top:(top-y)/scale,bottom:innerHeight};
        avatar.lean=reveal;
        if(t>=4.8){avatar.lean=0;seat(support,top,now,true);until=now+2800}
        place();return;
      }
      if(!life.busy&&now>=nextTrick&&!avatar.sleeping&&!avatar.listening&&!avatar.activity){
        nextTrick=Infinity;
        const neighbor=edges.find(e=>e[3]!==support?.[3]&&e[1]-e[0]>pad*2&&e[2]>=a.y+headRoom&&e[2]<a.bottom&&Math.abs(e[2]-top)<h*.35&&Math.abs(clamp(holdX,e[0]+pad,e[1]-pad)-holdX)<w*1.4);
        if(neighbor&&now-lastLeap>24000&&Math.random()<.6){
          lastLeap=now;
          leap(neighbor,clamp(holdX,neighbor[0]+pad,neighbor[1]-pad),now);return;
        }
        if(support[6]-top>h*(avatar.hip-avatar.crown+.16)&&support[0]<holdX-pad&&support[1]>holdX+pad){
          avatar.action='hide';takeoff=now;avatar.direction=Math.random()<.5?-1:1;return;
        }
      }
    }
    if (avatar.action === 'idle') {
      if(life.busy||avatar.activity)return;
      const active=edges.find(e=>front(e)&&e[2]>a.y+20&&e[2]<a.bottom-20);
      if(active && now>=next && now-lastAvoid>8500 && !avatar.activity && !avatar.listening && !avatar.sleeping &&
        cx>active[0]-pad*.55&&cx<active[1]+pad*.55&&active[2]>y+avatar.crown*h&&active[2]<y+avatar.foot*h){
        const slots=[active[0]-pad,active[1]+pad].filter(v=>v>a.x+pad&&v<a.right-pad).sort((l,r)=>Math.abs(l-cx)-Math.abs(r-cx));
        if(slots.length){
          lastAvoid=now;dest=slots[0];destinationY=a.bottom;peek=false;speed=0;pace=.34;avatar.action='walk';return;
        }
      }
      if (avatar.listening || avatar.sleeping || now < next) return;
      const options=['window','sit','walk','walk','peek','activity','activity'].filter(v=>v!==lastChoice);
      lastChoice=firstWalk?'walk':options[Math.floor(Math.random()*options.length)];
      firstWalk = false;
      if(lastChoice==='activity'){
        const tasks=hobbies;
        perform(tasks[Math.floor(Math.random()*tasks.length)],9,0,0,true);
        return;
      }
      if (lastChoice === 'window') {
        const choices = edges.filter(([l, r, t]) => t >= a.y + headRoom && t < a.bottom - 20 && Math.min(a.right, r) - Math.max(a.x, l) > pad * 2);
        const edge = choices[Math.floor(Math.random() * choices.length)];
        if (edge) {
          leap(edge,clamp(cx,Math.max(a.x,edge[0])+pad,Math.min(a.right,edge[1])-pad),now);
          return;
        }
      }
      if (lastChoice === 'sit') {
        avatar.action = 'sit'; perched = true; until = now + 8000; return;
      }
      const target = mode === 'free' ? areas[Math.floor(Math.random() * areas.length)] : a;
      dest = target.x + pad + Math.random() * Math.max(0, target.right - target.x - 2 * pad);
      if (Math.abs(dest-cx)<w*.45) dest = cx < (target.x+target.right)/2 ? target.right-pad : target.x+pad;
      peek = lastChoice === 'peek';
      destinationY = peek ? a.bottom : target.bottom;
      if (peek) {
        const sides=[-1,1].filter(sign=>!areas.some(b=>b!==a && b.y<a.bottom && b.bottom>a.bottom-h &&
          (sign<0?b.right>=a.x&&b.x<a.x:b.x<=a.right&&b.right>a.right)));
        peek=sides.length>0;
        if(peek){
          const side=sides.length===1?sides[0]:cx<(a.x+a.right)/2?-1:1;
          dest=side<0?a.x+pad:a.right-pad;
          destinationY=a.bottom;
        }else destinationY=target.bottom;
      }
      speed=0;
      pace=(.19+Math.random()*.1)*avatar.tempo;
      avatar.action = 'walk';
    }
    if (avatar.action === 'jump' && support) {
      const t = clamp((now - takeoff) / 850, 0, 1);
      const mix = t * t * (3 - 2 * t);
      x = startX + (dest - w * .5 - startX) * mix;
      y = startY + (support[2] - h * avatar.hip - startY) * mix - Math.sin(t * Math.PI) * h * .16;
      if (t >= 1) seat(support,support[2],now,false);
    } else if (avatar.action === 'walk') {
      const delta = dest - x - w * .5;
      const goal = destinationY - h * avatar.foot;
      speed=Math.min(speed+h*.72*dt,h*pace,Math.sqrt(1.44*h*Math.abs(delta)));
      const left=edges.filter(e=>e[5]<=cx&&e[2]<y+h*avatar.foot&&e[6]>y+h*avatar.hip).sort((a,b)=>b[5]-a[5])[0];
      const right=edges.filter(e=>e[4]>=cx&&e[2]<y+h*avatar.foot&&e[6]>y+h*avatar.hip).sort((a,b)=>a[4]-b[4])[0];
      avatar.squeeze=left&&right&&right[4]-left[5]<pad*2?1:0;
      const stride=speed*dt*(1-.45*avatar.squeeze);
      const dx = clamp(delta,-stride,stride);
      avatar.distance += Math.abs(dx / scale);
      if (Math.abs(delta) > 1) avatar.direction = Math.sign(delta);
      x += dx;
      y += clamp(goal - y, -h * .55 * dt, h * .55 * dt);
      if (Math.abs(delta) < 3 && Math.abs(y - goal) < 12) {
        if (peek) {
          avatar.direction = dest < (a.x + a.right) / 2 ? -1 : 1;
          avatar.action = 'peek'; takeoff=now; until = now + 5100;
        } else { rest(); persist(); }
      }
    } else if (avatar.action === 'fall') {
      if (now>detachedUntil && Math.abs(vy)<320*scale && Math.abs(vx)<520*scale) {
        const near = edges.filter(valid).filter(e=>Math.abs(e[2]-hipLine)<Math.min(110*scale,h*.13)).sort((a,b)=>Math.abs(a[2]-hipLine)-Math.abs(b[2]-hipLine))[0];
        if(near || Math.abs(hipLine-a.bottom)<h*.09){seat(near,a.bottom,now,true);return;}
      }
      if(now>detachedUntil && vy>=0 && Math.abs(vx)<580*scale){
        const rim=edges.find(e=>valid(e)&&Math.abs(e[2]-(y+h*(avatar.crown+.04)))<Math.max(28*scale,h*.046));
        if(rim){catchEdge(rim,now);return}
      }
      vy = Math.min(vy + 1800 * scale * dt, 1400 * scale);
      vx *= Math.exp(-2.7 * dt);
      x += vx * dt;
      y = Math.max(a.y + headRoom - h * avatar.hip, y + vy * dt);
      const hip = y + h * avatar.hip;
      const edge = edges.filter(e => valid(e) && hip >= e[2] && hip - vy * dt <= e[2] + 6).sort((a, b) => a[2] - b[2])[0];
      if (now>detachedUntil && edge && vy > 0) {
        seat(edge,edge[2],now,false);
      } else if (y >= floor && vy > 0) {
        y = floor; x = clamp(x, a.x - pad, a.right - w + pad);
        avatar.landed=now;avatar.action = 'land'; avatar.touched = now; until = now + 600; persist();
      }
    } else if (avatar.action === 'sit') {
      if (now >= until && !avatar.sleeping && !avatar.listening&&!life.busy&&!avatar.activity) {
        if (perched || pinned || mode === 'fixed') { rest(); y = floor; persist(); } else { detachedUntil=now+400;drop(); vx = vy = 0; }
      } else {
        const target = (support?.[2] ?? a.bottom) - h * avatar.hip;
        y = support?target:y+clamp(target-y,-h*dt,h*dt);
      }
    } else if (avatar.action === 'peek') {
      const elapsed=now-takeoff;
      const ramp=(start:number,duration:number)=>{
        const t=clamp((elapsed-start)/duration,0,1);
        return t*t*(3-2*t);
      };
      const hide=ramp(0,950)-ramp(4150,950);
      avatar.lean=ramp(1200,650)-ramp(3400,550);
      const torso=h*clamp(avatar.hip-avatar.crown,.22,.52);
      const outside=torso*(.6-.37*avatar.lean);
      x=dest-w*avatar.center+avatar.direction*(pad+outside)*hide;
      if (now >= until) { rest(); persist(); }
    } else if (avatar.action === 'land' && now >= until) { rest(); persist(); }
    place();
  }
  frame = requestAnimationFrame(tick);
  return {
    stop,perform,
    drag(px:number,py:number,dpi:number,localX:number,localY:number,ms:number,dx:number){
      const base={x:px/dpi-localX,y:py/dpi-localY};
      const screen=monitors.find(m=>px>=m.position.x&&px<m.position.x+m.size.width&&py>=m.position.y&&py<m.position.y+m.size.height);
      if(!screen)return base;
      const bottom=area(screen).bottom/dpi;
      const floor=bottom-avatar.foot*innerHeight;
      const unit=innerHeight*Math.max(.13,avatar.foot-avatar.crown)/4;
      const pin=avatar.anchor;
      const hand=pin?.id.endsWith('LowerArm')&&pin.fraction>.54;
      const follow=hand&&!pinned&&mode!=='fixed'&&Math.abs(base.y-floor)<unit*.63;
      const ease=1-Math.exp(-ms/76);
      avatar.lead+=((follow?1:0)-avatar.lead)*ease;
      avatar.lowering+=((avatar.dragVertical>.015&&floor-base.y<unit*.62?1:0)-avatar.lowering)*ease;
      if(hand&&pin){
        const side=pin.id.startsWith('left')?1:-1;
        if(Math.abs(dx)>.35)avatar.direction=Math.sign(dx);
        avatar.distance+=Math.abs(dx)*avatar.lead;
        const wantX=innerWidth*.5+side*unit*(.42+.23*avatar.lead);
        const wantY=innerHeight*avatar.hip-unit*.79;
        const targetY=base.y+(localY-wantY);
        base.x+=(localX-wantX)*(1-Math.exp(-ms/120))+(x/dpi-base.x)*Math.exp(-ms/120);
        base.y+=(targetY+(floor-targetY)*avatar.lead-base.y)*ease+(y/dpi-base.y)*(1-ease);
        base.x=clamp(base.x,px/dpi-innerWidth*.76,px/dpi-innerWidth*.24);
        base.y=clamp(base.y,py/dpi-innerHeight*.74,py/dpi-innerHeight*.26);
        x=base.x*dpi;y=base.y*dpi;
      }
      return base;
    },
    sit() { generation++; rest(); waitForEdges=performance.now()+240;seekSeat=true; suspended=false; refreshAt=0; },
    pause() { if(!support&&avatar.action!=='sit')rest(); menu = true; refreshAt = performance.now() + 800; },
    resume() { suspended = false; refreshAt = 0; next = performance.now() + 8000; },
    release(px: number, py: number, s: number, sx: number, sy: number) {
      x = px * s; y = py * s; scale = s; vx = clamp(sx, -1150, 1150) * s; vy = clamp(sy, -850, 850) * s;
      suspended = false; refreshAt = 0;
      if (pinned || mode === 'fixed') { rest(); persist(); }
      else {
        generation++;
        waitForEdges=Math.abs(vy)<320*s && Math.abs(vx)<520*s?performance.now()+180:0;
        drop();
      }
    },
    configure() { mode = localStorage.getItem(modeKey) || 'casual'; pinned = localStorage.getItem(pinKey) === '1'; stop(); suspended = false; refreshAt = 0; },
    dispose() { stopped = true; cancelAnimationFrame(frame); stop(); }
  };
}
