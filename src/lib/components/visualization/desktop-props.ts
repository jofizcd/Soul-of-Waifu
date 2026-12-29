import { DoubleSide, BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, TorusGeometry, Vector3 } from 'three';

export function desktopProps(){
  const root=new Group();
  root.name='CompanionProps';
  let active='',moving:Group|undefined;
  const inkLines:Mesh[]=[];
  const surfaces:MeshStandardMaterial[]=[];
  let bookmark:Mesh|undefined;
  let liquid:Mesh|undefined;
  let indicator:Mesh|undefined;
  let previousFade=-1;
  function fade(weight:number){
    const alpha=Math.min(1,Math.max(0,(weight-.50)/.41));
    if(alpha===previousFade)return;
    previousFade=alpha;
    for(const surface of surfaces){
      if(surface.transparent!==(alpha<1)){
        surface.transparent=alpha<1;
        surface.depthWrite=alpha===1;
        surface.needsUpdate=true;
      }
      surface.opacity=alpha;
    }
  }
  const tip=new Vector3();
  const coverAngle=.31;
  function clear(){
    root.traverse(o=>{
      if(o instanceof Mesh){o.geometry.dispose();o.material.dispose()}
    });
    root.clear();
    inkLines.length=surfaces.length=0;
    previousFade=-1;bookmark=liquid=indicator=undefined;
    moving=undefined;
    active='';
  }
  function show(kind:string,t:number){
    root.visible=!!kind;
    if(!kind)return;
    const rose=0xd46687,ink=0x333457,cream=0xffeed6,blue=0x6bbbe0,gold=0xf6be71;
    if(active!==kind){
      clear();
      active=kind;
      const part=(x:number,y:number,z:number,color:number,geometry:BoxGeometry|CylinderGeometry|TorusGeometry,parent=root)=>{
        const mesh=new Mesh(geometry,new MeshStandardMaterial({color,roughness:.65}));
        mesh.position.set(x,y,z);
        surfaces.push(mesh.material);
        parent.add(mesh);
        return mesh;
      };
      const box=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,parent=root)=>part(x,y,z,color,new BoxGeometry(w,h,d),parent);
      moving=new Group();
      root.add(moving);
      if(kind==='read'){
        box(0,0,.006,.043,.363,.04,ink);
        for(const y of [-.135,.135])box(0,y,.027,.042,.012,.004,gold);
        for(const k of [-1,1]){
          const cover=new Group();
          root.add(cover);
          cover.rotation.y=k*coverAngle;
          box(.134*k,0,-.021,.249,.334,.036,cream,cover);
          box(.137*k,0,.008,.274,.36,.017,ink,cover);
          for(const y of [-.154,.154])box(.142*k,y,.018,.218,.006,.003,gold,cover);
          box(.137*k,.052,.018,.07,.07,.004,rose,cover).rotation.z=Math.PI/4;
          box(.137*k,.052,.021,.036,.036,.004,gold,cover).rotation.z=Math.PI/4;
        }
        bookmark=box(.068,-.162,-.06,.021,.118,.007,rose);
        moving.position.z=-.048;
        box(.12,0,0,.24,.317,.003,cream,moving);
      }else if(kind==='tea'){
        const cup=part(0,0,0,rose,new CylinderGeometry(.104,.081,.176,40,1,true));
        cup.material.side=DoubleSide;
        liquid=part(0,.078,0,0x84472b,new CylinderGeometry(.097,.097,.003,40));
        part(0,.09,0,cream,new TorusGeometry(.101,.007,8,40)).rotation.x=Math.PI/2;
        part(.129,.002,0,cream,new TorusGeometry(.071,.015,12,32)).scale.y=1.09;
        part(0,-.087,0,cream,new CylinderGeometry(.076,.073,.012,32));
        box(0,.004,.098,.048,.048,.006,cream).rotation.z=Math.PI/4;
      }else if(kind==='phone'){
        box(0,0,0,.16,.302,.026,ink);
        box(0,0,-.014,.145,.27,.005,blue);
        box(-.043,.11,.015,.048,.052,.009,rose);
        part(-.043,.11,.022,ink,new CylinderGeometry(.016,.016,.009,16)).rotation.x=Math.PI/2;
      }else if(kind==='laptop'){
        box(0,0,0,.64,.035,.36,ink);
        box(0,.16,.203,.64,.36,.025,ink).rotation.x=.17;
        box(0,.16,.222,.09,.09,.01,blue).rotation.x=.17;
        indicator=box(-.12,.064,.209,.24,.009,.006,gold);
        indicator.rotation.x=.17;
        for(let i=0;i<5;i++)box(0,.02,i*.045-.09,.52,.008,.035,0x656681);
      }else if(kind==='draw'){
        box(0,0,0,.53,.024,.386,rose);
        box(0,.025,0,.502,.029,.354,cream);
        for(let i=-3;i<=3;i++)box(0,.041,.039*i,.412,.001,.0017,0xb7bec9);
        for(let i=0;i<4;i++)inkLines.push(box(-.135,.042,.039*(i-1.5),.22,.002,.006,ink));
        for(let i=-4;i<=4;i++)part(.235,.024,.035*i,ink,new TorusGeometry(.03,.005,6,16));
        part(0,.14,0,ink,new CylinderGeometry(.013,.012,.234,12),moving);
        part(0,.012,0,gold,new CylinderGeometry(.012,.002,.024,12),moving);
        part(0,.26,0,rose,new CylinderGeometry(.014,.014,.025,12),moving);
        moving.rotation.z=.51;
        moving.rotation.x=-.19;
      }else if(kind==='music'){
        part(0,0,0,ink,new TorusGeometry(.215,.023,10,36,Math.PI));
        for(const k of [-1,1]){
          part(.208*k,-.015,0,ink,new CylinderGeometry(.11,.11,.085,24)).rotation.z=1.57;
          part(.256*k,-.015,0,rose,new CylinderGeometry(.084,.084,.025,24)).rotation.z=1.57;
        }
      }
    }
    if(liquid){
      const fill=1-(Math.floor((t+2.6)/5.4165)%6)/6;
      liquid.position.y=-.062+.14*fill;
      liquid.scale.x=liquid.scale.z=.85+.15*fill;
    }
    if(indicator){
      indicator.scale.x=(t%45)/45;
      indicator.position.x=-.12+.12*indicator.scale.x;
    }
    if(moving&&kind==='read'){
      const phase=t%5;
      if(bookmark)bookmark.position.x=.045+.016*(Math.floor((t+1.06)/5)%10);
      const f=Math.max(0,Math.min(1,(phase-2.7)/1.22));
      moving.visible=phase>2.69&&phase<3.94;
      moving.rotation.y=Math.PI-coverAngle-(Math.PI-2*coverAngle)*f*f*(3-2*f);
    }
    if(moving&&kind==='draw'){
      const u=(t%3.2)/3.2;
      const row=Math.floor(t/3.2)%4;
      for(const [i,line] of inkLines.entries()){
        const length=i<row?1:i===row?Math.min(1,u/.82):0;
        line.visible=length>0;
        line.scale.x=length;
        line.position.x=-.135+.11*length;
      }
      const lift=Math.max(0,(u-.82)/.18);
      const x=-.135+.22*(u-lift)/.82+.009*Math.sin(23*t);
      const z=.012*Math.sin(16*t)+.039*(row-1.5+(row===3?-3:1)*lift);
      moving.position.set(x,.043+.032*Math.sin(Math.PI*lift),z);
      tip.set(0,.087,0).applyQuaternion(moving.quaternion).add(moving.position);
    }
  }
  return {root,tip,show,fade,dispose(){clear();root.removeFromParent()}};
}
