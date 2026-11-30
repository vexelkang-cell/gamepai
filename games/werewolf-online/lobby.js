(() => {
  "use strict";
  const API="https://vexel-games-uploader.vexelkang.workers.dev";
  const TOKEN_KEY="vexelWerewolfLobbyToken",NAME_KEY="vexelWerewolfNickname",AVATAR_KEY="vexelWerewolfAvatar";
  let token=localStorage.getItem(TOKEN_KEY)||"",pollTimer=null,gamePollTimer=null,busy=false,lastChatId=0,joined=false,latestState=null,gameBusy=false,lastGameSignature="";
  const $=id=>document.getElementById(id);
  const authHeaders=()=>token?{Authorization:"Bearer "+token}:{};
  let loadingCount=0,loadingHideTimer=null,lastGamePhase="",lastGameRound=0;
  function ensureLoadingUI(){
    if($("ww-loading-style"))return;
    const style=document.createElement("style");style.id="ww-loading-style";style.textContent=
      "@keyframes wwLoaderSpin{to{transform:rotate(360deg)}}" +
      "@keyframes wwLoaderPulse{0%,100%{opacity:.45;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}" +
      "@keyframes wwLoaderShimmer{0%{transform:translateX(-120%)}100%{transform:translateX(220%)}}" +
      "#ww-loading-overlay{position:fixed;inset:0;z-index:10050;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(3,7,18,.84);backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px)}" +
      "#ww-loading-overlay.ww-visible{display:flex}" +
      "#ww-loading-card{width:min(310px,100%);padding:28px 24px;border:1px solid rgba(245,158,11,.28);border-radius:26px;background:linear-gradient(145deg,rgba(30,41,59,.98),rgba(8,12,24,.98));box-shadow:0 24px 80px rgba(0,0,0,.55);text-align:center}" +
      "#ww-loading-moon{font-size:46px;line-height:1;animation:wwLoaderPulse 1.8s ease-in-out infinite;filter:drop-shadow(0 0 16px rgba(251,191,36,.35))}" +
      "#ww-loading-ring{width:42px;height:42px;margin:20px auto 14px;border:3px solid rgba(148,163,184,.2);border-top-color:#fbbf24;border-right-color:#e11d48;border-radius:50%;animation:wwLoaderSpin .9s linear infinite}" +
      "#ww-loading-track{height:3px;margin-top:20px;border-radius:9px;background:rgba(148,163,184,.15);overflow:hidden}" +
      "#ww-loading-track:after{content:'';display:block;width:38%;height:100%;border-radius:9px;background:linear-gradient(90deg,#f59e0b,#e11d48);animation:wwLoaderShimmer 1.25s ease-in-out infinite}" +
      "@media(prefers-reduced-motion:reduce){#ww-loading-moon,#ww-loading-ring,#ww-loading-track:after{animation:none}}";
    document.head.appendChild(style);
    const overlay=document.createElement("div");overlay.id="ww-loading-overlay";overlay.setAttribute("role","status");overlay.setAttribute("aria-live","polite");
    overlay.innerHTML='<div id="ww-loading-card"><div id="ww-loading-moon">🌕</div><div class="text-[10px] font-bold tracking-[.28em] text-amber-300 mt-3">WEREWOLF ONLINE</div><div id="ww-loading-ring"></div><div id="ww-loading-message" class="text-sm font-bold text-white">Menyiapkan desa...</div><div class="text-[11px] text-slate-400 mt-2">Mohon tunggu sebentar</div><div id="ww-loading-track"></div></div>';
    document.body.appendChild(overlay);
  }
  function showLoading(message){
    ensureLoadingUI();if(loadingHideTimer){clearTimeout(loadingHideTimer);loadingHideTimer=null;hideLoading();}
    loadingCount++;const label=$("ww-loading-message");if(label)label.textContent=message||"Memproses...";$("ww-loading-overlay")?.classList.add("ww-visible");
  }
  function hideLoading(){
    loadingCount=Math.max(0,loadingCount-1);if(loadingCount===0){const overlay=$("ww-loading-overlay");if(overlay)overlay.classList.remove("ww-visible");}
  }
  function flashLoading(message,duration=850){
    showLoading(message);loadingHideTimer=setTimeout(()=>{loadingHideTimer=null;hideLoading();},duration);
  }
  function loadingMessage(path){
    if(path.includes("/werewolf/join"))return "Menghubungkan ke room utama...";
    if(path.includes("/werewolf/start"))return "Menyiapkan permainan dan membangunkan desa...";
    if(path.includes("/werewolf/ready"))return "Menyimpan status kesiapan...";
    if(path.includes("/werewolf/settings"))return "Menyimpan pengaturan room...";
    if(path.includes("/werewolf/action"))return "Mengirim aksi ke server...";
    if(path.includes("/werewolf/reset"))return "Mengembalikan pemain ke lobby...";
    if(path.includes("/werewolf/leave"))return "Keluar dari room...";
    if(path.includes("/werewolf/chat"))return "Mengirim pesan...";
    return "Memproses permintaan...";
  }
  async function request(path,options={}){
    const show=String(options.method||"GET").toUpperCase()==="POST";
    if(show)showLoading(loadingMessage(path));
    try{const r=await fetch(API+path,{...options,headers:{"Content-Type":"application/json",...authHeaders(),...(options.headers||{})},cache:"no-store"});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||"Koneksi room gagal.");return d;}
    finally{if(show)hideLoading();}
  }
  function notify(m){if(typeof window.showToast==="function")window.showToast(m);else alert(m);}
  function stopPolling(){if(pollTimer)clearInterval(pollTimer);pollTimer=null;}
  function showLobby(){if(window.switchScreen)window.switchScreen("screen-lobby");if($("nav-status-text"))$("nav-status-text").textContent="Global Lobby • 1 Room Permanen";if($("btn-leave-room"))$("btn-leave-room").classList.remove("hidden");}
  function showLogin(){if(window.switchScreen)window.switchScreen("screen-login");}
  function appendChat(sender,message,system){const box=$("lobby-chat-messages");if(!box)return;const row=document.createElement("div");row.className="leading-relaxed break-words";const n=document.createElement("strong");n.className=system?"text-amber-400":"text-sky-300";n.textContent=system?"🔔 Sistem: ":sender+": ";const b=document.createElement("span");b.className=system?"text-amber-200/90 italic":"text-slate-200";b.textContent=message;row.append(n,b);box.appendChild(row);while(box.children.length>60)box.removeChild(box.firstChild);box.scrollTop=box.scrollHeight;}
  function roleComposition(n){if(n<=6)return{wolf:1,seer:1,guard:1,sick:1,hunter:0,tanner:0,villager:Math.max(0,n-4)};return{wolf:2,seer:1,guard:1,sick:1,hunter:1,tanner:0,villager:Math.max(0,n-6)};}
  function renderRoles(n){const c=roleComposition(n),box=$("lobby-role-summary");if(!box)return;box.innerHTML="";[["🐺 Werewolf",c.wolf],["🔮 Seer",c.seer],["🛡️ Bodyguard",c.guard],["🤒 Penyakitan",c.sick],["🏹 Hunter",c.hunter],["🃏 Tanner",c.tanner],["🧑‍🌾 Villager",c.villager]].filter(x=>x[1]>0).forEach(x=>{const e=document.createElement("span");e.className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700";e.textContent=x[0]+": "+x[1];box.appendChild(e);});const note=document.createElement("span");note.className="w-full text-[10px] text-slate-500 mt-1";note.textContent="Komposisi peran otomatis mengikuti jumlah pemain manusia + bot.";box.appendChild(note);}
  const roleNames={werewolf:"🐺 Werewolf",seer:"🔮 Seer",bodyguard:"🛡️ Bodyguard",diseased:"🤒 Penyakitan",hunter:"🏹 Hunter",tanner:"🃏 Tanner",villager:"🧑‍🌾 Warga"};
  function ensureGamePanel(){let el=$("ww-shared-game");if(el)return el;el=document.createElement("section");el.id="ww-shared-game";el.className="fixed inset-0 z-[9999] overflow-y-auto bg-slate-950 text-white p-3 sm:p-5";el.style.display="none";document.body.appendChild(el);return el;}
  async function sendGameAction(payload){for(let attempt=0;attempt<3;attempt++){try{await request("/werewolf/action",{method:"POST",body:JSON.stringify(payload)});await refreshSharedGame();return;}catch(e){if(attempt<2&&/bersamaan|diperbarui pemain lain|Fase sedang diperbarui/i.test(e.message)){await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));continue;}notify(e.message);return;}}}
  function renderSharedGame(data){const g=data.game,me=g.self,el=ensureGamePanel(),players=g.players||[],alive=players.filter(p=>p.alive),role=roleNames[me.role]||me.role,night= g.phase==="night",canNight=night&&["werewolf","seer","bodyguard"].includes(me.role)&&me.alive,canVote=g.phase==="day"&&me.alive;
    el.innerHTML='<div class="max-w-3xl mx-auto space-y-3"><header class="flex items-center justify-between gap-3"><div><div class="text-xs text-indigo-300 font-bold tracking-widest">VEXEL WEREWOLF • PERMAINAN BERSAMA</div><h2 class="text-xl font-black">'+(g.phase==="gameover"?"PERMAINAN SELESAI":(night?"MALAM":"SIANG")+" • RONDE "+g.round)+'</h2></div><span class="rounded-full bg-slate-800 px-3 py-1 text-xs">'+alive.length+'/'+players.length+' hidup</span></header><div class="rounded-2xl border border-indigo-500/40 bg-indigo-950/50 p-3"><div class="text-xs text-indigo-200">PERAN RAHASIA KAMU</div><div class="text-lg font-black">'+role+'</div><div class="text-xs text-slate-300 mt-1">'+(me.alive?"Kamu masih hidup.": "Kamu telah gugur.")+'</div></div><div class="rounded-2xl border border-slate-800 bg-slate-900/70 p-3"><div class="font-bold mb-2">'+(night?"Pilih target aksi malam":"Pilih pemain untuk voting")+'</div><div class="grid grid-cols-2 sm:grid-cols-3 gap-2" id="ww-game-targets"></div><div class="text-xs text-slate-400 mt-2">'+(canNight?(me.role==="werewolf"?"Pilih warga yang akan diserang.":me.role==="seer"?"Pilih pemain untuk diterawang.":"Pilih pemain yang akan kamu lindungi.") :canVote?"Berikan satu suara untuk pemain yang kamu curigai.":g.phase==="gameover"?"Host dapat mengatur ulang room.":"Kamu menunggu pemain lain menyelesaikan aksinya.")+'</div></div><div class="rounded-2xl border border-slate-800 bg-slate-900/70 p-3"><div class="font-bold mb-2">Pemain</div><div class="grid grid-cols-2 sm:grid-cols-3 gap-2" id="ww-game-players"></div></div><div class="rounded-2xl border border-slate-800 bg-slate-900/70 p-3"><div class="font-bold mb-2">Diskusi & kejadian</div><div id="ww-game-events" class="space-y-2 max-h-64 overflow-y-auto"></div>'+((g.phase==="day"&&me.alive)||(night&&me.alive&&me.role==="werewolf")?'<form id="ww-game-chat" class="flex gap-2 mt-3"><input id="ww-game-chat-input" maxlength="180" placeholder="Tulis pendapat..." class="min-w-0 flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm"><button class="rounded-xl bg-indigo-600 px-4 font-bold text-sm">Kirim</button></form>':"")+'</div>'+(g.phase==="gameover"&&g.isHost?'<button id="ww-game-reset" class="w-full rounded-xl bg-emerald-600 p-3 font-black">KEMBALI KE LOBBY (HOST)</button>':"")+'</div>';
    const targetBox=$("ww-game-targets");if(targetBox){const targets=players.filter(p=>p.alive&&p.id!==me.id);targets.forEach(p=>{const b=document.createElement("button");b.className="rounded-xl border border-slate-700 bg-slate-950 p-3 text-left text-sm";b.textContent=p.avatar+" "+p.name+(p.role?" • "+(roleNames[p.role]||p.role):"");b.disabled=!(canNight||canVote);b.onclick=()=>sendGameAction({type:canNight?"night":"vote",targetId:p.id});targetBox.appendChild(b);});}
    const playerBox=$("ww-game-players");players.forEach(p=>{const b=document.createElement("div");b.className="rounded-xl border border-slate-800 bg-slate-950 p-2 text-sm "+(!p.alive?"opacity-50":"");b.textContent=p.avatar+" "+p.name+" • "+(p.alive?"Hidup":"Gugur")+(p.role?" • "+(roleNames[p.role]||p.role):"")+(p.isAI?" [AI]":"");playerBox.appendChild(b);});
    const eventBox=$("ww-game-events");(g.privateNotes||[]).forEach(note=>{const d=document.createElement("div");d.className="rounded-xl bg-indigo-950 px-3 py-2 text-sm border border-indigo-700 text-indigo-100";d.textContent=note;eventBox.appendChild(d);});(g.events||[]).slice(-30).forEach(ev=>{const d=document.createElement("div");d.className="rounded-xl bg-slate-950 px-3 py-2 text-sm border border-slate-800";d.textContent=ev.text;eventBox.appendChild(d);});if(eventBox)eventBox.scrollTop=eventBox.scrollHeight;
    const form=$("ww-game-chat");if(form)form.onsubmit=e=>{e.preventDefault();const input=$("ww-game-chat-input"),message=input.value.trim();if(message){input.value="";sendGameAction({type:"chat",message});}};
    const reset=$("ww-game-reset");if(reset)reset.onclick=async()=>{if(!confirm("Akhiri permainan dan kembali ke lobby?"))return;try{await request("/werewolf/reset",{method:"POST",body:"{}"});el.style.display="none";lastGameSignature="";await refresh();}catch(e){notify(e.message);}};
    el.style.display="block";
  }
  async function refreshSharedGame(){if(gameBusy||!token)return;gameBusy=true;try{const d=await request("/werewolf/game");const g=d.game,phaseChanged=!!lastGamePhase&&(g.phase!==lastGamePhase||g.round!==lastGameRound);const sig=JSON.stringify([g.phase,g.round,g.events[g.events.length-1]?.id,g.votes,g.self,g.privateNotes]);if(sig!==lastGameSignature){lastGameSignature=sig;renderSharedGame(d);if(phaseChanged){const label=g.phase==="night"?"Malam tiba... para peran menjalankan tugas.":g.phase==="day"?"Pagi tiba... desa mulai berdiskusi.":g.phase==="gameover"?"Permainan telah selesai.":"Menyiapkan ronde berikutnya...";flashLoading(label,950);}}lastGamePhase=g.phase;lastGameRound=g.round;}catch(e){if(!/Permainan belum dimulai|sedang diperbarui pemain lain|Muat ulang sebentar/i.test(e.message))notify(e.message);}finally{gameBusy=false;}}
  function startGamePolling(){if(gamePollTimer)return;refreshSharedGame();gamePollTimer=setInterval(refreshSharedGame,2200);}
  function renderState(s){latestState=s;const ps=s.players||[],bs=s.bots||[],me=ps.find(p=>p.id===s.selfId),room=s.room||{},cap=Number(room.capacity||12),total=ps.length+bs.length;joined=!!me;
    if($("lobby-slot-badge"))$("lobby-slot-badge").textContent=total+" / "+cap+" Pemain";if($("nav-status-text"))$("nav-status-text").textContent="Global Lobby • "+total+"/"+cap+" Pemain";
    const count=document.querySelector("#screen-login .bg-slate-950\\/90 strong");if(count)count.textContent=ps.length+" / "+cap+" Pemain manusia";
    const host=!!(me&&me.isHost),active=room.status==="active",controls=$("host-room-controls");if(controls)controls.classList.toggle("hidden",!host);const sel=$("room-capacity");if(sel){sel.value=String(cap);sel.disabled=!host||active;}document.querySelectorAll("#host-room-controls button").forEach(b=>b.disabled=!host||active);
    const intro=document.querySelector("#screen-lobby .border-b.border-slate-800 p");if(intro)intro.textContent=host?"Kamu adalah HOST ROOM. Atur kapasitas dan bot untuk mengisi slot yang belum ditempati manusia.":"Host mengatur kapasitas dan bot. Kamu dapat menekan Mulai Masuk Desa setelah siap."; 
    const grid=$("lobby-players-grid");if(grid){grid.innerHTML="";const roster=[...ps.map(p=>({...p,kind:"human"})),...bs.map(p=>({...p,kind:"bot"}))];for(let i=0;i<cap;i++){const p=roster[i],slot=document.createElement("div");slot.className=p?"relative bg-slate-950/90 border "+(p.isHost?"border-amber-500/60":"border-slate-800")+" rounded-2xl p-3 flex items-center gap-2.5 min-w-0":"bg-slate-950/30 border border-dashed border-slate-800/80 rounded-2xl p-3 flex items-center gap-2.5 text-slate-600";if(p){const av=document.createElement("span");av.className="text-2xl";av.textContent=p.avatar||"🤖";const d=document.createElement("div");d.className="min-w-0 flex-1";const nm=document.createElement("div");nm.className="text-xs font-bold text-white truncate";nm.textContent=p.nickname;const tag=document.createElement("span");tag.className="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold "+(p.isHost?"bg-amber-500/20 text-amber-300":p.kind==="bot"?"bg-indigo-500/20 text-indigo-300":p.isReady?"bg-emerald-500/20 text-emerald-300":"bg-slate-700 text-slate-300");tag.textContent=p.isHost?"HOST":p.kind==="bot"?"BOT PENGISI":p.isReady?"SIAP":"BELUM SIAP";d.append(nm,tag);slot.append(av,d);if(p.id===s.selfId){const you=document.createElement("b");you.className="text-[9px] text-amber-300";you.textContent="KAMU";slot.append(you);}}else{const n=document.createElement("span");n.className="w-7 h-7 rounded-full bg-slate-900 flex items-center justify-center text-xs font-bold";n.textContent=String(i+1);const label=document.createElement("span");label.className="text-xs";label.textContent="Slot Kosong";slot.append(n,label);}grid.append(slot);}}
    renderRoles(total);const ready=ps.filter(p=>p.isReady).length,allReady=ps.length>0&&ready===ps.length,start=$("btn-start-game");if(start){start.disabled=!me||active||total<5;start.classList.toggle("opacity-60",start.disabled);start.textContent=active?"DESA TELAH DIBUKA":host&&allReady?"MULAI PERMAINAN":me&&me.isReady?"BATAL SIAP":"SAYA SIAP";start.onclick=()=>host&&allReady?startSharedGame():setReady(!(me&&me.isReady));}
    const info=$("lobby-ready-info");if(info){info.textContent=active?"✓ Semua pemain manusia sudah siap. Room dibuka.":total<5?"⏳ Tambahkan "+(5-total)+" bot atau tunggu pemain manusia ("+total+"/5).":"⏳ "+ready+"/"+ps.length+" pemain manusia siap • "+bs.length+" bot mengisi slot. Menunggu semua pemain manusia siap.";info.classList.toggle("animate-pulse",!active);}
    if(active)startGamePolling();else{if(gamePollTimer)clearInterval(gamePollTimer);gamePollTimer=null;const panel=$("ww-shared-game");if(panel)panel.style.display="none";lastGameSignature="";}
    (s.messages||[]).forEach(m=>{if(Number(m.id)>lastChatId){lastChatId=Number(m.id);appendChat(m.nickname||"Pemain",m.message,!!m.isSystem);}});
  }
  async function refresh(){if(!token||busy)return;busy=true;try{const s=await request("/werewolf/lobby");renderState(s);if(!joined){stopPolling();localStorage.removeItem(TOKEN_KEY);token="";showLogin();}else showLobby();}catch(e){if(/sesi|token|pemain tidak ditemukan/i.test(e.message)){stopPolling();token="";localStorage.removeItem(TOKEN_KEY);joined=false;showLogin();}}finally{busy=false;}}
  function startPolling(){stopPolling();refresh();pollTimer=setInterval(refresh,3000);}
  async function saveSettings(cap,botCount){try{const s=await request("/werewolf/settings",{method:"POST",body:JSON.stringify({capacity:cap,botCount})});renderState(s);notify("Pengaturan room berhasil disimpan.");}catch(e){notify(e.message);refresh();}}
  window.saveRoomSettings=function(){const cap=Number($("room-capacity")?.value||12),humans=(latestState?.players||[]).length;saveSettings(cap,Math.min((latestState?.bots||[]).length,Math.max(0,cap-humans)));};
  window.changeLobbyBots=function(delta){const s=latestState||{},count=(s.bots||[]).length,humans=(s.players||[]).length,cap=Number(s.room?.capacity||12);saveSettings(cap,Math.max(0,Math.min(cap-humans,count+delta)));};
  window.fillLobbyMinimum=function(){const s=latestState||{},humans=(s.players||[]).length,cap=Number(s.room?.capacity||12);saveSettings(cap,Math.max(0,Math.min(cap-humans,5-humans)));};
  window.clearLobbyBots=function(){const s=latestState||{};saveSettings(Number(s.room?.capacity||12),0);};
  window.joinMainRoom=async function(){const name=($("input-nickname")?.value||"").trim().replace(/[<>]/g,"").slice(0,16);if(name.length<2)return notify("Isi nickname minimal 2 karakter terlebih dahulu.");const avatar=(typeof selectedAvatar!=="undefined"?selectedAvatar:null);if(!avatar)return notify("Pilih emoticon/avatar karakter terlebih dahulu.");try{const s=await request("/werewolf/join",{method:"POST",body:JSON.stringify({nickname:name,avatar,sessionToken:token})});token=s.sessionToken;localStorage.setItem(TOKEN_KEY,token);localStorage.setItem(NAME_KEY,name);localStorage.setItem(AVATAR_KEY,avatar);lastChatId=0;showLobby();startPolling();notify("Berhasil masuk ke Global Lobby.");}catch(e){notify(e.message);}};
  window.renderLobby=refresh;
  window.sendLobbyChat=async function(ev){if(ev)ev.preventDefault();const input=$("input-lobby-chat"),message=(input?.value||"").trim().slice(0,180);if(!message)return;if(input)input.value="";try{await request("/werewolf/chat",{method:"POST",body:JSON.stringify({message})});await refresh();}catch(e){notify(e.message);}};
  window.confirmLeaveToLogin=async function(){if(!confirm("Keluar dari Global Lobby?"))return;try{await request("/werewolf/leave",{method:"POST",body:"{}"});stopPolling();if(gamePollTimer)clearInterval(gamePollTimer);gamePollTimer=null;localStorage.removeItem(TOKEN_KEY);token="";joined=false;showLogin();notify("Kamu telah keluar dari room.");}catch(e){notify(e.message);}};
  async function startSharedGame(){try{const d=await request("/werewolf/start",{method:"POST",body:"{}"});notify("Permainan bersama dimulai!");await refresh();startGamePolling();}catch(e){notify(e.message);}}
  async function setReady(ready){try{const s=await request("/werewolf/ready",{method:"POST",body:JSON.stringify({ready})});renderState(s);if(s.room?.status==="active")notify("Semua pemain manusia siap. Room dibuka.");}catch(e){notify(e.message);}}
  window.startOnlineGame=function(){const b=$("btn-start-game");if(b)b.click();};
  window.addEventListener("beforeunload",stopPolling);
  // Saat tab benar-benar ditinggalkan, kirim permintaan keluar tanpa menunggu halaman tetap terbuka.
  // Jangan menghapus token lokal di sini: jika browser masuk BFCache, sesi masih dapat dipulihkan.
  window.addEventListener("pagehide",()=>{
    stopPolling();
    if(gamePollTimer)clearInterval(gamePollTimer);
    gamePollTimer=null;
    if(!token)return;
    try{fetch(API+"/werewolf/leave",{method:"POST",headers:{"Content-Type":"application/json",...authHeaders()},body:"{}",keepalive:true,cache:"no-store"}).catch(()=>{});}catch(_){}
  });
  window.addEventListener("DOMContentLoaded",async()=>{ensureLoadingUI();if($("input-nickname"))$("input-nickname").value="";if(window.chooseAvatar)window.chooseAvatar(null);showLogin();try{const s=await request("/werewolf/lobby-public"),badge=document.querySelector("#screen-login .bg-slate-950\\/90 strong");if(badge)badge.textContent=(s.players||[]).length+" / "+(s.room?.capacity||12)+" Pemain";}catch(_){}});
})();