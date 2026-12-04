/* VEXEL Serang dan Bertahan — cache aset lokal per perangkat.
 * Hanya mengunduh aset statis; tidak menyimpan state room atau hasil pertandingan.
 */
(function(global){
  "use strict";
  const CACHE_NAME="vexel-attack-assets-v1";
  const BASE="/vexel-quiz/games/serang-bertahan/assets/";
  const FILES={
    arena:BASE+"arena.svg",
    ready:BASE+"characters/warrior-blue-ready.svg",
    windup:BASE+"characters/warrior-blue-windup.svg",
    slash:BASE+"characters/warrior-blue-slash.svg",
    recover:BASE+"characters/warrior-blue-recover.svg"
  };
  let pending=null,loaded=null;
  function imageFromBlob(blob){
    return new Promise((resolve,reject)=>{
      const image=new Image(),url=URL.createObjectURL(blob);
      image.onload=()=>{URL.revokeObjectURL(url);resolve(image);};
      image.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Aset visual tidak dapat dibaca."));};
      image.src=url;
    });
  }
  async function ensure(onProgress){
    const report=(done,total)=>{if(typeof onProgress==='function'){try{onProgress(done,total);}catch(_){}}};
    if(loaded){report(Object.keys(FILES).length,Object.keys(FILES).length);return loaded;}
    if(pending)return pending;
    pending=(async()=>{
      const cache=global.caches?await caches.open(CACHE_NAME):null;
      const images={},entries=Object.entries(FILES);let completed=0;
      report(0,entries.length);
      for(const [key,url] of entries){
        let response=cache?await cache.match(url):null;
        if(!response){
          response=await fetch(url,{cache:"reload",credentials:"same-origin"});
          if(!response.ok)throw new Error("Gagal mengunduh aset permainan ("+response.status+").");
          if(cache)await cache.put(url,response.clone());
        }
        images[key]=await imageFromBlob(await response.blob());
        completed++;report(completed,entries.length);
      }
      loaded=Object.freeze(images);
      return loaded;
    })().catch(error=>{pending=null;throw error;});
    return pending;
  }
  global.VexelAttackAssets=Object.freeze({ensure,files:Object.freeze({...FILES}),cacheName:CACHE_NAME});
})(window);
