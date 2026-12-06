// Runtime mandiri Balapan Siput. Komunikasi room dan jawaban tetap ditangani engine bersama.
export function createSiputGame({root,getSession,getRaceLocalState,escapeText}){
  let zoom=1,lastStructureKey="",elapsedTimer=null;
  const elapsedClock=createSiputElapsedClock({getSession,getNode:()=>root?.querySelector("#raceElapsed"),getTimer:()=>elapsedTimer,setTimer:value=>{elapsedTimer=value;}});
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
    elapsedClock.stop();
    if(root){root.style.display="none";lastStructureKey="";}
  }
  function render(data){
    const players=(data.players||[]).filter(p=>p.role==="player"),total=Math.max(1,Number(data.questionCount||0));
    if(!root)return;
    if(data.room?.gameMode!=="race"){hide();return;}
    elapsedClock.update(data.room);
    const structureKey=JSON.stringify([data.room?.status,total,players.map(p=>p.name)]);
    root.style.display="block";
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
      const finished=answered>=total,won=finished&&correct===total;
      const pct=won?100:Math.min(87,(correct/total)*87);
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


// Pengelola jam balapan dipisah dari halaman room.
export function createSiputElapsedClock({getSession,getNode,getTimer,setTimer}){
  function update(room){
    const status=String(room?.status||"waiting"),code=String(room?.code||getSession()?.code||"");
    const key="vexelQuizRaceStartedAt:"+code,display=getNode();
    if(status==="waiting"){
      if(getTimer())clearInterval(getTimer());
      setTimer(null);
      try{sessionStorage.removeItem(key);sessionStorage.removeItem("vexelQuizRaceFinishedAt:"+code);}catch(_){}
      if(display)display.textContent="⏱ 00:00";
      return;
    }
    if(!code)return;
    const finishedKey="vexelQuizRaceFinishedAt:"+code;
    let finishedAt=0;try{finishedAt=Number(sessionStorage.getItem(finishedKey)||0);}catch(_){}
    let startedAt=0;try{startedAt=Number(sessionStorage.getItem(key)||0);}catch(_){}
    if(!startedAt){startedAt=Date.now();try{sessionStorage.setItem(key,String(startedAt));}catch(_){}}
    const tick=()=>{
      const elapsed=Math.max(0,Date.now()-startedAt);
      const minutes=Math.floor(elapsed/60000),seconds=Math.floor((elapsed%60000)/1000);
      const node=getNode();if(node)node.textContent="⏱ "+String(minutes).padStart(2,"0")+":"+String(seconds).padStart(2,"0");
    };
    if(finishedAt){
      const elapsed=Math.max(0,finishedAt-startedAt),minutes=Math.floor(elapsed/60000),seconds=Math.floor((elapsed%60000)/1000);
      if(display)display.textContent="⏱ "+String(minutes).padStart(2,"0")+":"+String(seconds).padStart(2,"0");
      if(getTimer())clearInterval(getTimer());setTimer(null);return;
    }
    tick();
    if(status==="completed"){if(getTimer())clearInterval(getTimer());setTimer(null);}
    else if(!getTimer())setTimer(setInterval(tick,1000));
  }
  return Object.freeze({update,stop(){if(getTimer())clearInterval(getTimer());setTimer(null);}});
}


// Penanganan jawaban khusus Balapan Siput. Ketergantungan UI/server diinjeksi dari halaman room.
export function createSiputAnswerHandler({
  getSession,getRoomData,getRoomQuestionCacheKey,getRaceLocalState,saveRaceLocalState,
  saveSession,api,playAnswerSound,playWrongAnswerSound,playConfiguredAnswerSound,renderTrack,renderLiveQuestion,
  renderRoom,setResult,getQuestionInputs,syncAnswers,setSubmitting
}){
  async function submit(selected){
    let localRaceAnswer=null;
    setSubmitting(true);
    getQuestionInputs().forEach(input=>input.disabled=true);
    try{
      const session=getSession(),room=getRoomData();
      const cached=JSON.parse(sessionStorage.getItem(getRoomQuestionCacheKey())||"null");
      const local=getRaceLocalState(String(session.code||""),Number(room?.questionCount||0),Number(room?.myProgress||0));
      const q=Array.isArray(cached)?cached[local.progress]:null;
      if(!q||q.correct===null||q.correct===undefined||!Array.isArray(q.options)||!Number.isInteger(Number(q.correct))||Number(q.correct)<0||Number(q.correct)>=q.options.length)throw new Error("Soal balapan belum siap. Muat ulang room.");
      const selectedAnswer=Number(selected.value),isCorrect=selectedAnswer===Number(q.correct);
      localRaceAnswer={isCorrect,index:local.progress,previousCorrectCount:local.correctCount};
      local.pendingAnswers.push({index:local.progress,answer:selectedAnswer});
      local.progress=Math.min(Number(room?.questionCount||cached.length),local.progress+1);
      if(isCorrect)local.correctCount++;
      const total=Number(room?.questionCount||cached.length);
      session.currentAnswer=null;session.currentQuestionIndex=local.progress;
      if(playConfiguredAnswerSound)await playConfiguredAnswerSound(isCorrect);else if(isCorrect)playAnswerSound();else playWrongAnswerSound();
      const chosen=selected.closest(".option");
      if(chosen){chosen.classList.remove("selected");chosen.classList.add(isCorrect?"answer-correct":"answer-wrong");}
      setResult(local.progress>=total?"🏁 Balapan selesai! Mengirim seluruh jawaban untuk verifikasi server...":"",local.progress>=total?"message show ok":"message");
      saveRaceLocalState();saveSession(session);
      renderTrack(room);
      // Kirim setiap jawaban segera agar progres siput peserta lain ikut diperbarui realtime.
      // Jika koneksi gagal, antrean tetap tersimpan dan retry berkala akan mengirimkannya lagi.
      if(local.progress<total)syncAnswers(false).catch(error=>console.warn("[VEXEL SIPUT] Sinkronisasi progres tertunda; akan dicoba lagi.",error));
      if(local.progress<total){
        const next=cached[local.progress];
        if(next)setTimeout(()=>renderLiveQuestion(next,local.progress,total),280);
        else setResult("Soal berikutnya belum tersedia di cache. Memuat ulang paket soal...");
      }
      if(local.progress>=total){
        try{
          const result=await syncAnswers(true);

        }catch(error){
          setResult("Balapan selesai di perangkat. Sinkronisasi menunggu koneksi dan akan dicoba otomatis.","message show error");
        }
      }
    }catch(error){
      if(!localRaceAnswer&&/Soal balapan belum siap/.test(error.message||"")){
        try{
          sessionStorage.removeItem(getRoomQuestionCacheKey());
          setResult("Mengunduh ulang semua soal dan kunci jawaban...","message show");
          const session=getSession();
          const fresh=await api("/quiz/room?code="+encodeURIComponent(session.code)+"&includeQuestionCache=1",{auth:true});
          const pack=fresh.cachedQuestions,expected=Number(fresh.questionCount||0);
          const complete=Array.isArray(pack)&&expected>0&&pack.length===expected&&pack.every(item=>item&&typeof item.question==="string"&&Array.isArray(item.options)&&item.options.length>=2&&item.correct!==null&&item.correct!==undefined&&Number.isInteger(Number(item.correct))&&Number(item.correct)>=0&&Number(item.correct)<item.options.length);
          if(!complete)throw new Error("Server belum mengirim paket soal lengkap beserta kunci jawaban. Minta guru periksa paket soal.");
          sessionStorage.setItem(getRoomQuestionCacheKey(),JSON.stringify(pack));
          renderRoom(fresh);
        }catch(reloadError){
          setResult(reloadError.message||"Paket soal gagal diunduh. Periksa koneksi lalu coba lagi.","message show error");
        }
        getQuestionInputs().forEach(input=>input.disabled=false);
      }else{
        if(!localRaceAnswer)setResult(error.message);
        setResult(localRaceAnswer?"":error.message,"message show error");
        getQuestionInputs().forEach(input=>input.disabled=false);
      }
    }finally{setSubmitting(false);}
  }
  return Object.freeze({submit});
}
