  // Reuse the stage, clock, visibility gate and pause switch. Only the current
  // destination animates. No canvas reads, media autoplay or remote sprites.
  function nightSky(t,pulse) {
    const right=stage===hero ? .80:.72;
    const center=[w*right,h*.46];
    const dir=tapX>w*.55?-1:1;
    const x0=pulse?tapX:center[0],y0=pulse?tapY:center[1];
    const unit=Math.min(w,h,520);
    g.save();
    g.lineWidth=1;
    g.fillStyle=g.strokeStyle=ink;
    if(theme==='herring'||theme==='tide'){
      // A shoal follows the red thread, or a sequence of breaking crests.
      const fish=theme==='herring';
      for(let i=0;i<3;i++){
        const u=t*.75+i*1.68;
        const left=fish?x0+(pulse?dir*sinceTap*70:Math.sin(u*.46)*unit*.27):0;
        const top=fish?y0+unit*(i-1)*.072+8*Math.sin(u):h*(.72+i*.08);
        const length=fish?Math.min(160,unit*.61):w;
        const sign=fish?(pulse?-dir:-1):1;
        g.globalAlpha=fish ? .31+pulse*.44:.14+pulse*.17;
        g.beginPath();
        for(let j=0;j<=48;j++) {
          const v=j/48;
          const y=top+Math.sin(u-9*v)*v*unit*.038+Math.cos(v*18-u*.7)*3;
          g.lineTo(left+v*sign*length,y);
        }
        g.stroke();
        if(fish) {
          g.save();g.translate(left,top+3);g.scale(-sign,1);g.rotate(Math.sin(u)*.25);
          const s=(1+pulse)*unit/380;
          g.scale(s,s);g.beginPath();g.ellipse(0,0,8,2.6,0,0,tau);
          g.moveTo(-6,0);g.lineTo(-12,-4);g.lineTo(-12,4);g.closePath();g.fill();g.restore();
        }
      }
    } else if(theme==='orbit'||theme==='king'||theme==='gilgamesh'){
      // The royal astrolabe. A tap moves its orbital centre.
      g.translate(x0,y0);
      for(let i=0;i<3;i++){
        const radius=unit*(.15+i*.11)*(1+pulse*.41);
        const a=t*(i%2?-.27:.19)+i*2;
        g.save();g.rotate(i*.7-.66+t*.015);
        g.globalAlpha=.1+.23*pulse;
        g.beginPath();g.ellipse(0,0,radius,radius*.54,0,0,tau);g.stroke();
        g.translate(Math.cos(a)*radius,Math.sin(a)*radius*.54);
        g.globalAlpha=.6;g.rotate(a);
        g.fillRect(-2,-2,4,4);
        g.restore();
      }
    } else if(theme==='cipher'||theme==='arcade'||theme==='punk'){
      // Stepped signal paths are anchored to the nearest touch.
      g.lineWidth=theme==='arcade'?2:1;
      for(let i=0;i<6;i++){
        const k=(t*.28+i*.17)%1;
        g.globalAlpha=(.15+.34*pulse)*Math.sin(k*Math.PI);
        const x=x0+(((i*73)%170)-87)*unit/210;
        const y=y0+unit*(k-.5)*.9;
        const endX=x+(i%2?-1:1)*Math.round(unit*.053);
        g.beginPath();g.moveTo(x,y);g.lineTo(endX,y);g.lineTo(endX,y+16);
        if(theme!=='arcade')g.lineTo(endX+9,y+25);
        g.stroke();g.fillRect(x-2,y-2,4,4);
      }
    } else if(theme==='rail') {
      const span=(t*.098)%1;
      const lampX=w*(1.12-span*1.29);
      glow(lampX,h*.50,unit*.19,'#ffb556',.16+.12*pulse);
      glow(lampX+unit*.22,h*.50,unit*.06,'#ffddaa',.32);
      g.globalAlpha=.17;
      g.fillRect(lampX,h*.50,w*.17,1);
    } else if (theme==='enkidu'||theme==='hunter'||theme==='dream'){
      const forest=theme==='enkidu';
      for(let i=0;i<7;i++){
        const k=(t*.095+i*.19)%1;
        const x=(.52+(.52*k))*w+Math.sin(t+i)*18;
        const y=(.36+Math.sin(i*2+t*.64)*.32)*h;
        g.globalAlpha=Math.sin(Math.PI*k)*(.55+.3*pulse);
        g.save();g.translate(x,y);g.rotate(2*k+i+Math.sin(t));
        if(forest){
          for(let j=0;j<5;j++){g.rotate(tau/5);g.beginPath();g.ellipse(3,0,3,1.45,0,0,tau);g.fill()}
        } else {
          g.beginPath();g.moveTo(-9,0);g.quadraticCurveTo(1,-6,9,0);
          g.quadraticCurveTo(4,4,-9,0);g.fill();
          g.beginPath();g.moveTo(-11,1);g.lineTo(5,0);g.stroke();
        }
        g.restore();
      }
    }
    g.restore();
  }
