// Integrasi Balapan Siput dengan room VEXEL QUIZ.
// Seluruh komponen khusus game dirakit di folder game; room hanya menyediakan layanan umum.
import { createSiputRaceController } from "./race-controller.js";
import { createSiputGame, createSiputAnswerHandler } from "./game.js";

export function createSiputRoomBridge({
  $,getSession,saveSession,api,getRoomData,isRaceRoom,renderTrack,finishQuiz,refreshRoom,
  escapeText,renderLiveQuestion,renderRoom,playAnswerSound,playWrongAnswerSound,
  getQuestionInputs,setSubmitting,getQuestionCacheKey
}){
  let saveProgressTimer=null,saveProgress=0,game=null,answerHandler=null;
  const paintProgress=()=>{
    $("liveQuizResult").innerHTML='<div style="padding:14px;border:1px solid #8bdbbd;border-radius:16px;background:linear-gradient(135deg,#effff7,#f0f7ff);color:#174b3b;text-align:center"><div style="font-size:30px">🐌💨</div><strong>Siput sedang mengirim hasil...</strong><div style="height:13px;margin:12px 0 6px;background:#d7e9e2;border-radius:99px;overflow:hidden"><div style="height:100%;width:'+saveProgress+'%;background:linear-gradient(90deg,#48c78e,#72c9f4);border-radius:99px;transition:width .35s"></div></div><strong>'+saveProgress+'%</strong><div style="font-size:12px;margin-top:5px">Tunggu sebentar, hasilmu sedang diamankan server 🏁</div></div>';
    $("liveQuizResult").className="message show";
  };
  function showSaveProgress(){
    if(saveProgressTimer)return;
    saveProgress=0;paintProgress();
    saveProgressTimer=setInterval(()=>{saveProgress=Math.min(90,saveProgress+Math.max(1,Math.ceil((90-saveProgress)/12)));paintProgress();},450);
  }
  function pauseSaveProgress(){
    if(saveProgressTimer){clearInterval(saveProgressTimer);saveProgressTimer=null;}
    $("liveQuizResult").innerHTML='<div style="padding:14px;border:1px solid #f0d49a;border-radius:16px;background:#fffaf0;color:#76551b;text-align:center"><div style="font-size:28px">🐌📶</div><strong>Menunggu koneksi server...</strong><div style="height:13px;margin:12px 0 6px;background:#eee4cf;border-radius:99px;overflow:hidden"><div style="height:100%;width:'+saveProgress+'%;background:#e8b65d;border-radius:99px"></div></div><strong>'+saveProgress+'%</strong><div style="font-size:12px;margin-top:5px">Jawaban tetap tersimpan di perangkat dan akan dicoba kirim lagi.</div></div>';
    $("liveQuizResult").className="message show";
  }
  function confirmSaveProgress(){
    if(saveProgressTimer){clearInterval(saveProgressTimer);saveProgressTimer=null;}
    saveProgress=100;
    $("liveQuizResult").innerHTML='<div style="padding:14px;border:1px solid #8bdbbd;border-radius:16px;background:#effff7;color:#174b3b;text-align:center"><div style="font-size:34px">🐌🎉</div><strong>100% • Berhasil!</strong><div style="margin-top:5px">Hasilmu sudah diterima dan disimpan server.</div></div>';
    $("liveQuizResult").className="message show ok";
  }
  const race=createSiputRaceController({getSession,saveSession,api,getRoomData,isRaceRoom,renderTrack,finishQuiz,refreshRoom,onSyncStarted:showSaveProgress,onServerConfirmed:confirmSaveProgress,onSyncFailed:pauseSaveProgress});
  const gameReady=import("./game.js").then(({createSiputGame})=>{
    game=createSiputGame({root:$("raceTrack"),getSession,getRaceLocalState:()=>race.state,escapeText});
    const data=getRoomData();if(data?.room?.gameMode==="race")game.render(data);
    return game;
  }).catch(error=>{console.error("Gagal memuat game Balapan Siput:",error);return null;});
  function renderGame(data){if(game){game.render(data);return;}gameReady.then(instance=>{if(instance&&getRoomData()===data)instance.render(data);});}
  function hideGame(){game?.hide();gameReady.then(instance=>instance?.hide());}
  const answerReady=Promise.resolve().then(()=>{
    answerHandler=createSiputAnswerHandler({getSession,getRoomData,getRoomQuestionCacheKey:getQuestionCacheKey,getRaceLocalState:(code,total,progress)=>race.getState(code,total,progress),saveRaceLocalState:()=>race.saveState(),saveSession,api,playAnswerSound,playWrongAnswerSound,renderTrack:data=>{const latest=getRoomData();if(latest)requestAnimationFrame(()=>renderTrack(latest));},renderLiveQuestion,renderRoom,setResult:(message,kind="message")=>{$("liveQuizResult").textContent=message;$("liveQuizResult").className=kind;},getQuestionInputs,syncAnswers:force=>race.syncAnswers(force),setSubmitting});
    return answerHandler;
  });
  function isRaceData(data){
    return data?.room?.gameMode==="race"||data?.gameMode==="race";
  }
  function startSync(){
    if(getSession()?.role==="player"&&isRaceRoom())race.scheduleSync();
  }
  function resultGrade(data,fallback){
    if(data?.room?.gameMode!=="race")return fallback;
    const mine=(data.players||[]).find(player=>String(player.id)===String(data.viewerPlayerId));
    const total=Math.max(1,Number(data.questionCount||0));
    const correct=Number(mine?.correctCount);
    return Number.isFinite(correct)?Math.round(correct*100/total):Number(data.myScore??0);
  }
  function clearRaceCache(code){
    try{sessionStorage.removeItem(race.cacheKey(String(code||"")));}catch(_){}
  }
  function prepareRaceQuestion(data){
    const total=Number(data?.questionCount||0);
    const fallbackIndex=Number(data?.myProgress||0);
    const local=race.getState(String(getSession()?.code||""),total,fallbackIndex);
    let question=data?.questions?.[0]||null;
    try{
      const cached=JSON.parse(sessionStorage.getItem(getQuestionCacheKey())||"null");
      if(Array.isArray(cached)&&cached[local.progress])question=cached[local.progress];
    }catch(_){}
    const waitingForSync=local.progress>=total;
    if(waitingForSync&&local.pendingAnswers.length){
      setTimeout(()=>race.syncAnswers(true).catch(()=>{}),0);
    }
    return Object.freeze({index:local.progress,total,question,waitingForSync});
  }
  async function submitAnswer(selected){await answerReady;return answerHandler.submit(selected);}
  return Object.freeze({gameReady,renderGame,hideGame,submitAnswer,prepareRaceQuestion,isRaceData,startSync,resultGrade,clearRaceCache,stopSync:()=>race.stopSync(),scheduleSync:()=>race.scheduleSync(),syncAnswers:force=>race.syncAnswers(force),resetRace:()=>race.reset(),getRaceState:(code,total,progress)=>race.getState(code,total,progress),raceCacheKey:code=>race.cacheKey(code)});
}
