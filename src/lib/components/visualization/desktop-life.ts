import { speechGesturePatterns } from '../../i18n/lexicon';

export const hobbies=['read','draw','laptop','tea','phone','music'];
const gear:Record<string,string>={
  document_reader:'read',notes_manager:'draw',web_search:'laptop',browse_web:'laptop',
  media_control:'music',file_organizer:'laptop',open_url:'laptop',app_control:'phone',
  read_clipboard:'read',get_system_info:'phone',get_hardware_specs:'laptop',
  get_environment_snapshot:'phone',take_screenshot:'phone',capture_screen_region:'phone'
};

export function speechGesture(text:string){
  const line=text.toLowerCase().trim();
  if(/[?？]/.test(line))return 'ask';
  if(speechGesturePatterns.sorry.test(line))return 'sorry';
  if(speechGesturePatterns.no.test(line))return 'no';
  if(speechGesturePatterns.yes.test(line))return 'yes';
  if(speechGesturePatterns.count.test(line))return 'count';
  if(speechGesturePatterns.maybe.test(line))return 'maybe';
  if(speechGesturePatterns.compare.test(line))return 'compare';
  if(/!/.test(line))return 'excited';
  return 'explain';
}

export class DesktopLife {
  private key='';
  private progress:Record<string,number>={};
  private saved='';
  private checkpoint=0;
  private active='';
  private layer='';
  private elapsed=0;
  private amount=0;
  private jobs=new Map<string,{kind:string;start:number}>();
  private listeningAt=-Infinity;
  private lastListen=-Infinity;
  private lastSpeech=-Infinity;
  private nextBeat=0;
  private beatAt=-Infinity;
  private pending='';
  private resultAt=-Infinity;
  private outcome=0;
  private wasListening=false;
  private lastTool=-Infinity;
  private sequence=0;
  private beat='';
  current='';
  remaining=0;
  speaking=false;
  processing=false;
  get busy(){return !!(this.current||this.jobs.size||this.speaking||this.processing||this.amount>.01)}
  mount(id:string,auto:boolean){
    this.key='sow.companion.hobbies.v1.'+encodeURIComponent(id);
    try{
      const data=JSON.parse(localStorage.getItem(this.key)||'{}');
      for(const name of hobbies){
        const value=data.progress?.[name];
        if(Number.isFinite(value)&&value>=0)this.progress[name]=value;
      }
      if(auto&&hobbies.includes(data.current)&&Number.isFinite(data.remaining)&&data.remaining>0){
        this.current=data.current;
        this.remaining=Math.min(300,data.remaining);
      }
    }catch{}
  }
  save(){
    if(!this.key)return;
    const value=JSON.stringify({current:this.current,remaining:this.remaining,progress:this.progress});
    if(value===this.saved)return;
    try{localStorage.setItem(this.key,value);this.saved=value}catch{}
  }
  close(){
    this.save();
    Object.assign(this,new DesktopLife());
  }
  stop(){
    this.jobs.clear();
    this.start('',0);
  }
  start(kind:string,seconds:number){
    this.current=hobbies.includes(kind)?kind:'';
    this.remaining=this.current?seconds:0;
    this.save();
  }
  tool(token:string,id:string,result?:boolean){
    const now=performance.now();
    if(result===undefined){
      const kind=gear[id]||(/remind|weather|light|scene|home|alarm|timer|hass/i.test(id)?'phone':/note|image|draw/i.test(id)?'draw':'laptop');
      this.jobs.set(token,{kind,start:now});
    }else if(this.jobs.delete(token)){
      this.resultAt=now;
      this.outcome=result?1:-1;
      this.lastTool=now;
    }
  }
  phrase(text:string){
    this.lastSpeech=performance.now();
    this.pending=speechGesture(text);
  }
  frame(now:number,dt:number,listen:boolean,rest:boolean,blocked:boolean){
    if(listen&&!this.wasListening)this.listeningAt=now;
    this.wasListening=listen;
    if(listen)this.lastListen=now;
    const attentive=listen||now-this.lastListen<650;
    const hearing=(now-this.listeningAt)/1000;
    if(!this.speaking||listen){this.pending='';this.beatAt=-Infinity;this.nextBeat=0}
    else if(rest&&!blocked&&now>=this.nextBeat&&(this.pending||now-this.lastSpeech>2800)){
      this.beatAt=now;
      this.sequence++;
      this.beat=this.pending||'explain';
      this.pending='';
      this.lastSpeech=now;
      this.nextBeat=now+1190;
    }
    let job;
    for(const [id,item] of this.jobs){
      if(now-item.start>180000)this.jobs.delete(id);
      else job=item;
    }
    const work=job&&now-job.start>=420?job.kind:'';
    const brief=job&&!work&&this.layer==='personal'&&this.active===this.current;
    const free=rest&&!blocked&&!attentive&&!this.speaking;
    const wanted=free?(brief?this.current:job?work:this.processing||now-this.lastTool<550?'':this.current):'';
    const layer=job&&!brief?'work':'personal';
    const delta=Math.min(.09,Math.max(0,dt));
    if(this.active!==wanted||this.layer!==layer){
      this.amount=Math.max(0,this.amount-delta*3.6);
      if(!this.amount){
        this.active=wanted;
        this.layer=layer;
        this.elapsed=layer==='personal'?this.progress[wanted]||0:0;
      }
    }else if(wanted){
      this.amount=Math.min(1,this.amount+delta*2.7);
      if(this.amount>.95&&!brief){
        this.elapsed+=delta;
        if(!job){
          this.progress[wanted]=this.elapsed;
          this.remaining-=delta;
          if(this.remaining<=0)this.start('',0);
          else if(now>this.checkpoint){this.checkpoint=now+2000;this.save()}
        }
      }
    }
    const pulse=(v:number)=>v>=0&&v<1?Math.sin(v*Math.PI)**2:0;
    const w=this.amount;
    return {kind:w?this.active:'',time:this.elapsed,weight:w*w*(3-2*w),
      attention:attentive?1:0,nod:listen?pulse((hearing-1.1)%4.7/.81):0,
      listeningTilt:listen?Math.sin(hearing*1.22):0,
      beat:this.beat,side:this.sequence%2?1:-1,accent:pulse((now-this.beatAt)/1150),
      response:this.outcome*pulse((now-this.resultAt)/900)};
  }
}
export const life=new DesktopLife();
