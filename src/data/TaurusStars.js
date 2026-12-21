// J2000, rounded sexagesimal RA/Dec, visual magnitudes. Temperatures are
// artistic colour bins, not measured spectra. No location or date is needed.
// https://en.wikipedia.org/wiki/List_of_stars_in_Taurus
// https://science.nasa.gov/apod?date=111117 and ?date=190107
// Alpha is foreground, aligned with the Hyades; Gamma is the vertex of the V.
const list=[
  ['alpha',43555,163035,.87,3950,'foreground',0,'wake'],
  ['theta2',42840,155215,3.40,7900,'hyades',.56],
  ['theta1',42834,155744,3.84,5400,'hyades',.64],
  ['gamma',41948,153740,3.65,5250,'hyades',1.11],
  ['delta1',42256,173233,3.77,5450,'hyades',1.42],
  ['delta3',42529,175541,4.30,7800,'hyades',1.56],
  ['epsilon',42837,191050,3.53,5250,'hyades',1.82],
  ['beta',52618,283628,1.65,11200,'horn',2.73],
  ['zeta',53739,210833,2.97,12300,'horn',2.56],
  ['kappa1',42522,221738,4.21,7800,'field'],['tau',44215,225725,4.27,9900,'field'],
  ['iota',50306,213524,4.62,8600,'field'],['97',45122,185024,5.08,7100,'field'],
  ['109',51917,220548,4.96,6250,'field'],['119',53213,183539,4.32,4950,'field'],
  ['alcyone',34729,240619,2.85,12000,'m45'],['atlas',34910,240313,3.62,11200,'m45'],
  ['electra',34453,240648,3.72,11800,'m45'],['maia',34550,242204,3.87,11000,'m45'],
  ['merope',34620,235655,4.14,11900,'m45'],['taygeta',34512,242803,4.30,11500,'m45'],
  ['pleione',34911,240813,5.05,10900,'m45'],['celaeno',34448,241723,5.45,11200,'m45'],
  ['sterope1',34554,243317,5.76,11000,'m45'],['sterope2',34603,243141,6.43,11400,'m45']
];
const sex=v=>Math.floor(v/10000)+Math.floor(v%10000/100)/60+v%100/3600;
const rad=Math.PI/180,origin=22*rad;
export const catalogue=list.map(([id,ra,dec,mag,kelvin,group,arrival=-10,role='star'])=>{
  // Gnomonic tangent plane, east to the left. Both axes use the same scale.
  const a=(15*sex(ra)-70)*rad,d=sex(dec)*rad;
  const z=Math.sin(origin)*Math.sin(d)+Math.cos(origin)*Math.cos(d)*Math.cos(a);
  const x=-Math.cos(d)*Math.sin(a)/z,y=(Math.cos(origin)*Math.sin(d)-Math.sin(origin)*Math.cos(d)*Math.cos(a))/z;
  return {id,ra,dec,mag,kelvin,group,arrival,role,x,y};
});
export const arcs=[['alpha','theta2',.25,.56],['theta2','gamma',.56,1.11],['gamma','delta1',1.11,1.42],['delta1','delta3',1.42,1.56],['delta3','epsilon',1.56,1.82],['alpha','zeta',1.67,2.56],['epsilon','beta',1.82,2.73]];
