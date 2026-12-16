import { CONFIG } from '../config.js';
import { createRandom } from '../utils/random.js';

// Atlas layout uses canvas coordinates (+y down). The material and hit projection
// use these same normalized positions; neither assumes the first atlas tile.
export const signatureLetters = 'XSYXSY';
export function engraving(index, variant, style = 'window') {
  const angle = -Math.PI / 2 + index * Math.PI / 3;
  const radius = (style === 'window' ? 338 : 340) + (variant ? (index % 2) * 5 : 0);
  return { angle, radius, x: Math.cos(angle) * radius / 1024, y: Math.sin(angle) * radius / 1024 };
}

function polygon(context, points) {
  context.beginPath();
  points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
  context.closePath();
}

function cut(context, points, alpha = 0.88) {
  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.fillStyle = `rgba(0,0,0,${alpha})`;
  polygon(context, points);
  context.fill();
  context.restore();
}

function drawWindowArm(context, random, angle, variant, armIndex) {
  context.save();
  context.translate(512, 512);
  context.rotate(angle);
  const length = 410 + random.range(-9, 9) - variant * 3;
  const plate = context.createLinearGradient(35, 0, length, 0);
  plate.addColorStop(0, 'rgba(151,190,207,.18)');
  plate.addColorStop(.48, 'rgba(190,216,225,.24)');
  plate.addColorStop(1, 'rgba(180,211,222,.07)');
  context.fillStyle = plate;
  polygon(context, [[32,-8],[92,-27],[176,-53],[272,-43],[348,-31],[length,0],[348,31],[272,43],[176,53],[92,27],[32,8]]);
  context.fill();
  context.strokeStyle = 'rgba(218,235,240,.72)';
  context.lineWidth = 1.55;
  context.stroke();

  context.fillStyle = 'rgba(231,241,243,.12)';
  polygon(context, [[35,0],[176,-53],[272,-43],[348,-31],[length,0]]); context.fill();
  context.fillStyle = 'rgba(91,134,154,.10)';
  polygon(context, [[35,0],[176,53],[272,43],[348,31],[length,0]]); context.fill();

  for (const [r, w, l] of [[142,31,48],[252,29,55]]) {
    for (const side of [-1, 1]) {
      cut(context, [[r-l*.55,side*w*.25],[r-l*.12,side*w*.88],[r+l*.50,side*w*.63],[r+l*.62,side*w*.18],[r,side*w*.08]], .90);
      context.strokeStyle = 'rgba(227,239,242,.42)';
      context.lineWidth = .85;
      polygon(context, [[r-l*.55,side*w*.25],[r-l*.12,side*w*.88],[r+l*.50,side*w*.63],[r+l*.62,side*w*.18],[r,side*w*.08]]);
      context.stroke();
    }
  }
  context.strokeStyle = 'rgba(231,241,243,.72)';
  context.lineWidth = 1.8;
  context.beginPath(); context.moveTo(28,0); context.lineTo(length,0); context.stroke();
  context.strokeStyle = 'rgba(155,195,211,.46)';
  context.lineWidth = .75;
  for (const side of [-1,1]) {
    context.beginPath(); context.moveTo(65,side*8); context.lineTo(178,side*42); context.lineTo(285,side*31); context.lineTo(385,side*8); context.stroke();
  }
  for (const [node, r] of [94,184,274].entries()) {
    for (const side of [-1,1]) {
      const len = 30 + node * 8 + random.range(-4,5);
      context.strokeStyle = 'rgba(204,226,233,.50)';
      context.lineWidth = 1.0;
      context.beginPath(); context.moveTo(r,side*8); context.lineTo(r+len*.72,side*(28+len*.38)); context.stroke();
    }
  }
  const terminal = engraving(armIndex, variant).radius;
  context.fillStyle = 'rgba(188,216,225,.30)';
  context.strokeStyle = 'rgba(232,241,243,.82)';
  context.lineWidth = 1.4;
  polygon(context, [[terminal-53,0],[terminal-26,-42],[terminal+24,-38],[terminal+54,0],[terminal+24,38],[terminal-26,42]]);
  context.fill(); context.stroke();
  context.fillStyle = 'rgba(238,244,245,.11)';
  polygon(context, [[terminal-53,0],[terminal-26,-42],[terminal+24,-38],[terminal+54,0]]); context.fill();
  context.restore();
}

function drawDendriteArm(context, random, angle, variant, armIndex) {
  context.save();
  context.translate(512,512); context.rotate(angle);
  const length = 408 + random.range(-13,11) - variant * 4;
  context.strokeStyle = 'rgba(218,234,239,.68)'; context.lineWidth = 1.65; context.lineCap = 'round';
  context.beginPath(); context.moveTo(26,0); context.lineTo(length,0); context.stroke();
  const nodes = [68,105,151,202,247,289,326,358];
  for (const [nodeIndex, base] of nodes.entries()) {
    const radius = base + random.range(-7,7);
    for (const side of [-1,1]) {
      const lengthScale = .70 + nodeIndex * .065;
      const branchLength = (31 + nodeIndex * 5) * random.range(.78,1.16);
      const endX = radius + branchLength * .67;
      const endY = side * branchLength * .72;
      context.fillStyle = 'rgba(160,199,214,.085)';
      polygon(context, [[radius-8,0],[endX,endY],[radius+15,side*3]]); context.fill();
      context.strokeStyle = `rgba(202,226,233,${.40 + nodeIndex*.035})`;
      context.lineWidth = nodeIndex < 3 ? .85 : 1.05;
      context.beginPath(); context.moveTo(radius,0); context.lineTo(endX,endY); context.stroke();
      for (const t of [.43,.69]) {
        const sx = radius + (endX-radius)*t, sy = endY*t;
        const twig = branchLength * (t === .43 ? .28 : .20) * lengthScale;
        context.strokeStyle = 'rgba(190,218,228,.36)'; context.lineWidth = .65;
        context.beginPath(); context.moveTo(sx,sy); context.lineTo(sx+twig*.68,sy+side*twig*.52); context.stroke();
      }
    }
  }
  for (const r of [142,276]) {
    context.fillStyle = 'rgba(173,207,219,.13)'; context.strokeStyle = 'rgba(211,231,237,.36)'; context.lineWidth = .8;
    polygon(context, [[r-35,0],[r-7,-25],[r+37,-17],[r+49,0],[r+37,17],[r-7,25]]); context.fill(); context.stroke();
    cut(context, [[r-10,0],[r+2,-10],[r+23,-6],[r+29,0],[r+23,6],[r+2,10]], .78);
  }
  const terminal = 340 + (variant ? (armIndex%2)*6 : 0);
  context.fillStyle = 'rgba(175,208,220,.23)'; context.strokeStyle = 'rgba(221,236,240,.68)'; context.lineWidth = 1.15;
  polygon(context, [[terminal-46,0],[terminal-20,-35],[terminal+22,-31],[terminal+48,0],[terminal+22,31],[terminal-20,35]]); context.fill(); context.stroke();
  context.restore();
}

export function drawCrystalVariantTile(context, variant, tileSize, style) {
  const size = tileSize;
  const random = createRandom((CONFIG.seed ^ 0x72e35a9d ^ variant * 0x51ed ^ (style === 'window' ? 11 : 29)) >>> 0);
  context.save(); context.translate(variant*size,0); context.scale(size/1024,size/1024); context.clearRect(0,0,1024,1024);
  const glow = context.createRadialGradient(512,512,0,512,512,450);
  glow.addColorStop(0, style === 'window' ? 'rgba(157,197,212,.065)' : 'rgba(150,190,205,.035)');
  glow.addColorStop(1,'rgba(150,190,205,0)'); context.fillStyle=glow; context.fillRect(0,0,1024,1024);
  for (let arm=0;arm<6;arm+=1) {
    const angle=-Math.PI/2+arm*Math.PI/3;
    if (style==='window') drawWindowArm(context,random,angle,variant,arm);
    else drawDendriteArm(context,random,angle,variant,arm);
  }
  const letters=signatureLetters;
  context.font=`500 ${style==='window'?82:76}px Inter, Arial, sans-serif`; context.textAlign='center'; context.textBaseline='middle';
  for(let index=0;index<letters.length;index+=1){
    const point=engraving(index,variant,style);
    const x=512+point.x*1024,y=512+point.y*1024;
    cut(context,[[x-1,y-1],[x+1,y+1]],0);
    context.save(); context.globalCompositeOperation='destination-out'; context.fillStyle='rgba(0,0,0,.94)'; context.fillText(letters[index],x,y); context.restore();
    context.strokeStyle=style==='window'?'rgba(235,243,245,.92)':'rgba(224,238,241,.78)'; context.lineWidth=style==='window'?1.55:1.15; context.strokeText(letters[index],x,y);
    context.fillStyle='rgba(202,226,233,.10)'; context.fillText(letters[index],x,y);
  }
  context.strokeStyle='rgba(239,216,168,.66)'; context.lineWidth=1.7; context.beginPath();
  for(let side=0;side<6;side+=1){const a=-Math.PI/2+side*Math.PI/3,x=512+Math.cos(a)*27,y=512+Math.sin(a)*27;if(side===0)context.moveTo(x,y);else context.lineTo(x,y);}context.closePath();context.stroke();
  context.font='450 25px Cinzel, Inter, sans-serif'; context.fillStyle='rgba(226,238,241,.64)'; context.fillText('XSY',512,557);
  context.fillStyle='rgba(245,217,160,.84)';context.beginPath();context.arc(512,512,3.2,0,Math.PI*2);context.fill();
  context.restore();
}
