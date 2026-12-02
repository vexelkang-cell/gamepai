// Runtime mandiri Balapan Siput. Komunikasi room dan jawaban tetap ditangani engine bersama.
export function createSiputGame({root,getSession,getRaceLocalState,updateElapsedClock,escapeText}){
  let zoom=1,lastStructureKey="";
  function animateSnail(runner,targetX,targetY){
    if(!runner)return;
    if(runner._raceFrame)cancelAnimationFrame(runner._raceFrame);
    const fromX=Number.isFinite(runner._raceX)?runner._raceX:targetX;
    const fromY=Number.isFinite(runner._raceY)?runner._raceY:targetY;
    const distanceX=targetX-fromX,distanceY=targetY-fromY;
    if(Math.abs(distanceX)<0.5&&Math.abs(distanceY)<0.5){
      runner._raceX=targetX;runner._raceY=targetY;
      runner.style.transform="translate3d("+targetX+"px,"+targetY+"px,0)";
      return;
    }
    const startedAt=performance.now(),duration=650;
    const ease=t=>1-Math.pow(1-t,3);
    function step(now){
      const progress=Math.min(1,(now-startedAt)/duration),e=ease(progress);
      const x=fromX+distanceX*e,y=fromY+distanceY*e;
      runner._raceX=x;runner._raceY=y;
      runner.style.transform="translate3d("+x+"px,"+y+"px,0)";
      if(progress<1)runner._raceFrame=requestAnimationFrame(step);
      else{runner._raceX=targetX;runner._raceY=targetY;runner._raceFrame=0;}
    }
    runner._raceFrame=requestAnimationFrame(step);
  }
  function hide(){
    if(root){root.style.display="none";lastStructureKey="";}
  }
  function render(data){
    const players=(data.players||[]).filter(p=>p.role==="player"),total=Math.max(1,Number(data.questionCount||0));
    if(!root)return;
    if(data.room?.gameMode!=="race"){hide();return;}
    const structureKey=JSON.stringify([data.room?.status,total,players.map(p=>p.name)]);
    root.style.display="block";
    updateElapsedClock(data.room);
    const oldView=root.querySelector(".race-viewport"),oldScroll=oldView?oldView.scrollLeft:0;
    if(structureKey!==lastStructureKey){
      lastStructureKey=structureKey;
      const runners=players.map((p,i)=>'<div class="race-runner" data-race-index="'+i+'" aria-label="'+escapeText(p.name)+'"><img class="race-runner-face" src="/vexel-quiz/assets/snail-racer.svg" alt="Siput peserta" draggable="false"><span class="race-runner-name"></span></div>').join("");
      root.innerHTML='<div class="race-sky"><span class="race-sun" aria-hidden="true"></span><span class="race-moon" aria-hidden="true"></span><strong>🐌 BALAPAN SIPUT VEXEL QUIZ</strong><span class="race-elapsed" id="raceElapsed">⏱ 00:00</span></div><div class="race-viewport" id="raceViewport"><div class="race-world" id="raceWorld"><div class="race-track"><div class="race-single-lane">'+(runners||'<div class="race-empty">Menunggu pelari bergabung...</div>')+'</div><div class="race-finish" aria-label="Garis finis"></div></div></div></div><div class="race-bottom">🏁 GARIS FINIS • Semua siput berlomba di satu lintasan!</div>';
      const world=root.querySelector("#raceWorld"),view=root.querySelector("#raceViewport");
      world.style.width=(2400*zoom)+"px";world.style.minWidth=(2400*zoom)+"px";
      view.scrollLeft=oldScroll;
    }
    const view=root.querySelector("#raceViewport"),trackWidth=2400*zoom,maxX=trackWidth-155;
    let myRunnerX=null;
    const session=getSession(),raceLocalState=getRaceLocalState();
    players.forEach((p,i)=>{
      const runner=root.querySelector('.race-runner[data-race-index="'+i+'"]');
      if(!runner)return;
      let answered=Math.min(total,Number(p.answeredCount||0)),correct=Math.min(total,Number(p.correctCount||0));
      const me=String(p.name||"")===String(session?.name||"");
      if(me&&raceLocalState.code===String(session?.code||"")){
        answered=Math.max(answered,Math.min(total,raceLocalState.progress));
        correct=Math.max(correct,Math.min(total,raceLocalState.correctCount));
      }
      // Siput maju untuk setiap soal yang dijawab, bukan hanya jawaban benar.
      // Jawaban benar tetap dihitung terpisah untuk nilai ujian di server.
      const finished=answered>=total;
      const pct=finished?100:Math.min(87,(answered/total)*87);
      const targetX=Math.max(0,Math.min(maxX,(pct/100)*maxX));
      runner.classList.toggle("is-me",me);
      runner.style.zIndex=String(10+i);
      runner.querySelector(".race-runner-name").textContent=(me?"⭐ ":"")+p.name+(me?" • KAMU":"");
      const laneY=Math.sin((pct/100)*Math.PI*6+i*1.35)*13;
      animateSnail(runner,targetX,laneY);
      if(me)myRunnerX=targetX;
    });
    // Kamera mengikuti pemain secara lokal; tidak ada request tambahan ke server.
    if(view&&myRunnerX!==null){
      const left=view.scrollLeft,right=left+view.clientWidth;
      if(myRunnerX>right-view.clientWidth*.28||myRunnerX<left+view.clientWidth*.12){
        const nextLeft=Math.max(0,Math.min(trackWidth-view.clientWidth,myRunnerX-view.clientWidth*.55));
        if(Math.abs(nextLeft-left)>24)view.scrollTo({left:nextLeft,behavior:"smooth"});
      }
    }
  }
  return Object.freeze({render,hide});
}
