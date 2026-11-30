(() => {
  "use strict";
  const API="https://vexel-games-uploader.vexelkang.workers.dev";
  const TOKEN_KEY="vexelWerewolfLobbyToken",NAME_KEY="vexelWerewolfNickname",AVATAR_KEY="vexelWerewolfAvatar";
  let token=localStorage.getItem(TOKEN_KEY)||"",pollTimer=null,gamePollTimer=null,busy=false,lastChatId=0,joined=false,latestState=null,gameBusy=false,lastGameSignature="",roleRevealShown=false;
  const $=id=>document.getElementById(id);
  const authHeaders=()=>token?{Authorization:"Bearer "+token}:{};
  let loadingCount=0,loadingHideTimer=null,lastGamePhase="",lastGameRound=0,phaseTimer=null;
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
  function showLobby(){const lobby=$("screen-lobby");if(window.switchScreen&&(!lobby||lobby.classList.contains("hidden")))window.switchScreen("screen-lobby");if($("nav-status-text"))$("nav-status-text").textContent="Global Lobby • 1 Room Permanen";if($("btn-leave-room"))$("btn-leave-room").classList.remove("hidden");}
  function showLogin(){if(window.switchScreen)window.switchScreen("screen-login");}
  function appendChat(sender,message,system){const box=$("lobby-chat-messages");if(!box)return;const row=document.createElement("div");row.className="leading-relaxed break-words";const n=document.createElement("strong");n.className=system?"text-amber-400":"text-sky-300";n.textContent=system?"🔔 Sistem: ":sender+": ";const b=document.createElement("span");b.className=system?"text-amber-200/90 italic":"text-slate-200";b.textContent=message;row.append(n,b);box.appendChild(row);while(box.children.length>60)box.removeChild(box.firstChild);box.scrollTop=box.scrollHeight;}
  function roleComposition(n){if(n<=6)return{wolf:1,seer:1,guard:1,sick:1,hunter:0,tanner:0,villager:Math.max(0,n-4)};return{wolf:2,seer:1,guard:1,sick:1,hunter:1,tanner:0,villager:Math.max(0,n-6)};}
  function renderRoles(n){const c=roleComposition(n),box=$("lobby-role-summary");if(!box)return;box.innerHTML="";[["🐺 Werewolf",c.wolf],["🔮 Seer",c.seer],["🛡️ Bodyguard",c.guard],["🤒 Penyakitan",c.sick],["🏹 Hunter",c.hunter],["🃏 Tanner",c.tanner],["🧑‍🌾 Villager",c.villager]].filter(x=>x[1]>0).forEach(x=>{const e=document.createElement("span");e.className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700";e.textContent=x[0]+": "+x[1];box.appendChild(e);});const note=document.createElement("span");note.className="w-full text-[10px] text-slate-500 mt-1";note.textContent="Komposisi peran otomatis mengikuti jumlah pemain manusia + bot.";box.appendChild(note);}
  const roleNames={werewolf:"🐺 Werewolf",seer:"🔮 Seer",bodyguard:"🛡️ Bodyguard",diseased:"🤒 Penyakitan",hunter:"🏹 Hunter",tanner:"🃏 Tanner",villager:"🧑‍🌾 Warga"};
  function ensureGamePanel(){let el=$("ww-shared-game");if(el)return el;el=document.createElement("section");el.id="ww-shared-game";el.className="fixed inset-0 z-[9999] overflow-y-auto bg-slate-950 text-white p-3 sm:p-5";el.style.display="none";document.body.appendChild(el);return el;}
  async function sendGameAction(payload){for(let attempt=0;attempt<3;attempt++){try{await request("/werewolf/action",{method:"POST",body:JSON.stringify(payload)});await refreshSharedGame();return;}catch(e){if(attempt<2&&/bersamaan|diperbarui pemain lain|Fase sedang diperbarui/i.test(e.message)){await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));continue;}notify(e.message);return;}}}
  function escapeGameText(value){return String(value??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
  function ensureGameTheme(){
    if($("ww-game-theme-style"))return;
    const style=document.createElement("style");style.id="ww-game-theme-style";style.textContent=`
      #ww-shared-game{--ww-panel:rgba(9,14,27,.88);--ww-border:rgba(148,163,184,.2);--ww-muted:#aab5c7;background:radial-gradient(ellipse at 50% -12%,#3b101c 0%,#160d19 38%,#05070d 100%);color:#f8fafc;isolation:isolate}
      #ww-shared-game.ww-day{background:radial-gradient(ellipse at 50% -15%,#526b7c 0%,#1d3444 34%,#0b1722 100%)}
      #ww-shared-game:before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;opacity:.26;background-image:radial-gradient(1px 1px at 12% 18%,#fff 99%,transparent),radial-gradient(2px 2px at 78% 13%,#fca5a5 99%,transparent),radial-gradient(1px 1px at 42% 35%,#fff 99%,transparent),radial-gradient(1px 1px at 91% 47%,#fff 99%,transparent);background-size:190px 170px}
      #ww-shared-game.ww-day:before{opacity:.1;background-image:radial-gradient(ellipse at 18% 12%,#fff 0%,transparent 34%),radial-gradient(ellipse at 85% 18%,#fde68a 0%,transparent 24%)}
      #ww-shared-game .ww-panel{background:var(--ww-panel);border:1px solid var(--ww-border);border-radius:20px;box-shadow:0 14px 38px rgba(0,0,0,.25);backdrop-filter:blur(12px)}
      #ww-shared-game.ww-night .ww-panel-top{border-color:rgba(190,24,93,.42);box-shadow:0 0 28px rgba(127,29,29,.12),0 14px 38px rgba(0,0,0,.25)}
      #ww-shared-game.ww-day .ww-panel-top{border-color:rgba(251,191,36,.35)}
      /* Siang: palet terang dan kontras teks gelap */
      #ww-shared-game.ww-day{background:linear-gradient(180deg,#dff3ff 0%,#f7fbff 48%,#e7f5df 100%) !important;color:#172033 !important}
      #ww-shared-game.ww-day:before{opacity:.55;background-image:radial-gradient(ellipse at 82% 8%,rgba(255,213,79,.65) 0%,transparent 20%),radial-gradient(ellipse at 18% 15%,rgba(255,255,255,.95) 0%,transparent 30%),radial-gradient(ellipse at 70% 24%,rgba(255,255,255,.8) 0%,transparent 24%)}
      #ww-shared-game.ww-day .ww-panel{background:rgba(255,255,255,.94) !important;border-color:#cbdde8 !important;box-shadow:0 10px 28px rgba(38,75,98,.12) !important;backdrop-filter:blur(10px)}
      #ww-shared-game.ww-day .ww-panel *{color:#172033}
      #ww-shared-game.ww-day .ww-panel .text-amber-200,#ww-shared-game.ww-day .ww-panel .text-amber-300{color:#9a5b00 !important}
      #ww-shared-game.ww-day .ww-panel .text-emerald-300{color:#087443 !important}
      #ww-shared-game.ww-day .ww-panel .text-slate-300,#ww-shared-game.ww-day .ww-panel .text-slate-400{color:#526477 !important}
      #ww-shared-game.ww-day .ww-panel .bg-emerald-950{background:#d9f7e7 !important}
      #ww-shared-game.ww-day .ww-panel .bg-slate-800{background:#e2e8f0 !important}
      #ww-shared-game.ww-day .ww-panel .bg-indigo-600{background:#4f46e5 !important;color:#fff !important}
      #ww-shared-game.ww-day .ww-player-card{background:linear-gradient(145deg,#ffffff,#edf6fc) !important;border-color:#c5d6e2 !important;color:#172033 !important;box-shadow:0 4px 12px rgba(31,64,88,.08)}
      #ww-shared-game.ww-day .ww-player-card *{color:#172033 !important}
      #ww-shared-game.ww-day .ww-player-card .text-emerald-300{color:#087443 !important}
      #ww-shared-game.ww-day .ww-player-card.ww-target{background:#fff7d6 !important;border-color:#d69b16 !important}
      #ww-shared-game.ww-day .ww-chat-log{background:#f8fbff !important;border-color:#cbdde8 !important}
      #ww-shared-game.ww-day .ww-chat-line{background:#eaf1f7 !important;color:#172033 !important}
      #ww-shared-game.ww-day .ww-chat-line.ww-system{background:#fff2cc !important;color:#704b00 !important}
      #ww-shared-game.ww-day .ww-chat-line.ww-private{background:#fce7f3 !important;color:#831843 !important}
      #ww-shared-game.ww-day .ww-chat-line.ww-vote{background:#e0eaff !important;color:#1e3a8a !important}
      #ww-shared-game.ww-day .ww-input{background:#fff !important;border-color:#b8cbd8 !important;color:#172033 !important}
      #ww-shared-game.ww-day .ww-input::placeholder{color:#64748b !important}
      #ww-shared-game.ww-day #ww-phase-timer{color:#9a5b00 !important}

      @keyframes wwDayNightFade{0%{opacity:0}12%{opacity:1}82%{opacity:1}100%{opacity:0}}
      @keyframes wwDayNightScene{0%{opacity:0;transform:scale(.86) translateY(18px);filter:blur(8px)}22%{opacity:1;transform:scale(1) translateY(0);filter:blur(0)}78%{opacity:1;transform:scale(1);filter:blur(0)}100%{opacity:0;transform:scale(1.08);filter:blur(5px)}}
      @keyframes wwDayNightOrb{0%{transform:scale(.45) rotate(-25deg)}35%{transform:scale(1.12) rotate(8deg);filter:drop-shadow(0 0 28px currentColor)}65%{transform:scale(1);filter:drop-shadow(0 0 22px currentColor)}100%{transform:scale(.9);filter:drop-shadow(0 0 8px currentColor)}}
      .ww-daynight-transition{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:22px;animation:wwDayNightFade 2s ease-in-out both;pointer-events:none}
      .ww-transition-night{background:radial-gradient(ellipse at 50% 38%,rgba(77,18,37,.96),rgba(3,6,16,.99) 72%)}
      .ww-transition-day{background:radial-gradient(ellipse at 50% 38%,rgba(253,224,135,.98),rgba(25,73,104,.98) 75%)}
      .ww-transition-scene{text-align:center;color:#fff;animation:wwDayNightScene 2s cubic-bezier(.2,.7,.25,1) both}
      .ww-transition-orb{font-size:clamp(72px,20vw,112px);line-height:1.2;margin-bottom:18px;animation:wwDayNightOrb 2s ease-in-out both}
      .ww-transition-night .ww-transition-orb{color:#fda4af}
      .ww-transition-day .ww-transition-orb{color:#fde68a}
      #ww-shared-game .ww-transition-kicker{font-size:9px;font-weight:900;letter-spacing:.35em;opacity:.8}
      #ww-shared-game .ww-transition-title{font-size:clamp(27px,7vw,42px);font-weight:1000;line-height:1.05;margin:12px 0;text-shadow:0 5px 24px #0008}
      #ww-shared-game .ww-transition-sub{font-size:12px;color:#e2e8f0}
      @media(prefers-reduced-motion:reduce){#ww-shared-game .ww-daynight-transition,.ww-transition-scene,.ww-transition-orb{animation:none}}
      @keyframes wwVoteOverlayIn{0%{opacity:0}100%{opacity:1}}
      @keyframes wwVoteCardIn{0%{opacity:0;transform:translateY(35px) scale(.8)}65%{transform:translateY(-5px) scale(1.03)}100%{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes wwVotePulse{0%,100%{transform:scale(1);text-shadow:0 0 12px #fbbf24}50%{transform:scale(1.18);text-shadow:0 0 35px #fbbf24}}
      #ww-shared-game .ww-vote-intro{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:radial-gradient(ellipse at center,#263d55f2,#07111cf7);animation:wwVoteOverlayIn .25s ease-out both}
      #ww-shared-game .ww-vote-intro-card{text-align:center;color:#fff;animation:wwVoteCardIn .55s cubic-bezier(.2,.85,.25,1) both}
      #ww-shared-game .ww-vote-intro-icon{font-size:64px;margin-bottom:12px;animation:wwVotePulse .8s ease-in-out infinite}
      #ww-shared-game .ww-vote-intro-small{font-size:10px;font-weight:900;letter-spacing:.35em;color:#fcd34d}
      #ww-shared-game .ww-vote-intro-title{font-size:clamp(30px,8vw,48px);font-weight:1000;line-height:1.05;margin:12px 0;text-shadow:0 4px 25px #0008}
      #ww-shared-game .ww-vote-intro-sub{font-size:13px;color:#dbeafe}
      @media(prefers-reduced-motion:reduce){#ww-shared-game .ww-vote-intro-card,#ww-shared-game .ww-vote-intro-icon{animation:none}}
      @keyframes wwVictoryIn{0%{opacity:0;transform:translateY(24px) scale(.88)}100%{opacity:1;transform:translateY(0) scale(1)}}
      @keyframes wwVictoryGlow{0%,100%{filter:drop-shadow(0 0 8px currentColor);transform:scale(1)}50%{filter:drop-shadow(0 0 28px currentColor);transform:scale(1.1)}}
      #ww-shared-game .ww-victory{position:fixed;inset:0;z-index:10001;display:flex;flex-direction:column;justify-content:center;overflow-y:auto;text-align:center;padding:24px 16px;border-radius:0;border:0;box-shadow:none;animation:wwVictoryIn .75s ease-out both}
      #ww-shared-game .ww-victory-village{color:#fff;background:radial-gradient(ellipse at 50% 0%,#fbbf24,#15803d 48%,#064e3b)}
      #ww-shared-game .ww-victory-wolf{color:#fff;background:radial-gradient(ellipse at 50% 0%,#991b1b,#450a0a 55%,#09090b)}
      #ww-shared-game .ww-victory-icon{font-size:68px;margin:12px auto;animation:wwVictoryGlow 2s ease-in-out infinite}
      #ww-shared-game .ww-victory h2{font-size:clamp(27px,7vw,42px);font-weight:1000;line-height:1.1;margin:10px 0;text-shadow:0 4px 18px #0006}
      #ww-shared-game .ww-victory p{font-size:12px;opacity:.9;margin:0 auto 18px;max-width:330px}
      #ww-shared-game .ww-victory-team,#ww-shared-game .ww-reveal-list{display:flex;justify-content:center;flex-wrap:wrap;gap:7px}
      #ww-shared-game .ww-winner-chip{padding:7px 10px;border-radius:999px;background:#0004;border:1px solid #ffffff40;font-size:11px;font-weight:800}
      #ww-shared-game .ww-reveal-title{font-size:9px;font-weight:900;letter-spacing:.2em;margin:18px 0 9px}
      #ww-shared-game .ww-reveal-list{display:grid;max-width:430px;margin:auto;gap:5px;text-align:left}
      #ww-shared-game .ww-reveal-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:8px;padding:8px 10px;border-radius:10px;background:#0003;font-size:10px}
      #ww-shared-game .ww-victory-button{width:100%;max-width:360px;margin:18px auto 0;padding:13px;border-radius:14px;background:#fff;color:#172033;font-weight:1000;font-size:12px}
      #ww-shared-game .ww-victory-wait{font-size:10px;margin-top:18px;opacity:.8}
      @media(prefers-reduced-motion:reduce){#ww-shared-game .ww-victory,#ww-shared-game .ww-victory-icon{animation:none}}
      #ww-shared-game .ww-player-card{min-height:108px;border:1px solid rgba(148,163,184,.24);background:linear-gradient(145deg,rgba(30,41,59,.9),rgba(8,13,25,.95));border-radius:16px;padding:10px 7px;color:#f8fafc;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center;transition:transform .15s,border-color .15s,background .15s}
      #ww-shared-game.ww-day .ww-player-card{background:linear-gradient(145deg,rgba(51,65,85,.88),rgba(15,23,42,.94))}
      #ww-shared-game .ww-player-card.ww-target{border-color:#fbbf24;box-shadow:0 0 0 2px rgba(251,191,36,.18),0 0 22px rgba(251,191,36,.12)}
      #ww-shared-game .ww-player-card.ww-dead{opacity:.4;filter:grayscale(1)}
      #ww-shared-game .ww-player-card:disabled{cursor:default}
      #ww-shared-game .ww-player-card:not(:disabled):active{transform:scale(.96)}
      #ww-shared-game .ww-voter-list{display:flex;flex-wrap:wrap;justify-content:center;gap:3px;min-width:0}
      #ww-shared-game .ww-voter-chip,#ww-shared-game .ww-voter-more{display:inline-block;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px 5px;border-radius:999px;background:rgba(59,130,246,.18);border:1px solid rgba(96,165,250,.28);color:#dbeafe;font-size:9px;font-weight:700;line-height:1.35}
      #ww-shared-game .ww-voter-more{background:rgba(148,163,184,.18);border-color:rgba(148,163,184,.25);color:#cbd5e1}
      #ww-shared-game .ww-voter-count{text-align:center;color:#94a3b8;font-size:9px;font-weight:800;line-height:1}
      #ww-shared-game.ww-day .ww-voter-chip{background:#dbeafe;border-color:#bfdbfe;color:#1e40af}
      #ww-shared-game.ww-day .ww-voter-more{background:#e2e8f0;border-color:#cbd5e1;color:#475569}
      #ww-shared-game.ww-day .ww-voter-count{color:#64748b}
      #ww-shared-game .ww-avatar{font-size:30px;line-height:1.15;filter:drop-shadow(0 3px 8px rgba(0,0,0,.4))}
      #ww-shared-game .ww-chat-log{height:210px;overflow-y:auto;overscroll-behavior:contain;background:rgba(2,6,15,.58);border:1px solid rgba(148,163,184,.16);border-radius:14px;padding:10px}
      #ww-shared-game .ww-chat-line{font-size:12px;line-height:1.55;padding:7px 9px;border-radius:10px;margin-bottom:6px;background:rgba(30,41,59,.56);overflow-wrap:anywhere}
      #ww-shared-game .ww-chat-line.ww-system{background:rgba(120,53,15,.22);color:#fde68a}
      #ww-shared-game .ww-chat-line.ww-private{background:rgba(136,19,55,.28);border:1px solid rgba(225,29,72,.2);color:#fecdd3}
      #ww-shared-game .ww-chat-line.ww-vote{background:rgba(30,64,175,.2)}
      #ww-shared-game .ww-input{min-width:0;flex:1;background:#050914;border:1px solid rgba(148,163,184,.3);border-radius:12px;padding:11px 12px;color:#fff;font-size:13px;outline:none}
      #ww-shared-game .ww-input:focus{border-color:#f59e0b}
      @media(min-width:640px){#ww-shared-game .ww-chat-log{height:250px}}
    `;document.head.appendChild(style);
  }
  function renderVictory(el,g,players){
    const village=g.winner==="villagers",title=village?"WARGA MENANG!":"WEREWOLF MENANG!",subtitle=village?"Desa berhasil membongkar seluruh penyusup.":"Malam telah menguasai desa. Werewolf mengalahkan warga.";
    const winners=players.filter(p=>village?p.role!=="werewolf":p.role==="werewolf");
    const panel=document.createElement("section");panel.className="ww-victory "+(village?"ww-victory-village":"ww-victory-wolf");panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");
    const icon=document.createElement("div");icon.className="ww-victory-icon";icon.textContent=village?"🏆":"🐺";panel.appendChild(icon);
    const kicker=document.createElement("div");kicker.textContent="VEXEL GAME • HASIL AKHIR";panel.appendChild(kicker);
    const heading=document.createElement("h2");heading.textContent=title;panel.appendChild(heading);
    const desc=document.createElement("p");desc.textContent=subtitle;panel.appendChild(desc);
    const teamTitle=document.createElement("div");teamTitle.className="ww-reveal-title";teamTitle.textContent="TIM PEMENANG";panel.appendChild(teamTitle);
    const team=document.createElement("div");team.className="ww-victory-team";winners.forEach(p=>{const chip=document.createElement("span");chip.className="ww-winner-chip";chip.textContent=(p.avatar||"👤")+" "+p.name;team.appendChild(chip);});panel.appendChild(team);
    const revealTitle=document.createElement("div");revealTitle.className="ww-reveal-title";revealTitle.textContent="IDENTITAS SELURUH PEMAIN";panel.appendChild(revealTitle);
    const list=document.createElement("div");list.className="ww-reveal-list";players.forEach(p=>{const row=document.createElement("div");row.className="ww-reveal-row";const name=document.createElement("span");name.textContent=(p.avatar||"👤")+" "+p.name;const role=document.createElement("strong");role.textContent=roleNames[p.role]||p.role||"Pemain";const state=document.createElement("small");state.textContent=p.alive?"HIDUP":"GUGUR";row.append(name,role,state);list.appendChild(row);});panel.appendChild(list);
    if(g.isHost){const reset=document.createElement("button");reset.id="ww-game-reset";reset.className="ww-victory-button";reset.textContent="MAIN LAGI • KEMBALI KE LOBBY";panel.appendChild(reset);}else{const wait=document.createElement("div");wait.className="ww-victory-wait";wait.textContent="Menunggu host memulai permainan berikutnya…";panel.appendChild(wait);}
    el.prepend(panel);
  }

  function renderSharedGame(data){
    const g=data.game,me=g.self,el=ensureGamePanel(),players=g.players||[],alive=players.filter(p=>p.alive),role=roleNames[me.role]||me.role,night=g.phase==="night",gameover=g.phase==="gameover";
    ensureGameTheme();
    el.className="fixed inset-0 z-[9999] overflow-y-auto text-white p-3 sm:p-5 "+(night?"ww-night":"ww-day");
    const discussion=g.phase==="day",voteIntro=g.phase==="vote_intro",voting=g.phase==="voting";
    const secondsTotal=night?60:discussion?60:voting?30:0;
    const phaseLabel=night?"MALAM":discussion?"DISKUSI":voteIntro?"BERSIAP VOTING":voting?"VOTING":"SELESAI";
    const actionAllowed=night&&me.alive&&["werewolf","seer","bodyguard","villager"].includes(me.role);
    const voteAllowed=voting&&!gameover&&me.alive;
    const selectedTarget=me.role==="villager"?(g.helpAction?.targetId||null):(g.nightActions?.self||null);
    const actionCopy=night?(me.role==="werewolf"?"Pilih kartu pemain untuk mengirim serangan.":me.role==="seer"?"Pilih kartu pemain untuk menerawang.":me.role==="bodyguard"?"Pilih kartu pemain yang ingin kamu lindungi.":me.role==="villager"?"Pilih satu pemain untuk kamu bantu secara rahasia. Bantuan tidak mengubah kemampuan atau hasil permainan.":"Kamu menunggu malam berlalu."):discussion?"Sesi diskusi 60 detik. Sampaikan pendapat di chat; voting belum dibuka.":voteIntro?"Diskusi selesai. Bersiap memilih pemain yang akan divoting.":voting?"Pilih satu pemain yang masih hidup. Waktu voting 30 detik.":"Permainan selesai.";
    el.innerHTML=`<div class="max-w-2xl mx-auto space-y-3 pb-6">
      <section class="ww-panel ww-panel-top p-4 sm:p-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div><div class="text-[10px] font-black tracking-[.22em] ${night?"text-rose-300":"text-amber-200"}">VEXEL GAME • WEREWOLF</div><h2 class="font-fantasy text-xl sm:text-2xl font-black tracking-wide">${gameover?"PERMAINAN SELESAI":(night?"🌙 MALAM MENCEKAM":"☀️ SIANG DI DESA")}</h2><div class="text-[11px] text-slate-300 mt-1">Ronde ${g.round} • ${alive.length} dari ${players.length} pemain masih hidup</div></div>
          <div class="text-right"><div class="text-[9px] uppercase tracking-widest text-slate-400">${voteIntro?"STATUS":"Waktu tersisa"}</div><div id="ww-phase-timer" class="font-black text-4xl sm:text-5xl tabular-nums ${night?"text-rose-300":"text-amber-200"}">${voteIntro?"SIAP":String(Math.floor(secondsTotal/60)).padStart(2,"0")+":"+String(secondsTotal%60).padStart(2,"0")}</div><div class="text-[9px] text-slate-400">${voteIntro?"VOTING SEGERA DIMULAI":phaseLabel+" • "+secondsTotal+" DETIK"}</div></div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div class="text-xs"><span class="text-slate-400">Peranmu:</span> <strong class="${me.role==="werewolf"?"text-rose-300":"text-amber-200"}">${escapeGameText(role)}</strong></div>
          <span class="rounded-full px-3 py-1 text-[10px] font-bold ${me.alive?"bg-emerald-950/70 text-emerald-300":"bg-slate-800 text-slate-400"}">${me.alive?"● MASIH HIDUP":"☠ GUGUR"}</span>
          ${g.wolvesFasting&&night&&me.role==="werewolf"?'<span class="text-[10px] text-rose-200">🤢 Werewolf terkena racun malam ini</span>':""}
        </div>
      </section>
      <section class="ww-panel p-3 sm:p-4 space-y-3">
        <div class="flex items-center justify-between gap-2"><div><h3 class="font-fantasy font-bold text-sm">${night?"🃏 KARTU PEMAIN • AKSI MALAM":voting?"🗳️ KARTU PEMAIN • PILIH SUARA":"🃏 KARTU PEMAIN • DESA"}</h3><p class="text-[10px] text-slate-400 mt-1">${escapeGameText(actionCopy)}</p></div><span class="text-[10px] text-slate-400">${players.length} kartu</span></div>
        <div id="ww-game-player-cards" class="grid grid-cols-3 sm:grid-cols-4 gap-2"></div>
        <div id="ww-action-feedback" class="text-[11px] text-amber-200 min-h-[16px]">${selectedTarget?"Aksi malammu sudah dikirim.":""}</div>
      </section>
      <section class="ww-panel p-3 sm:p-4 space-y-3">
        <div class="flex items-center justify-between gap-2"><div><h3 class="font-fantasy font-bold text-sm">💬 ${night?"CHAT RAHASIA":"CHAT DESA"}</h3><p class="text-[10px] text-slate-400 mt-1">${night?(me.role==="werewolf"?"Hanya Werewolf yang dapat membaca dan mengirim pesan di sini.":"Chat desa dikunci selama malam."):discussion?"Diskusi terbuka selama 60 detik. Chat dikunci saat voting dimulai.":voteIntro?"Diskusi telah ditutup. Voting segera dibuka.":"Sesi voting berlangsung 30 detik."}</p></div><span class="rounded-full px-2 py-1 text-[9px] font-bold ${night?"bg-rose-950 text-rose-200":"bg-emerald-950 text-emerald-200"}">${night?"🌙 RAHASIA":"☀️ TERBUKA"}</span></div>
        <div id="ww-game-chat-log" class="ww-chat-log" aria-live="polite"></div>
        ${!gameover&&me.alive&&(discussion||night&&me.role==="werewolf")?'<form id="ww-game-chat" class="flex gap-2"><input id="ww-game-chat-input" class="ww-input" maxlength="180" placeholder="'+(night?"Pesan rahasia untuk sesama Werewolf...":"Tulis pendapatmu kepada warga...")+'"><button class="rounded-xl px-4 bg-indigo-600 hover:bg-indigo-500 font-bold text-xs">Kirim</button></form>':""}
      </section>
    </div>`;
    if(voteIntro){
      const overlay=document.createElement("div");overlay.className="ww-vote-intro";overlay.innerHTML='<div class="ww-vote-intro-card"><div class="ww-vote-intro-icon">🗳️</div><div class="ww-vote-intro-small">DESA VEXEL GAME</div><div class="ww-vote-intro-title">WAKTUNYA VOTING!</div><div class="ww-vote-intro-sub">Pilih siapa yang kamu curigai</div></div>';el.appendChild(overlay);
    }
    if(phaseTimer)clearInterval(phaseTimer);phaseTimer=null;
    const updatePhaseTimer=()=>{const timer=$("ww-phase-timer");if(!timer||voteIntro)return;const left=Math.max(0,Number(g.deadline||0)-Date.now()),seconds=Math.ceil(left/1000),mins=Math.floor(seconds/60),secs=seconds%60;timer.textContent=String(mins).padStart(2,"0")+":"+String(secs).padStart(2,"0");timer.classList.toggle("text-rose-400",seconds<=15);timer.classList.toggle("text-rose-300",seconds>15&&night);timer.classList.toggle("text-amber-200",!night);};
    updatePhaseTimer();if(!gameover)phaseTimer=setInterval(updatePhaseTimer,250);
    const cards=$("ww-game-player-cards");
    players.forEach(p=>{
      const isSelf=p.id===me.id,isSelected=(night?selectedTarget===p.id:g.votes?.[me.id]===p.id),isWolfTeammate=night&&me.role==="werewolf"&&p.role==="werewolf",canTarget=!gameover&&!isSelf&&p.alive&&!isWolfTeammate&&(actionAllowed||voteAllowed);
      const knownRole=p.role?(roleNames[p.role]||p.role):null;
      const slot=document.createElement("div");slot.className="ww-player-slot min-w-0 flex flex-col gap-1.5";
      const b=document.createElement("button");b.type="button";b.className="ww-player-card w-full"+(!p.alive?" ww-dead":"")+(isSelected?" ww-target":"");b.disabled=!canTarget;
      const av=document.createElement("span");av.className="ww-avatar";av.textContent=p.avatar||"👤";
      const nm=document.createElement("span");nm.className="text-[11px] font-bold max-w-full truncate";nm.textContent=p.name+(isSelf?" (Kamu)":"");
      const state=document.createElement("span");state.className="text-[9px] "+(p.alive?"text-emerald-300":"text-slate-400");state.textContent=!p.alive?"Gugur":isSelected?(night?(me.role==="villager"?"Bantuan dikirim":"Aksi terkirim"):"Pilihanmu"):"Hidup";
      b.append(av,nm,state);
      if(knownRole){const rl=document.createElement("span");rl.className="text-[9px] text-amber-200";rl.textContent=knownRole;b.append(rl);}
      if(canTarget)b.onclick=()=>{const feedback=$("ww-action-feedback");if(night&&me.role==="villager"){const tasks=["mengantarkan persediaan makanan","membawakan kayu bakar","menyalakan lentera di rumahnya","membantu merapikan pagar rumahnya"];const task=tasks[Math.floor(Math.random()*tasks.length)];if(!confirm("Bantu "+p.name+" dengan tugas: "+task+"?\n\nBantuan ini hanya interaksi sosial dan tidak mengubah permainan."))return;if(feedback)feedback.textContent="Mengirim bantuan rahasia...";b.disabled=true;sendGameAction({type:"help",targetId:p.id,task}).then(()=>{const f=$("ww-action-feedback");if(f)f.textContent="Bantuan untuk "+p.name+" berhasil dikirim.";});return;}if(feedback)feedback.textContent=night?"Mengirim aksi ke server...":"Mengirim suara...";b.disabled=true;sendGameAction({type:night?"night":"vote",targetId:p.id}).then(()=>{const f=$("ww-action-feedback");if(f)f.textContent=night?"Aksi berhasil dikirim. Hasilnya diumumkan saat fajar.":"Suara berhasil dikirim.";});};
      slot.appendChild(b);
      if(voting){
        const voters=players.filter(v=>v.alive&&g.votes?.[v.id]===p.id);
        if(voters.length){
          const list=document.createElement("div");list.className="ww-voter-list";
          voters.slice(0,3).forEach(v=>{const chip=document.createElement("span");chip.className="ww-voter-chip";chip.textContent=v.name;list.appendChild(chip);});
          if(voters.length>3){const more=document.createElement("span");more.className="ww-voter-more";more.textContent="+"+(voters.length-3);list.appendChild(more);}
          const count=document.createElement("div");count.className="ww-voter-count";count.textContent=voters.length+" vote";list.setAttribute("aria-label",voters.length+" pemain memilih "+p.name);slot.appendChild(list);slot.appendChild(count);
        }
      }
      cards.appendChild(slot);
    });
    const chat=$("ww-game-chat-log");
    const notes=(g.privateNotes||[]).map(note=>({type:"private",text:note}));
    const visibleEvents=(g.events||[]).filter(ev=>ev.type!=="chat"||(night?ev.privateTo==="werewolf":!ev.privateTo));const events=[...visibleEvents.map(ev=>({type:ev.type,text:ev.text})),...notes].slice(-55);
    events.forEach(ev=>{const line=document.createElement("div");line.className="ww-chat-line"+(ev.type==="system"?" ww-system":ev.type==="private"||ev.type==="chat"&&night?" ww-private":ev.type==="vote"?" ww-vote":"");line.textContent=ev.text;chat.appendChild(line);});
    chat.scrollTop=chat.scrollHeight;
    const form=$("ww-game-chat");if(form)form.onsubmit=e=>{e.preventDefault();const input=$("ww-game-chat-input"),message=input.value.trim();if(message){input.value="";sendGameAction({type:"chat",message});}};
    if(gameover)renderVictory(el,g,players);
    const reset=$("ww-game-reset");if(reset)reset.onclick=async()=>{if(!confirm("Akhiri permainan dan kembali ke lobby?"))return;try{await request("/werewolf/reset",{method:"POST",body:"{}"});el.style.display="none";lastGameSignature="";await refresh();}catch(e){notify(e.message);}};
    el.style.display="block";
    if(!roleRevealShown&&!gameover){
      roleRevealShown=true;
      const roleInfo={
        werewolf:["🐺","WEREWOLF","#991b1b","#fca5a5"],
        seer:["🔮","PERAMAL","#4338ca","#c7d2fe"],
        bodyguard:["🛡️","PENJAGA","#0369a1","#bae6fd"],
        diseased:["🤒","PENYAKITAN","#047857","#a7f3d0"],
        hunter:["🏹","PEMBURU","#92400e","#fde68a"],
        tanner:["🃏","TANNER","#6d28d9","#ddd6fe"],
        villager:["🧑‍🌾","WARGA DESA","#475569","#e2e8f0"]
      };
      const info=roleInfo[me.role]||["🃏",String(role).toUpperCase(),"#334155","#e2e8f0"];
      const reveal=document.createElement("div");reveal.id="ww-role-reveal";reveal.style.cssText="position:fixed;inset:0;z-index:10060;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:20px;padding:22px;background:rgba(2,6,23,.94);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)";
      reveal.innerHTML='<div style="width:min(300px,82vw);aspect-ratio:3/4.2;padding:9px;border-radius:24px;background:linear-gradient(145deg,#fbbf24,#713f12 42%,#fcd34d);box-shadow:0 24px 90px rgba(0,0,0,.75),0 0 35px '+info[2]+'88;transform:perspective(900px) rotateY(-4deg);animation:wwRoleCardIn .65s cubic-bezier(.2,.8,.2,1) both"><div style="height:100%;display:flex;flex-direction:column;align-items:center;padding:14px;border:2px solid rgba(255,255,255,.55);border-radius:17px;background:radial-gradient(circle at 50% 38%,'+info[2]+',#080d1c 76%);color:white;overflow:hidden"><div style="width:100%;display:flex;justify-content:space-between;align-items:center;font-size:9px;letter-spacing:.2em;font-weight:900;color:#fde68a"><span>VEXEL GAME</span><span>ROLE CARD</span></div><div style="margin-top:18px;width:100%;height:65%;display:flex;align-items:center;justify-content:center;border:1px solid '+info[3]+'88;border-radius:13px;background:radial-gradient(circle,'+info[2]+'99,rgba(2,6,23,.2) 70%);box-shadow:inset 0 0 35px rgba(0,0,0,.35)"><div style="font-size:clamp(92px,28vw,132px);line-height:1;filter:drop-shadow(0 10px 14px rgba(0,0,0,.6))">'+info[0]+'</div></div><div style="margin-top:auto;width:100%;padding:13px 8px 8px;text-align:center;border-top:1px solid '+info[3]+'88"><div style="font-size:9px;letter-spacing:.35em;color:'+info[3]+';font-weight:900">KARTU PERAN</div><div style="margin-top:7px;font-size:clamp(22px,6vw,29px);font-weight:1000;letter-spacing:.06em;text-shadow:0 3px 12px #000">'+escapeGameText(info[1])+'</div></div></div></div><button id="ww-role-reveal-ok" style="width:min(300px,82vw);padding:15px 18px;border:1px solid #fbbf24;border-radius:15px;background:linear-gradient(90deg,#d97706,#fbbf24);color:#111827;font-weight:1000;font-size:14px;letter-spacing:.06em;box-shadow:0 8px 28px rgba(245,158,11,.25)">BUKA KARTU & MULAI</button><style>@keyframes wwRoleCardIn{0%{opacity:0;transform:perspective(900px) rotateY(35deg) scale(.72) translateY(35px)}100%{opacity:1;transform:perspective(900px) rotateY(-4deg) scale(1) translateY(0)}}</style>';
      document.body.appendChild(reveal);
      $("ww-role-reveal-ok").onclick=()=>reveal.remove();
    }
  }
  function showDayNightTransition(phase){
    const el=ensureGamePanel();if(!el)return;
    const isNight=phase==="night",overlay=document.createElement("div");
    overlay.className="ww-daynight-transition "+(isNight?"ww-transition-night":"ww-transition-day");
    overlay.innerHTML='<div class="ww-transition-scene"><div class="ww-transition-orb">'+(isNight?"🌙":"☀️")+'</div><div class="ww-transition-kicker">VEXEL GAME • WEREWOLF</div><div class="ww-transition-title">'+(isNight?"MALAM TELAH TIBA":"SIANG TELAH TIBA")+'</div><div class="ww-transition-sub">'+(isNight?"Bayangan mulai menyelimuti desa...":"Cahaya matahari menyinari desa...")+'</div></div>';
    document.body.appendChild(overlay);window.setTimeout(()=>overlay.remove(),2050);
  }
  async function refreshSharedGame(){if(gameBusy||!token)return;gameBusy=true;try{const d=await request("/werewolf/game");const g=d.game,phaseChanged=!!lastGamePhase&&(g.phase!==lastGamePhase||g.round!==lastGameRound);const sig=JSON.stringify([g.phase,g.round,g.events[g.events.length-1]?.id,g.votes,g.self,g.privateNotes]);if(sig!==lastGameSignature){lastGameSignature=sig;renderSharedGame(d);if(phaseChanged&&g.phase!=="vote_intro"&&g.phase!=="voting"){if(g.phase==="night"||g.phase==="day"){showDayNightTransition(g.phase);}else{const label=g.phase==="gameover"?"Permainan telah selesai.":"Menyiapkan ronde berikutnya...";flashLoading(label,950);}}}lastGamePhase=g.phase;lastGameRound=g.round;}catch(e){if(!/Permainan belum dimulai|sedang diperbarui pemain lain|Muat ulang sebentar/i.test(e.message))notify(e.message);}finally{gameBusy=false;}}
  function startGamePolling(){if(gamePollTimer)return;refreshSharedGame();gamePollTimer=setInterval(refreshSharedGame,700);}
  function renderState(s){latestState=s;const ps=s.players||[],bs=s.bots||[],me=ps.find(p=>p.id===s.selfId),room=s.room||{},cap=Number(room.capacity||12),total=ps.length+bs.length;joined=!!me;
    if($("lobby-slot-badge"))$("lobby-slot-badge").textContent=total+" / "+cap+" Pemain";if($("nav-status-text"))$("nav-status-text").textContent="Global Lobby • "+total+"/"+cap+" Pemain";
    const count=document.querySelector("#screen-login .bg-slate-950\\/90 strong");if(count)count.textContent=ps.length+" / "+cap+" Pemain manusia";
    const host=!!(me&&me.isHost),active=room.status==="active",controls=$("host-room-controls");if(controls)controls.classList.toggle("hidden",!host);const sel=$("room-capacity");if(sel){sel.value=String(cap);sel.disabled=!host||active;}document.querySelectorAll("#host-room-controls button").forEach(b=>b.disabled=!host||active);
    const intro=document.querySelector("#screen-lobby .border-b.border-slate-800 p");if(intro)intro.textContent=host?"Kamu adalah HOST ROOM. Atur kapasitas dan bot untuk mengisi slot yang belum ditempati manusia.":"Host mengatur kapasitas dan bot. Kamu dapat menekan Mulai Masuk Desa setelah siap."; 
    const grid=$("lobby-players-grid");if(grid){grid.innerHTML="";const roster=[...ps.map(p=>({...p,kind:"human"})),...bs.map(p=>({...p,kind:"bot"}))];for(let i=0;i<cap;i++){const p=roster[i],slot=document.createElement("div");slot.className=p?"relative bg-slate-950/90 border "+(p.isHost?"border-amber-500/60":"border-slate-800")+" rounded-2xl p-3 flex items-center gap-2.5 min-w-0":"bg-slate-950/30 border border-dashed border-slate-800/80 rounded-2xl p-3 flex items-center gap-2.5 text-slate-600";if(p){const av=document.createElement("span");av.className="text-2xl";av.textContent=p.avatar||"🤖";const d=document.createElement("div");d.className="min-w-0 flex-1";const nm=document.createElement("div");nm.className="text-xs font-bold text-white truncate";nm.textContent=p.nickname;const tag=document.createElement("span");tag.className="inline-block mt-1 px-1.5 py-0.5 rounded text-[9px] font-bold "+(p.isHost?"bg-amber-500/20 text-amber-300":p.kind==="bot"?"bg-indigo-500/20 text-indigo-300":p.isReady?"bg-emerald-500/20 text-emerald-300":"bg-slate-700 text-slate-300");tag.textContent=p.isHost?"HOST":p.kind==="bot"?"BOT PENGISI":p.isReady?"SIAP":"BELUM SIAP";d.append(nm,tag);slot.append(av,d);if(p.id===s.selfId){const you=document.createElement("b");you.className="text-[9px] text-amber-300";you.textContent="KAMU";slot.append(you);}}else{const n=document.createElement("span");n.className="w-7 h-7 rounded-full bg-slate-900 flex items-center justify-center text-xs font-bold";n.textContent=String(i+1);const label=document.createElement("span");label.className="text-xs";label.textContent="Slot Kosong";slot.append(n,label);}grid.append(slot);}}
    renderRoles(total);const ready=ps.filter(p=>p.isReady).length,allReady=ps.length>0&&ready===ps.length,start=$("btn-start-game");if(start){start.disabled=!me||active||total<5;start.classList.toggle("opacity-60",start.disabled);start.textContent=active?"DESA TELAH DIBUKA":host&&allReady?"MULAI PERMAINAN":me&&me.isReady?"BATAL SIAP":"SAYA SIAP";start.onclick=()=>host&&allReady?startSharedGame():setReady(!(me&&me.isReady));}
    const info=$("lobby-ready-info");if(info){info.textContent=active?"✓ Semua pemain manusia sudah siap. Room dibuka.":total<5?"⏳ Tambahkan "+(5-total)+" bot atau tunggu pemain manusia ("+total+"/5).":"⏳ "+ready+"/"+ps.length+" pemain manusia siap • "+bs.length+" bot mengisi slot. Menunggu semua pemain manusia siap.";info.classList.toggle("animate-pulse",!active);}
    if(active)startGamePolling();else{if(gamePollTimer)clearInterval(gamePollTimer);gamePollTimer=null;if(phaseTimer)clearInterval(phaseTimer);phaseTimer=null;const panel=$("ww-shared-game");if(panel)panel.style.display="none";lastGameSignature="";}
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