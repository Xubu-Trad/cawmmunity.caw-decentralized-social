// Extend the existing picker, custom bases, routing, zoom and motion loop.
import assert from 'node:assert/strict';
export const themes=['roseglass','northlight'];

export function expanded(source,picker=false){
  const end='"orbit","tide"]';
  assert.equal(source.split(end).length,picker?2:3,'Theme allow lists changed');
  source=source.replaceAll(end,'"orbit","tide","roseglass","northlight"]');
  if(!picker)return source;
  const names='["tide","Low Tide"]]';
  assert.equal(source.split(names).length,2);
  assert.equal(source.split('const pictures={').length,2);
  const pictures={
    roseglass:['A crow on a rose-covered railing in the light of a stained glass window.',
      'A brass and ruby bird spreads its wings in a glassmaker’s studio.'],
    northlight:['Two crows glide over a high observatory beneath the northern lights.',
      'A crow rests on a telescope above a frozen valley.']
  };
  return source.replace(names,'["tide","Low Tide"],["roseglass","Roseglass"],["northlight","Northlight"]]')
    .replace('const pictures={','const pictures={'+JSON.stringify(pictures).slice(1,-1)+',')
    .replace('  choices.after(more,library);',[
      "  const sourceNote=document.createElement('small');",
      "  sourceNote.className='library-source';",
      "  sourceNote.dir='auto';",
      "  bind(sourceNote,'visit.gallery');",
      "  library.prepend(sourceNote);",
      "  choices.after(more,library);"
    ].join('\n'));
}

export function moving(source){
  const match="    if(theme==='herring'||theme==='tide'){";
  assert.equal(source.split(match).length,2);
  return source.replace(match,[
    '    '+roseglass.toString(),
    '    '+northlight.toString(),
    "    if(theme==='roseglass')roseglass(t,pulse);",
    "    else if(theme==='northlight')northlight(t,pulse);",
    "    else if(theme==='herring'||theme==='tide'){"
  ].join('\n'));
}

// Run only in the active, in-view, unpaused canvas. A tap sends petals
// outward from the chosen point or bends the veil of light over that point.
function roseglass(t,pulse){
  for(let i=0;i<13;i++){
    const a=i*2.39996;
    const k=(t*(.042+.004*(i%5))+i*.183)%1;
    const wind=unit*(.035*Math.sin(a+t*.8)+.1*k);
    const driftX=w*(.34+.62*((i*.618)%1))+wind;
    const dx=x0+Math.cos(a)*unit*(1-pulse)*.85;
    const dy=y0+Math.sin(a)*unit*(1-pulse)*.48;
    const r=unit*(.005+.002*(i%4))+.7;
    g.save();
    g.translate(driftX+(dx-driftX)*pulse,k*h+(dy-k*h)*pulse);
    g.rotate(a+t*.96);
    g.scale(r,r*(.24+.76*Math.abs(Math.sin(t*1.4+a))));
    g.globalAlpha=(.4+.25*pulse)*Math.sin(k*Math.PI);
    g.fillStyle=i%3===1?'#ff6386':i%3===2?'#ffb296':'#f24e68';
    g.beginPath();g.moveTo(-1,.06);
    g.bezierCurveTo(-.78,-1.3,.14,-1.4,.38,-.71);
    g.bezierCurveTo(1.49,-.82,1.21,.64,-1,.06);
    g.fill();g.restore();
  }
}
function northlight(t,pulse){
  for(let i=0;i<3;i++){
    const y=h*(.17+i*.048+.04*Math.sin(t*.37+i));
    const high=y+(y0-y)*pulse*.48;
    const centerX=w*.68+(x0-w*.68)*pulse*.66;
    const veil=g.createLinearGradient(0,high-unit*.13,0,high+unit*.24);
    veil.addColorStop(0,'rgba(85,129,255,0)');
    veil.addColorStop(.43,i%2?'rgba(190,126,255,.22)':'rgba(66,255,218,.2)');
    veil.addColorStop(1,'rgba(59,238,216,0)');
    g.globalAlpha=.3+pulse*.4;g.fillStyle=veil;
    g.beginPath();g.moveTo(.25*w,-.06*h);
    g.bezierCurveTo(w*.42,y+h*.25,centerX-unit*.13,high-unit*.10,centerX,high);
    g.bezierCurveTo(centerX+unit*.24,high+unit*.18,w*.88,y,w*1.02,.06*h);
    g.lineTo(w*1.02,-.02*h);
    g.bezierCurveTo(w*.86,y-unit*.13,centerX,high-unit*.22,.25*w,-.06*h);
    g.fill();
  }
}
