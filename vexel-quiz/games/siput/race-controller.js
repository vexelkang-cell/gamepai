// Pengelola progres dan sinkronisasi khusus Balapan Siput.
// UI room tetap menjadi host; seluruh antrean jawaban/progres balapan dikelola di folder game.
export function createSiputRaceController({getSession,saveSession,api,getRoomData,isRaceRoom,renderTrack,finishQuiz,refreshRoom,onSyncStarted=()=>{},onServerConfirmed=()=>{},onSyncFailed=()=>{}}){
  const CACHE_PREFIX="vexelQuizRaceProgress:";
  let state={code:"",progress:0,correctCount:0,pendingAnswers:[]};
  let syncBusy=false,syncTimer=null;
  const playerIdentity=()=>String(getSession()?.playerId||"unknown");
  const cacheKey=code=>CACHE_PREFIX+String(code||"")+":"+playerIdentity();
  function getState(code,total,serverProgress){
    const identity=String(code)+":"+playerIdentity();
    if(state.identity!==identity){
      state={code,identity,progress:Number(serverProgress||0),correctCount:0,pendingAnswers:[]};
      try{
        const saved=JSON.parse(sessionStorage.getItem(cacheKey(code))||"null");
        if(saved&&Number.isInteger(saved.progress)&&Number.isInteger(saved.correctCount)){
          const server=Math.max(0,Math.min(total,Number(serverProgress)||0));
          const pending=Array.isArray(saved.pendingAnswers)?saved.pendingAnswers.filter(item=>Number.isInteger(Number(item?.index))&&Number(item.index)>=server&&Number.isInteger(Number(item?.answer))):[];
          let expected=server;
          const orderedPending=pending.sort((a,b)=>Number(a.index)-Number(b.index)).filter(item=>{if(Number(item.index)!==expected)return false;expected++;return true;});
          state={code,identity,progress:expected,correctCount:Math.min(total,Math.max(0,Number(saved.correctCount)||0)),pendingAnswers:orderedPending};
          saveState();
        }else sessionStorage.setItem(cacheKey(code),JSON.stringify(state));
      }catch(_){}
    }
    return state;
  }
  function saveState(){
    if(!state.code)return;
    try{sessionStorage.setItem(cacheKey(state.code),JSON.stringify(state));}catch(_){}
  }
  function reset(){state={code:"",identity:"",progress:0,correctCount:0,pendingAnswers:[]};}
  async function syncAnswers(force=false){
    const session=getSession(),room=getRoomData();
    if(syncBusy||!session?.code||!isRaceRoom())return null;
    const current=getState(String(session.code),Number(room?.questionCount||0),Number(room?.myProgress||0));
    if(!current.pendingAnswers.length)return null;
    if(!force&&current.pendingAnswers.length<1)return null;
    syncBusy=true;
    try{
      if(force)onSyncStarted();
      const result=await api("/quiz/race-sync",{method:"POST",auth:true,body:JSON.stringify({code:session.code,answers:current.pendingAnswers.slice(0,40)})});
      current.pendingAnswers=current.pendingAnswers.filter(item=>Number(item.index)>=Number(result.progress||0));
      saveState();
      session.currentQuestionIndex=Number(result.progress||0);saveSession(session);
      if(room)renderTrack(room);
      if(result.completed===true){
        const correct=Number(result.correctCount),total=Number(result.total);
        const grade=Number.isFinite(correct)&&total>0?Math.round(correct*100/total):Number(result.score||0);
        onServerConfirmed();
        finishQuiz(grade,"Hasil balapan telah diverifikasi server",0,true);
        if(result.roomCompleted)await refreshRoom();
      }
      return result;
    }catch(error){if(force)onSyncFailed();throw error;}
    finally{syncBusy=false;}
  }
  function scheduleSync(){
    if(syncTimer)clearTimeout(syncTimer);
    // Kirim antrean jawaban dengan interval tetap 3,5 detik (bukan acak 3,5–5 detik).
    const delay=3500;
    syncTimer=setTimeout(async()=>{
      syncTimer=null;
      if(getSession()?.role==="player"&&document.visibilityState==="visible"&&isRaceRoom()){
        try{await syncAnswers(false);}
        catch(error){console.warn("[VEXEL SIPUT] Sinkronisasi tertunda; antrean jawaban tetap disimpan.",error);}
      }
      if(getSession()?.role==="player")scheduleSync();
    },delay);
  }
  function stopSync(){if(syncTimer)clearTimeout(syncTimer);syncTimer=null;}
  return Object.freeze({get state(){return state;},cacheKey,getState,saveState,reset,syncAnswers,scheduleSync,stopSync});
}
