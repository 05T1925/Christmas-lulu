import * as T from 'three';
import {createRandom} from '../utils/random.js';

// A real table behind the glazing. Dimensions are in local space, not CSS pixels.
export function furnish(room,interactive=false){
  const {shape,box,round,ell}=room,r=createRandom(465344);
  const brass=0x926846, iron=0x342525, ivory=0xf3dfb8;
  box(0,1.65,-2.58,6.3,4,.23,0x372522,5);
  for(let i=0;i<21;i++)box((i-10)*.239,1.72,-2.39,.236,4,.12,r.pick([0x543529,0x634131,0x5b3b2e]),5);
  box(0,2.05,-2.22,4,.048,.34,0x533329,5);
  for(let i=0;i<9;i++){
    const h=r.range(.15,.31);box(-1.22+i*.068,2.075+h/2,-2.13,.064,h,.14,r.pick([0x39423e,0x60372b,0x6d5338]),5);
  }
  // A few dried twigs and a matte vase in the dark recess, not a second lamp.
  round(.72,1.20,-1.16,.055,.11,.29,0x444942,6);round(.72,1.37,-1.16,.047,.056,.062,0x645742,6);
  for(let i=0;i<8;i++){
    const angle=r.range(-.52,.72),h=r.range(.31,.61),dx=Math.sin(angle)*h;
    box(.72-dx/2,1.38+h*Math.cos(angle)/2,-1.16,.006,h,.008,0x513a24,6,angle);
    for(let k=0;k<4;k++)ell(.72-dx*(.66+.11*k)+(k%2?.015:-.016),1.38+h*Math.cos(angle)*(.66+.11*k),-1.151,.013,.034,.009,0x746437,6,angle+(k%2?-.69:.69));
  }
  // Pleated linen along the jambs.
  for(const sign of [-1,1]){
    const g=new T.PlaneGeometry(.52,2.34,48,12),p=g.attributes.position;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),f=x*67+.29*y;
      p.setXYZ(i,sign*(1.108+x-.062*y*y),y+.016*Math.sin(f),.043*Math.sin(f)+.013*Math.sin(2*f));
    }
    g.computeVertexNormals();shape(g,0,1.59,-.30,0xbfaa89,8);
  }
  for(let i=0;i<6;i++)box(0,.951,-.28-i*.219,interactive?4.8:2.84,.103,interactive?.219:.218,r.pick([0x976444,0x8e5a39,0x936141]),interactive?13:5);
  if(interactive){
    // The matched interior setup extends the same planks beyond the window ledge.
    for(let j=1;j<=7;j++)box(0,.951,-.28+j*.219,4.8,.103,.219,0x845639,15);
    box(0,.945,-1.88,4.8,.113,.90,0x7b5139,13);
  }
  box(0,.848,-.31,2.56,.145,.091,0x573528,5);
  box(.59,1.006,-.59,.65,.009,.78,0x92745c,interactive?14:6);
  const ring=(x,y,z,rad,tube,c)=>shape(new T.TorusGeometry(rad,tube,8,48),x,y,z,c,6,Math.PI/2,'x');
  // Turned lamp foot, stem, diffuser, silk pleats, rims and finial.
  const x=-.635,z=-.705;
  round(x,1.026,z,.137,.176,.042,iron,6);ring(x,1.048,z,.136,.006,brass);
  round(x,1.075,z,.042,.095,.058,brass,6);round(x,1.331,z,.016,.022,.49,brass,6);
  ell(x,1.198,z,.034,.068,.034,0xc98c52,6);ell(x,1.54,z,.061,.085,.061,0xffe6ad,7);
  round(x,1.617,z,.139,.247,.302,0xffcb89,7,56);
  ring(x,1.463,z,.249,.007,0xbc8951);ring(x,1.771,z,.14,.005,brass);
  round(x,1.8,z,.011,.017,.065,brass,6);ell(x,1.833,z,.021,.017,.021,brass,6);
  // A blue-white stoneware cup, visible tea surface, handle and saucer.
  const cx=-.033,cz=-.55;
  round(cx,1.018,cz,.199,.144,.022,0x879e9e,6,48);ring(cx,1.031,cz,.193,.005,ivory);
  round(cx,1.146,cz,.133,.102,.223,0xb3c6be,6,48);ring(cx,1.26,cz,.132,.008,ivory);
  round(cx,1.259,cz,.124,.124,.004,0x522d1c,6,48);ring(cx,1.209,cz,.128,.003,0x40565d);
  shape(new T.TorusGeometry(.075,.017,10,36,Math.PI*1.32),cx+.122,1.153,cz,0xabbbb1,6,-Math.PI*.66);
  if(interactive)return; // The articulated packet replaces, not overlays, this batch.
  // Blank ivory envelope, folded flap and unmarked seal.
  box(.573,1.075,-.401,.409,.013,.274,ivory,6,.44,'x');
  const flap=new T.BufferGeometry();flap.setAttribute('position',new T.Float32BufferAttribute([.37,1.145,-.517,.776,1.145,-.517,.57,1.061,-.343],3));flap.computeVertexNormals();shape(flap,0,0,0,0xb59c7d,6);
  shape(new T.CylinderGeometry(.029,.03,.012,20),.573,1.086,-.37,0x763526,6,.44,'x');
}
