/* VEXEL Serang dan Bertahan — mesin arena mandiri.
 * Tidak mengakses sesi, endpoint, atau state room secara langsung.
 * Semua data dan aksi masuk melalui dependency injection dari controller.
 */
(function(global){
  "use strict";
  function createAttackGame(deps){
    const $=deps.$,getState=deps.getState,getView=deps.getView,setView=deps.setView,onAction=deps.onAction;
    const SIZE=1400;
    function points(players){return players.map((p,i)=>{const a=-Math.PI/2+i*Math.PI*2/Math.max(1,players.length);return{x:700+Math.cos(a)*340,y:700+Math.sin(a)*340};});}
    function draw(){
      const canvas=$("attackField"),state=getState(),view=getView();
      if(!canvas||!state)return;
      const ctx=canvas.getContext("2d"),r=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);if(!r.width||!r.height)return;
      if(canvas.width!==Math.round(r.width*dpr)||canvas.height!==Math.round(r.height*dpr)){canvas.width=Math.round(r.width*dpr);canvas.height=Math.round(r.height*dpr);}
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,r.width,r.height);ctx.fillStyle="#28543b";ctx.fillRect(0,0,r.width,r.height);
      const fit=Math.min(r.width/SIZE,r.height/SIZE),sc=fit*view.zoom,ox=(r.width-SIZE*sc)/2+view.panX,oy=(r.height-SIZE*sc)/2+view.panY;
      ctx.save();ctx.translate(ox,oy);ctx.scale(sc,sc);ctx.fillStyle="#78b94f";ctx.fillRect(0,0,SIZE,SIZE);
      for(let y=0;y<SIZE;y+=70)for(let x=0;x<SIZE;x+=70){ctx.fillStyle=((x/70+y/70)%2)?"#ffffff08":"#16451b08";ctx.fillRect(x,y,70,70);}
      for(let i=0;i<190;i++){let x=(i*197+83)%SIZE,y=(i*311+47)%SIZE;ctx.strokeStyle="#e2f5a02c";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-5,y-10);ctx.moveTo(x,y);ctx.lineTo(x+5,y-8);ctx.stroke();}
      ctx.strokeStyle="#f4f3d7";ctx.lineWidth=12;ctx.strokeRect(35,35,1330,1330);ctx.setLineDash([15,14]);ctx.lineWidth=4;ctx.strokeStyle="#eff7dc99";ctx.beginPath();ctx.arc(700,700,405,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      ctx.beginPath();ctx.arc(700,700,125,0,Math.PI*2);ctx.fillStyle="#a9d96a55";ctx.fill();ctx.strokeStyle="#f3f6d4aa";ctx.lineWidth=4;ctx.stroke();
      const pts=points(state.players),cols=["#4389f5","#ed6868","#e9ad42","#9b79ed","#39b98d","#e47ac1","#57b8c9","#df8b48","#6d91ec","#d5bd48","#5fb477","#bd7ce2"];
      pts.forEach((p,i)=>{const player=state.players[i],me=String(player.id)===String(state.viewerId),shield=Number((state.shields||[]).find(x=>String(x.playerId)===String(player.id))?.shields||0);
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(p.y-700,p.x-700)+Math.PI/2);ctx.fillStyle="#16351f55";ctx.beginPath();ctx.ellipse(0,20,37,13,0,0,Math.PI*2);ctx.fill();
        ctx.beginPath();ctx.roundRect(-19,-5,38,43,13);ctx.fillStyle=cols[i%cols.length];ctx.fill();ctx.strokeStyle=me?"#fff36b":"#fff";ctx.lineWidth=me?5:2;ctx.stroke();
        ctx.beginPath();ctx.arc(0,-13,17,0,Math.PI*2);ctx.fillStyle="#f5c99d";ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="#26364b";ctx.beginPath();ctx.arc(0,-17,15,Math.PI,Math.PI*2);ctx.fill();
        ctx.fillStyle="#fff";ctx.font="bold 17px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(i+1),0,15);if(shield){ctx.strokeStyle="#65d8ff";ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,4,34,0,Math.PI*2);ctx.stroke();}ctx.restore();
        const name=String(player.name||"Pemain")+(me?" • KAMU":"");ctx.font="bold 18px system-ui";ctx.textAlign="center";ctx.textBaseline="middle";const tw=ctx.measureText(name).width;
        ctx.beginPath();ctx.roundRect(p.x-tw/2-12,p.y+39,tw+24,32,10);ctx.fillStyle=me?"#164e63":"#142536e8";ctx.fill();ctx.strokeStyle="#ffffff66";ctx.stroke();ctx.fillStyle="#fff";ctx.fillText(name,p.x,p.y+55);
        ctx.font="bold 14px system-ui";ctx.fillText("⭐ "+Number(player.score||0),p.x,p.y+83);
      });
      const animation=deps.getAnimation();
      if(animation){const elapsed=performance.now()-animation.startedAt,progress=Math.min(1,elapsed/720),from=animation.from,to=animation.to;if(from&&to){
        const x=from.x+(to.x-from.x)*progress,y=from.y+(to.y-from.y)*progress-Math.sin(progress*Math.PI)*105;
        ctx.save();ctx.globalAlpha=1-progress*.55;ctx.strokeStyle=animation.blocked?"#7ce7ff":"#fff06a";ctx.lineWidth=13;ctx.lineCap="round";ctx.shadowColor=ctx.strokeStyle;ctx.shadowBlur=24;ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(x,y);ctx.stroke();
        ctx.fillStyle=animation.blocked?"#8eeaff":"#fff18a";ctx.beginPath();ctx.arc(x,y,13+Math.sin(progress*Math.PI)*9,0,Math.PI*2);ctx.fill();
        if(progress>.72){const burst=(progress-.72)/.28;for(let i=0;i<10;i++){const a=i*Math.PI/5;ctx.globalAlpha=(1-burst)*.9;ctx.beginPath();ctx.arc(to.x+Math.cos(a)*burst*58,to.y+Math.sin(a)*burst*58,5*(1-burst)+1,0,Math.PI*2);ctx.fill();}}
        ctx.restore();
      }}
      ctx.restore();ctx.fillStyle="#ffffffd9";ctx.font="bold 11px system-ui";ctx.textAlign="left";ctx.fillText(Math.round(view.zoom*100)+"%",10,r.height-10);
    }
    function attachGestures(board){
      const active=new Map();let drag=null,pinch=null,moved=false;
      const clampPan=()=>{const r=board.getBoundingClientRect(),view=getView(),fit=Math.min(r.width/SIZE,r.height/SIZE),extra=Math.max(0,SIZE*fit*view.zoom-r.width)/2,extraY=Math.max(0,SIZE*fit*view.zoom-r.height)/2;
        if(view.zoom<=1.001){view.panX=0;view.panY=0;}else{view.panX=Math.max(-extra,Math.min(extra,view.panX));view.panY=Math.max(-extraY,Math.min(extraY,view.panY));}setView(view);};
      const zoomAt=(factor,x,y)=>{const r=board.getBoundingClientRect(),view=getView(),fit=Math.min(r.width/SIZE,r.height/SIZE),old=fit*view.zoom,worldX=(x-(r.width-SIZE*old)/2-view.panX)/old,worldY=(y-(r.height-SIZE*old)/2-view.panY)/old;
        view.zoom=Math.max(1,Math.min(2.2,view.zoom*factor));const next=fit*view.zoom;view.panX=x-(r.width-SIZE*next)/2-worldX*next;view.panY=y-(r.height-SIZE*next)/2-worldY*next;setView(view);clampPan();draw();};
      board.addEventListener("pointerdown",ev=>{board.setPointerCapture(ev.pointerId);active.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});if(active.size===1){const v=getView();drag={x:ev.clientX,y:ev.clientY,px:v.panX,py:v.panY};moved=false;}else if(active.size===2){const p=[...active.values()];pinch={dist:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};drag=null;}});
      board.addEventListener("pointermove",ev=>{if(!active.has(ev.pointerId))return;active.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
        if(active.size===2&&pinch){const p=[...active.values()],dist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y),r=board.getBoundingClientRect();zoomAt(dist/Math.max(1,pinch.dist),(p[0].x+p[1].x)/2-r.left,(p[0].y+p[1].y)/2-r.top);pinch={dist};moved=true;}
        else if(active.size===1&&drag&&getView().zoom>1.001){const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5)moved=true;if(moved){const v=getView();v.panX=drag.px+dx;v.panY=drag.py+dy;setView(v);clampPan();draw();}}});
      const finish=ev=>{active.delete(ev.pointerId);if(active.size<2)pinch=null;if(active.size===1){const p=[...active.values()][0],v=getView();drag={x:p.x,y:p.y,px:v.panX,py:v.panY};}else drag=null;
        if(active.size===0){const wasClick=!moved;drag=null;moved=false;const state=getState();if(wasClick&&state?.canUse){const r=board.getBoundingClientRect(),v=getView(),fit=Math.min(r.width/SIZE,r.height/SIZE),sc=fit*v.zoom,ox=(r.width-SIZE*sc)/2+v.panX,oy=(r.height-SIZE*sc)/2+v.panY,x=(ev.clientX-r.left-ox)/sc,y=(ev.clientY-r.top-oy)/sc,pts=points(state.players);let best=-1,dist=1e9;pts.forEach((p,i)=>{const d=Math.hypot(p.x-x,p.y-y);if(d<dist){dist=d;best=i;}});if(best>=0&&dist<115){const id=state.players[best].id;onAction(String(id)===String(state.viewerId)?"defend":"attack",state.milestone,String(id)===String(state.viewerId)?"":id);}}}};
      board.addEventListener("pointerup",finish);board.addEventListener("pointercancel",finish);board.addEventListener("wheel",ev=>{ev.preventDefault();const r=board.getBoundingClientRect();zoomAt(ev.deltaY<0?1.12:.89,ev.clientX-r.left,ev.clientY-r.top);},{passive:false});clampPan();
    }
    return {draw,points,attachGestures,resetView(){setView({zoom:1,panX:0,panY:0});}};
  }
  global.VexelAttackGame={createAttackGame};
})(window);
