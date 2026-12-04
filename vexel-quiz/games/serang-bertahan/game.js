/* VEXEL Serang dan Bertahan — mesin arena mandiri.
 * Tidak mengakses sesi, endpoint, atau state room secara langsung.
 * Semua data dan aksi masuk melalui dependency injection dari controller.
 */
(function(global){
  "use strict";
  function createAttackGame(deps){
    const $=deps.$,getState=deps.getState,getView=deps.getView,setView=deps.setView,onAction=deps.onAction,getAssets=deps.getAssets||(()=>null);
    const W=1400,H=788;
    const EMO=["😎","🤠","😁","🥳","😜","🤓","😇","🥸","😈","🤩","😴","🤖","👻","👽","🐵","🐱","🐶","🦊","🐼","🐯"];
    let zoomControls={zoomIn(){},zoomOut(){},focusViewer(){}};
    function points(players){
      const slots=[{x:430,y:350},{x:700,y:455},{x:1015,y:345},{x:320,y:610},{x:1110,y:610},{x:560,y:250},{x:850,y:250},{x:180,y:455},{x:1220,y:455}];
      return players.map((p,i)=>slots[i]||{x:700+Math.cos(-Math.PI/2+i*Math.PI*2/players.length)*430,y:430+Math.sin(-Math.PI/2+i*Math.PI*2/players.length)*260});
    }
    function draw(){
      const canvas=$("attackField"),state=getState(),view=getView();
      if(!canvas||!state)return;
      const ctx=canvas.getContext("2d"),r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);if(!r.width||!r.height)return;
      if(canvas.width!==Math.round(r.width*dpr)||canvas.height!==Math.round(r.height*dpr)){canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);
      const fit=Math.min(r.width/W,r.height/H),sc=fit*view.zoom,ox=(r.width-W*sc)/2+view.panX,oy=(r.height-H*sc)/2+view.panY;
      ctx.save();ctx.translate(ox,oy);ctx.scale(sc,sc);
      const assets=getAssets(),animation=deps.getAnimation();
      if(assets?.arena)ctx.drawImage(assets.arena,0,0,W,H);
      const pts=points(state.players),cols=["#4389f5","#ed6868","#e9ad42","#9b79ed","#39b98d","#e47ac1","#57b8c9","#df8b48","#6d91ec","#d5bd48","#5fb477","#bd7ce2"];
      pts.forEach((p,i)=>{const player=state.players[i],me=String(player.id)===String(state.viewerId),shield=Number((state.shields||[]).find(x=>String(x.playerId)===String(player.id))?.shields||0);
        ctx.save();ctx.translate(p.x,p.y);
        if(!animation||String(animation.actorId)!==String(player.id)||!assets){
        // Karakter lingkaran ber-emoji mengikuti prototipe HTML.
        ctx.fillStyle="#16351f66";ctx.beginPath();ctx.ellipse(0,18,39,12,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=cols[i%cols.length];ctx.beginPath();ctx.arc(0,-22,39,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle=me?"#ffe36b":"#fff";ctx.lineWidth=me?6:4;ctx.stroke();
        ctx.font='58px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.fillText(EMO[i%EMO.length],0,-18);
        if(shield){ctx.strokeStyle="#65d8ff";ctx.lineWidth=8;ctx.shadowColor="#65d8ff";ctx.shadowBlur=18;ctx.beginPath();ctx.arc(0,-22,49,0,Math.PI*2);ctx.stroke();ctx.shadowBlur=0;}
        }
        ctx.restore();
        const name=String(player.name||"Pemain")+(me?" • KAMU":"");ctx.font="bold 18px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";const tw=ctx.measureText(name).width;
        ctx.beginPath();ctx.roundRect(p.x-tw/2-12,p.y+39,tw+24,32,10);ctx.fillStyle=me?"#164e63":"#142536e8";ctx.fill();ctx.strokeStyle="#ffffff66";ctx.stroke();ctx.fillStyle="#fff";ctx.fillText(name,p.x,p.y+55);
        const hp=Math.max(0,Math.min(500,Number(player.hp??500))),ko=hp<=0;
        const barX=p.x-48,barY=p.y+80,barW=96;
        ctx.beginPath();ctx.roundRect(barX,barY,barW,12,6);ctx.fillStyle="#172b3b";ctx.fill();
        if(hp>0){ctx.beginPath();ctx.roundRect(barX,barY,barW*(hp/500),12,6);ctx.fillStyle=hp<=100?"#f05252":hp<=250?"#f2b544":"#43d17a";ctx.fill();}
        ctx.font="bold 14px system-ui";ctx.textAlign="center";ctx.fillStyle="#fff";ctx.fillText("❤️ "+hp+"/500",p.x,p.y+108);
        if(ko){ctx.font="bold 24px system-ui";ctx.fillStyle="#ffdddd";ctx.fillText("💫 KO",p.x,p.y+139);}
      });
      if(animation){const elapsed=performance.now()-animation.startedAt,progress=Math.min(1,elapsed/3000),from=animation.from,to=animation.to;if(from&&to){
        const controlX=(from.x+to.x)/2+(to.y-from.y)*.16,controlY=(from.y+to.y)/2-190;
        const pointAt=t=>({x:(1-t)*(1-t)*from.x+2*(1-t)*t*controlX+t*t*to.x,y:(1-t)*(1-t)*from.y+2*(1-t)*t*controlY+t*t*to.y});
        const tip=pointAt(progress),tail=pointAt(Math.max(0,progress-.28));
        const pose=progress<.22?"ready":progress<.48?"windup":progress<.72?"slash":"recover";
        const sprite=assets?.[pose];
        if(sprite){ctx.save();ctx.globalAlpha=1;ctx.drawImage(sprite,from.x-43,from.y-56,86,100);ctx.restore();}
        ctx.save();
        ctx.globalAlpha=.58;ctx.strokeStyle="#d8e1d2";ctx.lineWidth=15;ctx.lineCap="round";ctx.shadowColor="#e8f0e5";ctx.shadowBlur=17;
        ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.quadraticCurveTo(controlX,controlY,tail.x,tail.y);ctx.stroke();
        ctx.globalAlpha=.82;ctx.strokeStyle="#fff3b0";ctx.lineWidth=5;ctx.shadowBlur=9;
        ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.quadraticCurveTo(controlX,controlY,tail.x,tail.y);ctx.stroke();
        for(let i=0;i<9;i++){const t=Math.max(0,progress-i*.035),p=pointAt(t);ctx.globalAlpha=Math.max(0,.5-i*.045);ctx.fillStyle=i%2?"#cbd5c0":"#f5f0d8";ctx.beginPath();ctx.arc(p.x,p.y,Math.max(2,8-i*.65),0,Math.PI*2);ctx.fill();}
        ctx.globalAlpha=1;ctx.fillStyle=animation.reflected?"#8eeaff":"#fff18a";ctx.beginPath();ctx.arc(tip.x,tip.y,15+Math.sin(progress*Math.PI)*7,0,Math.PI*2);ctx.fill();
        ctx.font='44px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("💣",tip.x,tip.y-9);
        if(progress>.9){const burst=(progress-.9)/.1;for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.globalAlpha=(1-burst)*.9;ctx.beginPath();ctx.arc(to.x+Math.cos(a)*burst*64,to.y+Math.sin(a)*burst*64,6*(1-burst)+1,0,Math.PI*2);ctx.fill();}}
        ctx.restore();
      }}
      ctx.restore();
    }
    function attachGestures(board){
      const active=new Map();let drag=null,pinch=null,moved=false;
      const clampPan=()=>{const r=board.getBoundingClientRect(),view=getView(),fit=Math.min(r.width/W,r.height/H),extra=Math.max(0,W*fit*view.zoom-r.width)/2,extraY=Math.max(0,H*fit*view.zoom-r.height)/2;
        if(view.zoom<=1.001){view.panX=0;view.panY=0;}else{view.panX=Math.max(-extra,Math.min(extra,view.panX));view.panY=Math.max(-extraY,Math.min(extraY,view.panY));}setView(view);};
      const zoomAt=(factor,x,y)=>{const r=board.getBoundingClientRect(),view=getView(),fit=Math.min(r.width/W,r.height/H),old=fit*view.zoom,worldX=(x-(r.width-W*old)/2-view.panX)/old,worldY=(y-(r.height-H*old)/2-view.panY)/old;
        view.zoom=Math.max(1,Math.min(2.2,view.zoom*factor));const next=fit*view.zoom;view.panX=x-(r.width-W*next)/2-worldX*next;view.panY=y-(r.height-H*next)/2-worldY*next;setView(view);clampPan();draw();};
      const zoomCenter=factor=>{const r=board.getBoundingClientRect();zoomAt(factor,r.width/2,r.height/2);};
      zoomControls={zoomIn:()=>zoomCenter(1.2),zoomOut:()=>zoomCenter(1/1.2),focusViewer:()=>{const state=getState();if(!state)return;const index=state.players.findIndex(p=>String(p.id)===String(state.viewerId));if(index<0)return;const p=points(state.players)[index],r=board.getBoundingClientRect(),view=getView(),fit=Math.min(r.width/W,r.height/H);view.zoom=Math.max(1.35,Math.min(2.2,view.zoom));const sc=fit*view.zoom;view.panX=r.width/2-(r.width-W*sc)/2-p.x*sc;view.panY=r.height/2-(r.height-H*sc)/2-p.y*sc;setView(view);clampPan();draw();}};
      board.addEventListener("pointerdown",ev=>{board.setPointerCapture(ev.pointerId);active.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});if(active.size===1){const v=getView();drag={x:ev.clientX,y:ev.clientY,px:v.panX,py:v.panY};moved=false;}else if(active.size===2){const p=[...active.values()];pinch={dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};drag=null;}});
      board.addEventListener("pointermove",ev=>{if(!active.has(ev.pointerId))return;active.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
        if(active.size===2&&pinch){const p=[...active.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),r=board.getBoundingClientRect();zoomAt(dist/Math.max(1,pinch.dist),(p[0].x+p[1].x)/2-r.left,(p[0].y+p[1].y)/2-r.top);pinch={dist};moved=true;}
        else if(active.size===1&&drag&&getView().zoom>1.001){const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)moved=true;if(moved){const v=getView();v.panX=drag.px+dx;v.panY=drag.py+dy;setView(v);clampPan();draw();}}});
      const finish=ev=>{active.delete(ev.pointerId);if(active.size<2)pinch=null;if(active.size===1){const p=[...active.values()][0],v=getView();drag={x:p.x,y:p.y,px:v.panX,py:v.panY};}else drag=null;
        if(active.size===0){const wasClick=!moved;drag=null;moved=false;const state=getState();if(wasClick&&state?.canUse&&state.aiming){const r=board.getBoundingClientRect(),v=getView(),fit=Math.min(r.width/W,r.height/H),sc=fit*v.zoom,ox=(r.width-W*sc)/2+v.panX,oy=(r.height-H*sc)/2+v.panY,x=(ev.clientX-r.left-ox)/sc,y=(ev.clientY-r.top-oy)/sc,pts=points(state.players);let best=-1,dist=1e9;pts.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.y-y);if(d<dist){dist=d;best=i;}});if(best>=0&&dist<115&&String(state.players[best].id)!==String(state.viewerId)){onAction("attack",state.milestone,String(state.players[best].id));}}}};
      board.addEventListener("pointerup",finish);board.addEventListener("pointercancel",finish);board.addEventListener("wheel",ev=>{ev.preventDefault();const r=board.getBoundingClientRect();zoomAt(ev.deltaY<0?1.12:.89,ev.clientX-r.left,ev.clientY-r.top);},{passive:false});clampPan();
    }
    return {draw,points,attachGestures,zoomIn(){zoomControls.zoomIn();},zoomOut(){zoomControls.zoomOut();},focusViewer(){zoomControls.focusViewer();},resetView(){setView({zoom:1,panX:0,panY:0});}};
  }
  global.VexelAttackGame={createAttackGame};
})(window);
