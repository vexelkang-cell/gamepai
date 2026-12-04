/* VEXEL Serang dan Bertahan — penghubung room/API.
 * Modul ini tidak memiliki UI sendiri; semua interaksi diberikan oleh halaman room.
 */
(function(global){
  "use strict";
  function createAttackController(d){
    let powerSubmitting=false,refreshPromise=null,refreshTimer=null,refreshQueued=false,refreshQueuedEventsOnly=true;
    function scheduleRefresh(delay=260,eventsOnly=false){
      if(!d.getSession()||d.getMode()!=="attack")return;
      clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>refresh(eventsOnly),delay);
    }
    async function refresh(eventsOnly=false){
      const session=d.getSession();if(!session||d.getMode()!=="attack")return;
      if(refreshPromise){refreshQueued=true;refreshQueuedEventsOnly=refreshQueuedEventsOnly&&eventsOnly;return refreshPromise;}
      refreshPromise=(async()=>{
        try{
          let data;
          if(eventsOnly&&d.getLastEventAt()){
            data=await d.api("/quiz/arena?code="+encodeURIComponent(session.code)+"&eventsOnly=1&since="+encodeURIComponent(d.getLastEventAt())+"&eventId="+encodeURIComponent(d.getLastEventId()),{auth:true});
            if(data.eventsOnly){
              const state=d.getState();if(state){
                state.shields=data.shields||state.shields;state.myChoices=data.myChoices||state.myChoices;
                const health=new Map((data.health||[]).map(item=>[String(item.playerId),item]));
                (state.players||[]).forEach(player=>{const hp=health.get(String(player.id));if(hp){player.hp=Number(hp.hp??500);player.koUntil=hp.koUntil||null;}});
              }
              (data.events||[]).forEach(event=>d.queueEvent({...event,scoreAlreadyApplied:false}));d.draw();return;
            }
          }
          data=await d.api("/quiz/arena?code="+encodeURIComponent(session.code),{auth:true});
          if(data.room?.gameMode==="attack")d.renderArena(data);
        }catch(error){
          if(/sesi room tidak valid|room tidak ditemukan/i.test(error.message)){d.saveSession(null);d.showHome();}
        }
      })();
      try{return await refreshPromise;}
      finally{
        refreshPromise=null;
        if(refreshQueued){
          const queuedEventsOnly=refreshQueuedEventsOnly;
          refreshQueued=false;refreshQueuedEventsOnly=true;
          scheduleRefresh(100,queuedEventsOnly);
        }
      }
    }
    async function sendPower(powerType,milestone,targetId=""){
      const state=d.getState();if(powerSubmitting||!state?.canUse)return;
      const session=d.getSession();if(!session)return;
      powerSubmitting=true;state.canUse=false;
      d.showSubmitting();
      const localScore=d.getLocalScore(session.code);
      try{
        const result=await d.api("/quiz/power",{method:"POST",auth:true,timeoutMs:12000,body:JSON.stringify({code:session.code,powerType,milestone,targetId,gameScore:localScore})});
        if(!result?.success)throw new Error("Server belum mengonfirmasi penggunaan kekuatan.");
        if(!d.restoreQuestion())await d.refreshRoom();
        refresh(true);
        return result;
      }catch(error){d.showError(error);await d.refreshRoom();return null;}
      finally{powerSubmitting=false;}
    }
    function stop(){clearTimeout(refreshTimer);refreshTimer=null;refreshQueued=false;refreshQueuedEventsOnly=true;}
    return {scheduleRefresh,refresh,sendPower,stop};
  }
  global.VexelAttackController={createAttackController};
})(window);
