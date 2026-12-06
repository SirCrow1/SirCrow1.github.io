/* SUFFERANCE accounts + referrals + player name + stats (Supabase, Google sign-in only) */
(function(){
const SUPABASE_URL='https://qtkgagopbvmvpdgmvghz.supabase.co';
const SUPABASE_KEY='sb_publishable_yuGBDQKsZlJ0IR37wXMOMQ_rR_N8mR-';

// Remember a referral code from the link (?ref=abc12345) until the player is logged in
try{const r=new URLSearchParams(location.search).get('ref');if(r)localStorage.suff_ref=r.trim().toLowerCase()}catch(e){}

const $=s=>document.querySelector(s);
const say=m=>{try{toast(m)}catch(e){alert(m)}};
// ---------- settings: spectating + replays (both ON by default; the server copy is what other players are checked against) ----------
const prefs=()=>{const p=(typeof S!=='undefined'&&S&&S.prefs)||{};return{spec:p.spec!==false,rep:p.rep!==false}};
window.SUFF_prefs=prefs;
// the weekly leaderboard runs Monday 00:00 to Sunday 23:59 UTC; this must match _wk() in the SQL
function weekKey(){const d=new Date(),t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),dow=(new Date(t).getUTCDay()+6)%7;return new Date(t-dow*864e5).toISOString().slice(0,10)}
window.SUFF_weekKey=weekKey;
function weekResetText(){const d=new Date(),t=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),dow=(new Date(t).getUTCDay()+6)%7,end=t+(7-dow)*864e5,ms=Math.max(0,end-Date.now()),dd=Math.floor(ms/864e5),hh=Math.floor(ms%864e5/36e5),mm=Math.floor(ms%36e5/6e4);return (dd?dd+'d ':'')+hh+'h '+mm+'m'}
let sb=null,busy=false,profile={username:null,code:''},editing=false,isAdmin=false,roleName='unknown',diag='';

const GLOGO='<svg width="18" height="18" viewBox="0 0 48 48" style="flex:none"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>';

// ---------- UI ----------
function buildUI(){
  const gold=$('#gold');if(!gold||$('#acctbtn'))return;
  const b=document.createElement('button');
  b.id='acctbtn';b.type='button';b.textContent='👤 Account';
  b.className='bg-zinc-900 px-3 py-1.5 rounded border border-emerald-900/50 text-emerald-300 hover:bg-emerald-950 transition whitespace-nowrap';
  gold.parentNode.insertBefore(b,gold);
  document.body.insertAdjacentHTML('beforeend',`
  <style>
    #acct-modal button{cursor:pointer}
    #acct-google{width:100%;display:flex!important;align-items:center;justify-content:center;gap:10px;background:#fff!important;color:#111!important;font-weight:bold;padding:10px 16px;border-radius:6px;border:1px solid #d4d4d8!important}
    .acct-b{color:#fff!important;font-weight:bold;padding:7px 14px;border-radius:6px}
    .acct-in{width:100%;padding:8px;border-radius:6px;background:#0b0912;border:1px solid #3f3f46;color:#fff}
    .acct-stat{background:#0b0912;border:1px solid #27272a;border-radius:6px;padding:6px 8px}
    .acct-stat b{display:block;color:#facc15;font-size:16px}
  </style>
  <div id="acct-modal" style="display:none;position:fixed;inset:0;z-index:80;align-items:center;justify-content:center;background:rgba(0,0,0,.65);overflow:auto">
    <div style="background:#14101c;border:2px solid #34d399;border-radius:10px;padding:18px 22px;width:min(92vw,400px);max-height:92vh;overflow:auto;color:#e6dcc0;font:14px sans-serif">
      <div style="font:900 20px Cinzel,serif;color:#34d399;margin-bottom:10px">👤 Account</div>

      <div id="acct-out">
        <div id="acct-ref" style="font-size:12px;color:#fcd34d;margin-bottom:8px"></div>
        <button id="acct-google">${GLOGO}<span>Continue with Google</span></button>
      </div>

      <div id="acct-in" style="display:none">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
          <img id="acct-av" referrerpolicy="no-referrer" style="width:44px;height:44px;border-radius:50%;border:2px solid #34d399;display:none">
          <div style="min-width:0">
            <div id="acct-name" style="font:bold 18px sans-serif;color:#fff;overflow:hidden;text-overflow:ellipsis"></div>
            <div id="acct-mail" style="font-size:12px;color:#a1a1aa;overflow:hidden;text-overflow:ellipsis"></div>
          </div>
        </div>

        <div id="acct-namebox" style="display:none;margin-bottom:12px">
          <div id="acct-nameprompt" style="margin-bottom:4px;color:#fcd34d">Pick your player name (3-16 letters, numbers or _)</div>
          <div style="display:flex;gap:6px">
            <input id="acct-nameinput" class="acct-in" maxlength="16" placeholder="Player name" autocomplete="off">
            <button id="acct-namesave" class="acct-b" style="background:#059669">Save</button>
          </div>
        </div>
        <button id="acct-rename" class="acct-b" style="background:#3f3f46;margin-bottom:12px;display:none">✏️ Change name</button>

        <div style="font-weight:bold;color:#34d399;margin-bottom:6px">📊 Your stats</div>
        <div id="acct-stats" style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px"></div>
        <div id="acct-ranks" style="font-size:12px;color:#a1a1aa;margin-bottom:12px"></div>

        <div style="margin-bottom:12px">
          <button id="acct-lb" class="acct-b" style="background:#a16207;margin:0 6px 10px 0">🏆 All-time Leaderboard</button>
          <button id="acct-lbw" class="acct-b" style="background:#6d28d9;margin-bottom:10px">📅 Weekly Leaderboard</button>
          <div style="font-weight:bold;color:#34d399;margin-bottom:4px">🎟️ Gift code</div>
          <div style="display:flex;gap:6px"><input id="acct-code" class="acct-in" placeholder="Enter code" maxlength="24" autocomplete="off"><button id="acct-redeem" class="acct-b" style="background:#059669">Redeem</button></div>
        </div>

        <div id="acct-admin" style="display:none;border:1px solid #a16207;border-radius:8px;padding:10px;margin-bottom:12px;background:#1c1408">
          <div style="font-weight:bold;color:#facc15;margin-bottom:6px">🛠️ Admin tools</div>
          <button id="adm-unlock" class="acct-b" style="background:#7c3aed;margin:0 6px 6px 0">Unlock all shop items</button>
          <button id="adm-stock" class="acct-b" style="background:#0e7490;margin:0 6px 6px 0">Stock all run items (x99)</button>
          <button id="adm-deaths" class="acct-b" style="background:#991b1b;margin:0 6px 6px 0">Unlock all deaths &amp; moves</button>
          <button id="adm-pets" class="acct-b" style="background:#be185d;margin:0 6px 6px 0">Max pet bonds</button>
          <button id="adm-spam" class="acct-b" style="background:#4338ca;margin:0 6px 6px 0">Unlimited abilities: OFF</button>
          <button id="adm-sr1" class="acct-b" style="background:#0284c7;margin:0 6px 6px 0">♻️ Restore my broken streak</button>
          <button id="adm-sr2" class="acct-b" style="background:#0284c7;margin:0 6px 6px 0">↩️ Undo my last streak jump</button>
          <button id="adm-sr3" class="acct-b" style="background:#0284c7;margin:0 6px 6px 0">♻️ Refill my 3 restores</button>
          <div style="display:block;margin:2px 0 6px 0;color:#fde68a;font-size:12px">Streak power: type any day number (1-999)</div>
          <input id="adm-sn" type="number" min="1" max="999" value="30" style="width:80px;padding:8px;border-radius:6px;background:#0b0b12;border:1px solid #3f3f46;color:#fff;margin:0 6px 6px 0">
          <button id="adm-sj" class="acct-b" style="background:#d97706;margin:0 6px 6px 0">🔥 Jump: today's claim = Day N</button>
          <button id="adm-ss" class="acct-b" style="background:#b45309;margin:0 6px 6px 0">🔥 Set streak to N days now</button>
          <button id="adm-reset" class="acct-b" style="background:#450a0a;margin:0 6px 6px 0">Reset my save</button>
          <button id="adm-tele" class="acct-b" style="background:#0f766e;display:block;margin:0 0 6px 0">🌀 Teleport to puzzle rooms (test them)</button>
          <button id="adm-panel" class="acct-b" style="background:#ca8a04;display:block;margin:0 0 6px 0">👥 Open admin panel (players, codes)</button>
          <div style="margin-top:6px;font-size:12px;color:#fcd34d">Give gold (leave the name blank to give it to yourself)</div>
          <div style="display:flex;gap:6px;margin-top:4px">
            <input id="adm-target" class="acct-in" placeholder="Player name" maxlength="16" autocomplete="off">
            <input id="adm-amt" class="acct-in" type="number" min="1" value="1000" style="width:90px">
            <button id="adm-give" class="acct-b" style="background:#059669">Give</button>
            <button id="adm-take" class="acct-b" style="background:#b91c1c">Take</button>
          </div>
        </div>

        <div style="font-weight:bold;color:#34d399;margin-bottom:4px">🔒 Privacy</div>
        <label style="display:flex;align-items:flex-start;gap:8px;margin-bottom:6px;font-size:13px;cursor:pointer"><input type="checkbox" id="acct-spec" checked style="margin-top:3px"><span><b>👁 Spectating</b><br><span style="font-size:11px;color:#a1a1aa">Players who send you a quiz can watch you take it live.</span></span></label>
        <label style="display:flex;align-items:flex-start;gap:8px;margin-bottom:12px;font-size:13px;cursor:pointer"><input type="checkbox" id="acct-rep" checked style="margin-top:3px"><span><b>🎞️ Replays</b><br><span style="font-size:11px;color:#a1a1aa">Death &amp; kill replay buttons in your runs, and senders can replay your finished quizzes.</span></span></label>

        <div style="font-weight:bold;color:#34d399;margin-bottom:4px">🎁 Invite friends</div>
        <div style="margin-bottom:6px;font-size:13px">You get <b style="color:#facc15">1,000 gold</b>, they get <b style="color:#facc15">350 gold</b>.</div>
        <input id="acct-link" class="acct-in" readonly style="font-size:12px;margin-bottom:8px">
        <button id="acct-copy" class="acct-b" style="background:#a16207;margin-right:8px">Copy link</button>
        <button id="acct-logout" class="acct-b" style="background:#7f1d1d">Log out</button>
      </div>

      <div id="acct-diag" style="margin-top:10px;font-size:10px;color:#52525b"></div>
      <div style="margin-top:6px;text-align:right"><button id="acct-close" style="color:#a1a1aa;font-size:12px">Close</button></div>
    </div>
  </div>`);
  b.onclick=openModal;
  $('#acct-close').onclick=()=>$('#acct-modal').style.display='none';
  $('#acct-google').onclick=()=>sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});
  $('#acct-logout').onclick=async()=>{await cloudSave(true);stashAndClear();await sb.auth.signOut();profile={username:null,code:''};editing=false;isAdmin=false;roleName='unknown';if(spamT){clearInterval(spamT);spamT=null}render();say('Logged out');setTimeout(()=>location.reload(),300)};
  $('#acct-copy').onclick=()=>{const i=$('#acct-link');i.select();try{navigator.clipboard.writeText(i.value)}catch(e){document.execCommand('copy')}say('Invite link copied!')};
  $('#acct-rename').onclick=()=>{editing=true;render();$('#acct-nameinput').value=profile.username||'';$('#acct-nameinput').focus()};
  $('#adm-unlock').onclick=()=>admin(()=>applyTool('shopall',1),'Everything in the shop unlocked');
  $('#adm-stock').onclick=()=>admin(()=>{const h=shopS();for(const k in SHOP_ITEMS)h.inv[k]=99},'All run items stocked');
  $('#adm-deaths').onclick=()=>admin(()=>{
    S.seen=S.seen||{};
    for(const k of galKeys())S.seen[k]=S.seen[k]||1;   // every death, secret death and move (mv:0..)
    if(typeof galRender==='function'){try{galRender()}catch(e){}}
  },'All deaths and moves unlocked in the Gallery');
  $('#adm-give').onclick=()=>giveGold(1);
  $('#adm-take').onclick=()=>giveGold(-1);
  for(const id of ['#adm-target','#adm-amt']){$(id).addEventListener('keydown',e=>e.stopPropagation());$(id).addEventListener('keyup',e=>e.stopPropagation())}
  $('#acct-namesave').onclick=saveName;
  $('#acct-spec').onchange=()=>setPref('spec',$('#acct-spec').checked);
  $('#acct-rep').onchange=()=>setPref('rep',$('#acct-rep').checked);
  $('#acct-nameinput').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')saveName()});
  $('#acct-nameinput').addEventListener('keyup',e=>e.stopPropagation());
}
async function giveGold(sign){
  sign=sign===-1?-1:1;
  if(!isAdmin)return;
  const name=$('#adm-target').value.trim(),amt=Math.floor(Number($('#adm-amt').value));
  const self=!name||(profile.username&&name.toLowerCase()===profile.username.toLowerCase());
  if(!(amt>0&&amt<=(self?1e9:1000000)))return say('Enter an amount from 1 to '+(self?'1,000,000,000':'1,000,000'));
  if(self)return admin(()=>{S.gold=Math.max(0,S.gold+sign*amt)},(sign>0?'+':'-')+amt+' gold for you');
  const {data,error}=await sb.rpc(sign>0?'admin_give_gold':'admin_take_gold',{target_name:name,amount:amt});
  if(error)return say('Failed: '+error.message);
  if(data==='ok')say((sign>0?'🎁 Sent ':'💸 Removed ')+amt+' gold '+(sign>0?'to ':'from ')+name+' (applies next time they open the game logged in)');
  else if(data==='no_such_player')say('No player named "'+name+'"');
  else say('Could not do that: '+data);
}
async function claimGold(){
  try{
    const {data:amt,error}=await sb.rpc('claim_pending_gold');
    if(!error&&amt){
      S.gold=Math.max(0,S.gold+amt);save();
      const g=$('#gold');if(g)g.textContent='🪙 '+S.gold;
      try{shopGold()}catch(e){}
      say(amt>0?'🪙 +'+amt+' gold collected!':'🪙 An admin removed '+(-amt)+' gold');
    }
  }catch(e){console.error(e)}
}
function admin(fn,msg){
  if(!isAdmin)return;
  try{
    fn();save();
    const g=$('#gold');if(g)g.textContent='🪙 '+S.gold;
    try{shopGold()}catch(e){}try{shopRender()}catch(e){}
    say('🛠️ '+msg);render();
  }catch(e){console.error(e);say('Admin action failed')}
}
function openModal(){
  render();$('#acct-modal').style.display='flex';
  if(sb)sb.auth.getSession().then(({data:{session}})=>{
    if(session){claimGold();claimOps()}
    if(session&&(!profile.code||roleName==='unknown'))loadProfile().then(()=>{adminUnlock();render()});
  });
}

async function saveName(){
  const n=$('#acct-nameinput').value.trim();
  if(!/^[A-Za-z0-9_]{3,16}$/.test(n))return say('Name must be 3-16 letters, numbers or _');
  const {data,error}=await sb.rpc('set_username',{new_name:n});
  if(error)return say('Could not save name: '+error.message);
  if(data==='taken')return say('That name is taken, try another');
  if(data!=='ok')return say('Invalid name');
  profile.username=n;editing=false;say('Name saved!');render();
}

function statsHTML(){
  const st=(typeof S!=='undefined'&&S.st)||{},mem=(typeof S!=='undefined'&&S.mem)||{};
  const rows=[
    ['🪙 Gold',S.gold],
    ['⚔️ Runs played',mem.runs||0],
    ['🔥 Best streak',(st.bs||0)+' in a row'],
    ['🧩 Puzzles solved',Object.keys(st.sol||{}).length],
    ['🏁 Best run',(st.bp||0)+' puzzles'],
    ['📅 Best daily streak',(S.dly&&S.dly.b)||0]
  ];
  return rows.map(r=>`<div class="acct-stat">${r[0]}<b>${r[1]}</b></div>`).join('');
}

async function setPref(k,v){
  S.prefs=S.prefs||{};S.prefs[k]=!!v;try{save()}catch(e){}
  say(k==='spec'?(v?'👁 Spectating is ON: quiz senders can watch you.':'👁 Spectating is OFF: nobody can watch your quizzes.'):(v?'🎞️ Replays are ON.':'🎞️ Replays are OFF.'));
  try{if(sb){const r=prefs();await sb.rpc('set_privacy',{p_spec:r.spec,p_rep:r.rep})}}catch(e){}
}
function showPrefs(){const r=prefs(),a=$('#acct-spec'),b=$('#acct-rep');if(a)a.checked=r.spec;if(b)b.checked=r.rep}

async function render(){
  if(!sb)return;
  const {data:{session}}=await sb.auth.getSession();
  $('#acct-out').style.display=session?'none':'block';
  $('#acct-in').style.display=session?'block':'none';
  $('#acct-ref').textContent=localStorage.suff_ref?'🎁 Referral code applied: sign in with Google to get 350 gold!':'';
  if(!session){$('#acctbtn').textContent='👤 Account';return}
  const u=session.user,meta=u.user_metadata||{},av=$('#acct-av');
  const pic=meta.avatar_url||meta.picture||'';
  if(pic){av.src=pic;av.style.display='block'}else av.style.display='none';
  $('#acct-name').textContent=profile.username||'New player';
  $('#acct-mail').textContent=u.email||'';
  $('#acctbtn').textContent='👤 '+(profile.username||'Account');
  const needName=!profile.username;
  $('#acct-namebox').style.display=(needName||editing)?'block':'none';
  $('#acct-nameprompt').textContent=needName?'Welcome! Pick your player name (3-16 letters, numbers or _)':'New name (3-16 letters, numbers or _)';
  $('#acct-rename').style.display=(needName||editing)?'none':'inline-block';
  $('#acct-admin').style.display=isAdmin?'block':'none';
  $('#acct-diag').textContent='build v13-TELEPORT · role: '+roleName+' · save: '+String((S&&S.owner)||'none').slice(0,6)+' · acct: '+String(myId||'none').slice(0,6)+(diag?' · '+diag:'');
  $('#acct-stats').innerHTML=statsHTML();
  showPrefs();
  const ranks=Object.entries(S.best||{}).slice(0,6).map(([k,v])=>k+': '+v).join(' · ');
  $('#acct-ranks').textContent=ranks?'🏆 Best ranks: '+ranks:'';
  $('#acct-link').value=profile.code?location.origin+location.pathname+'?ref='+profile.code:'Loading…';
}

async function loadProfile(){
  try{
    diag='';
    let p=null;
    for(const cols of ['referral_code,username,banned','referral_code,username','referral_code']){
      const r=await sb.from('profiles').select(cols).maybeSingle();
      if(!r.error){p=r.data;break}
      diag='profile: '+r.error.message;
    }
    if(p){profile.code=p.referral_code;profile.username=p.username||null;profile.banned=!!p.banned}
    try{const pr=await sb.from('profiles').select('spectate_ok,replay_ok').maybeSingle();
      if(!pr.error&&pr.data){S.prefs=S.prefs||{};S.prefs.spec=pr.data.spectate_ok!==false;S.prefs.rep=pr.data.replay_ok!==false;try{save()}catch(e){}}}catch(e){}
    const {data:r,error:re}=await sb.from('user_roles').select('role').maybeSingle();
    if(re)diag+=' role: '+re.message;
    roleName=r?r.role:'unknown';
    isAdmin=roleName==='admin';
  }catch(e){diag='load failed: '+e.message}
}
function adminUnlock(){
  // intentionally empty: nothing is given automatically any more. Use the admin buttons.
}

// ---------- one save per account (the game keeps its save in the browser) ----------
const MAIN='sufference_save_v14';
function stashAndClear(){   // on logout: keep a copy of this account's save (the save itself stays in place)
  try{
    const o=(S&&S.owner)||localStorage.suff_owner;
    if(o)localStorage['suff_save_'+o]=localStorage[MAIN]||JSON.stringify(S);
  }catch(e){}
}
function switchOwner(uid){  // returns true if it swapped saves and is reloading the page
  try{
    // the owner is written INSIDE the save itself (S.owner), so any copy of a save knows whose it is
    const owner=(S&&S.owner)||localStorage.suff_owner||null;
    if(!owner||owner===uid){
      const stash=localStorage['suff_save_'+uid];
      const blank=!S.owner&&!S.shop&&!(S.mem&&S.mem.runs)&&!Object.keys(S.seen||{}).length&&!(S.st&&S.st.tot);
      if(blank&&stash&&stash.length>20){   // earlier versions cleared the save on logout: bring this account's progress back
        localStorage[MAIN]=stash;localStorage.removeItem('suff_save_'+uid);localStorage.suff_owner=uid;
        location.reload();return true;
      }
      if(S.owner!==uid){S.owner=uid;save()}
      localStorage.suff_owner=uid;
      return false;     // first account on this browser adopts the existing save
    }
    localStorage['suff_save_'+owner]=localStorage[MAIN]||JSON.stringify(S);   // park the other account's save
    const mine=localStorage['suff_save_'+uid];
    if(mine)localStorage[MAIN]=mine;else localStorage.removeItem(MAIN);       // this account's own save, or a fresh start
    localStorage.suff_owner=uid;
    location.reload();
    return true;
  }catch(e){return false}
}

// ---------- after login: redeem referral, collect gold, load profile ----------
async function afterLogin(){
  if(busy)return;busy=true;
  try{
    const ref=localStorage.suff_ref;
    if(ref){
      const {data}=await sb.rpc('redeem_referral',{code:ref});
      if(data!=='not_logged_in')delete localStorage.suff_ref;
      if(data==='ok')say('🎁 Referral accepted! 350 gold on the way');
      else if(data==='invalid_code')say('That referral code is not valid');
      else if(data==='own_code')say("You can't use your own referral code");
    }
    const {data:{session}}=await sb.auth.getSession();myId=session?session.user.id:null;
    if(myId&&switchOwner(myId))return;
    if(myId&&await cloudSync()){busy=false;return}
    await claimGold();
    await claimOps();
    await loadProfile();
    await loadConfig();
    if(profile.banned){say('This account has been banned.');await sb.auth.signOut();profile={username:null,code:''};isAdmin=false;roleName='unknown';busy=false;render();return}
    adminUnlock();
    syncSpam();
    syncStats();
  }catch(e){console.error(e)}
  busy=false;
  await render();
  if(pfTabOn())profileTabOpen();
  if(localStorage.suff_notice){say(localStorage.suff_notice);delete localStorage.suff_notice}
  if(!profile.username)openModal();   // first login: ask for a name
}

// ================= v5: leaderboard, gift codes, admin panel, extra admin tools =================
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let myId=null,admTab='players',spamT=null,lbScope='all',lbSort='solved';

function badgeFlags(){
  const st=S.st||{},b=S.badges||{};
  const seenN=countSeen(deathKeys()),moveN=countSeen(MOVEKEYS());
  const lairN=Object.keys(st.lairs||{}).filter(k=>+k>=6&&+k<=25).length;
  const items=['orb','fav','shield','phx','key'].every(k=>st.items&&st.items[k]);
  let bond=false;try{bond=!!(window.PBOND&&window.PBOND.top()>=10)}catch(e){}
  return [seenN>=deathKeys().length,moveN>=MOVEKEYS().length,!!st.adr,!!st.nd,!!st.sp,(st.bs||0)>=10,!!st.pm,!!st.ng,!!(b.good&&b.bad),lairN>=20,bond,items,!!st.fr];
}
function badgeCount(){return badgeFlags().filter(Boolean).length}
function achKeys(){let k=[];try{const f=badgeFlags();k=ACH.filter((a,i)=>f[i]).map(a=>a[0])}catch(e){}
  try{if(window.myAchList)k=k.concat(window.myAchList().filter(a=>a.done).map(a=>a.id))}catch(e){}   // animal, mount and streak achievements
  return k}
function statsBlob(){
  const h=S.shop||{},own=h.own||{},eq=h.eq||{};
  const cnt=p=>Object.keys(own).filter(k=>k.startsWith(p)&&own[k]).length;
  return {gold:S.gold|0,deaths:countSeen(deathKeys()),deathsMax:deathKeys().length,badges:badgeCount(),badgesMax:13,ach:achKeys(),
    pets:cnt('pet'),skins:cnt('skin'),blades:cnt('wpn'),daily:(S.dly&&S.dly.b)||0,eq:{pet:eq.pet||null,skin:eq.skin||null,blade:eq.wpn||null,sm:(eq.sm&&own['sm'+eq.sm])?eq.sm:null}};
}
async function syncStats(){
  try{
    if(!sb)return;
    const st=S.st||{};
    const wk=(S.wk&&S.wk.w===weekKey())?(S.wk.bs|0):0;
    await sb.rpc('sync_stats',{p_streak:st.bs||0,p_solved:Object.keys(st.sol||{}).length,p_runs:(S.mem&&S.mem.runs)||0,p_wk_streak:wk});
    await sb.rpc('sync_profile',{p:statsBlob()});
  }catch(e){}
}

function buildExtra(){
  const BOX='background:#14101c;border:2px solid #facc15;border-radius:10px;padding:18px 22px;width:min(94vw,520px);max-height:90vh;overflow:auto;color:#e6dcc0;font:14px sans-serif';
  const WRAP='display:none;position:fixed;inset:0;z-index:85;align-items:center;justify-content:center;background:rgba(0,0,0,.7)';
  document.body.insertAdjacentHTML('beforeend',`
  <div id="lb-modal" style="${WRAP}"><div style="${BOX}">
    <div id="lb-title" style="font:900 20px Cinzel,serif;color:#facc15;margin-bottom:8px">🏆 All-time Leaderboard</div>
    <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
      <button class="acct-b lb-tab" data-sort="solved" style="background:#3f3f46">🧩 Solved</button>
      <button class="acct-b lb-tab" data-sort="streak" style="background:#3f3f46">🔥 Streak</button>
      <button class="acct-b lb-tab" data-sort="runs" style="background:#3f3f46">⚔️ Runs</button>
      <button class="acct-b lb-tab" data-sort="players" style="background:#3f3f46">👥 Players</button>
    </div>
    <div id="lb-body"></div>
    <div style="margin-top:10px;text-align:right"><button id="lb-close" style="color:#a1a1aa;font-size:12px">Close</button></div>
  </div></div>

  <div id="pf-modal" style="${WRAP};z-index:90"><div style="${BOX}">
    <div id="pf-body"></div>
    <div style="margin-top:10px;text-align:right"><button id="pf-close" style="color:#a1a1aa;font-size:12px">Close</button></div>
  </div></div>

  <div id="adm-modal" style="${WRAP}"><div style="${BOX}">
    <div style="font:900 20px Cinzel,serif;color:#facc15;margin-bottom:8px">🛠️ Admin panel</div>
    <div style="display:flex;gap:6px;margin-bottom:8px">
      <button class="acct-b adm-tab" data-tab="players" style="background:#3f3f46">👥 Players</button>
      <button class="acct-b adm-tab" data-tab="codes" style="background:#3f3f46">🎟️ Gift codes</button>
      <button class="acct-b adm-tab" data-tab="items" style="background:#3f3f46">🎒 Items</button>
      <button class="acct-b adm-tab" data-tab="daily" style="background:#3f3f46">📅 Daily</button>
      <button class="acct-b adm-tab" data-tab="shopcfg" style="background:#3f3f46">🛒 Shop</button>
    </div>
    <div id="adm-body"></div>
    <div style="margin-top:10px;text-align:right"><button id="adm-close" style="color:#a1a1aa;font-size:12px">Close</button></div>
  </div></div>`);

  for(const id of ['#lb-modal','#adm-modal','#acct-modal']){
    const m=$(id);m.addEventListener('keydown',e=>e.stopPropagation());m.addEventListener('keyup',e=>e.stopPropagation());
  }
  $('#lb-close').onclick=()=>$('#lb-modal').style.display='none';
  $('#pf-close').onclick=()=>$('#pf-modal').style.display='none';
  $('#lb-body').addEventListener('click',e=>{const r=e.target.closest('[data-view]');if(r)viewPlayer(r.dataset.view)});
  $('#adm-close').onclick=()=>$('#adm-modal').style.display='none';
  document.querySelectorAll('.lb-tab').forEach(b=>b.onclick=()=>showLB(b.dataset.sort));
  document.querySelectorAll('.adm-tab').forEach(b=>b.onclick=()=>{admTab=b.dataset.tab;admLoad()});
  $('#acct-lb').onclick=()=>{lbScope='all';showLB('solved')};
  $('#acct-lbw').onclick=()=>{lbScope='week';showLB('solved')};
  $('#acct-code').addEventListener('keydown',e=>{if(e.key==='Enter')redeemCode()});
  $('#acct-redeem').onclick=redeemCode;
  $('#adm-panel').onclick=openAdmin;
  $('#adm-body').addEventListener('click',admClick);
  $('#adm-body').addEventListener('click',cfgClick);
  $('#adm-body').addEventListener('change',e=>{if(e.target.id==='it-cat')fillItemKeys();else if(e.target.id==='it-key'){const c=$('#it-cat').value,k=$('#it-key').value;$('#it-amt').style.display=(c==='item'||c==='treat'||(c==='tool'&&(k==='jumpstreak'||k==='setstreak')))?'block':'none'}});

  $('#adm-pets').onclick=()=>admin(()=>applyTool('bonds',1),'All pet bonds maxed');
  const sn=()=>Math.max(1,Math.min(999,Math.floor(+$('#adm-sn').value)||1));
  $('#adm-sj').onclick=()=>admin(()=>{if(window.DLY&&window.DLY.jump)window.DLY.jump(sn())},'Streak jumped');
  $('#adm-ss').onclick=()=>admin(()=>{if(window.DLY&&window.DLY.setStreak)window.DLY.setStreak(sn())},'Streak set');
  $('#adm-sr1').onclick=()=>admin(()=>{if(!(window.DLY&&window.DLY.adminRestore&&window.DLY.adminRestore()))toast('Your streak is not broken, nothing to restore.')},'Streak restore requested');
  $('#adm-sr2').onclick=()=>admin(()=>{if(!(window.DLY&&window.DLY.undoJump&&window.DLY.undoJump()))toast('No streak jump to undo.')},'Undo jump requested');
  $('#adm-sr3').onclick=()=>admin(()=>{if(window.DLY&&window.DLY.refillRestores){window.DLY.refillRestores();toast('♻️ Streak restores refilled to 3.')}},'Restores refilled');
  $('#adm-spam').onclick=()=>{if(!isAdmin)return;S.unlimAb=S.unlimAb?0:1;save();syncSpam()};
  $('#adm-reset').onclick=()=>{
    if(!isAdmin)return;
    if(!confirm('Reset YOUR save? Gold, decks, progress and shop items in this browser will be wiped (a backup copy is kept in the browser). Continue?'))return;
    doReset();
  };
}

// ---------- gift codes (players) ----------
async function redeemCode(){
  const c=$('#acct-code').value.trim();
  if(!c)return;
  const {data,error}=await sb.rpc('redeem_code',{p_code:c});
  if(error)return say('Could not redeem: '+error.message);
  const msg={invalid:'That code is not valid',expired:'That code has expired',used_up:'That code has been fully used',already_used:'You already used that code',banned:'This account is banned',not_logged_in:'Log in first'};
  if(typeof data==='string'&&data.startsWith('ok:')){
    say('🎟️ Code accepted! +'+data.slice(3)+' gold');$('#acct-code').value='';await claimGold();render();
  }else say(msg[data]||'Could not redeem that code');
}

// ---------- leaderboard ----------
async function showLB(sort){
  sort=sort||'solved';lbSort=sort;
  $('#lb-modal').style.display='flex';
  $('#lb-body').textContent='Loading…';
  $('#lb-title').textContent=lbScope==='week'?'📅 Weekly Leaderboard':'🏆 All-time Leaderboard';
  document.querySelector('.lb-tab[data-sort="players"]').style.display=lbScope==='week'?'none':'';
  document.querySelectorAll('.lb-tab').forEach(b=>b.style.opacity=(b.dataset.sort===sort)?'1':'.7');
  await syncStats();
  await loadBadges();
  if(sort==='players'){
    const {data,error}=await sb.rpc('get_players');
    if(error){$('#lb-body').textContent='Could not load: '+error.message;return}
    $('#lb-body').innerHTML=(data&&data.length)?data.map(r=>
      `<div data-view="${esc(r.uname)}" style="cursor:pointer;display:flex;justify-content:space-between;padding:6px 8px;border-bottom:1px solid #27272a;${r.featured?'background:#2a1f05;':''}${r.uname===profile.username?'outline:1px solid #34d399;':''}"><span>${r.featured?'⭐ ':''}<b style="color:${r.featured?'#facc15':'#fff'}">${esc(r.uname)}</b>${pfBadges(r.uname)}</span><span style="color:#a1a1aa;font-size:12px">${r.solved} puzzles · best streak ${r.streak}</span></div>`
    ).join(''):'<div style="color:#a1a1aa">No players yet.</div>';
    return;
  }
  const weekly=lbScope==='week';
  const {data,error}=await sb.rpc(weekly?'get_leaderboard_weekly':'get_leaderboard',{sort_by:sort});
  if(error){$('#lb-body').textContent='Could not load: '+(/does not exist|schema cache/i.test(error.message)&&weekly?'run the Part 5 SQL (weekly leaderboard) in Supabase first.':error.message);return}
  const unit={solved:'puzzles',streak:'in a row',runs:'runs'}[sort]||'';
  const note=weekly?`<div style="font-size:12px;color:#fcd34d;margin-bottom:6px">📅 Weekly board · resets in <b>${weekResetText()}</b> (Monday 00:00 UTC). Only this week's runs and scores count. Badges, pets and your all-time stats are never reset.</div>`:'';
  $('#lb-body').innerHTML=note+((data&&data.length)?data.map((r,i)=>
    `<div data-view="${esc(r.uname)}" style="cursor:pointer;display:flex;justify-content:space-between;padding:6px 8px;border-bottom:1px solid #27272a;${r.uname===profile.username?'background:#052e22;':''}"><span>${['🥇','🥈','🥉'][i]||(i+1)+'.'} ${esc(r.uname)}</span><b style="color:#facc15">${r[sort]||0} ${unit}</b></div>`
  ).join(''):`<div style="color:#a1a1aa">${weekly?'Nobody has scored this week yet. Be the first!':'No players on the board yet.'}</div>`);
}

// ================= v15: game config (daily streak rewards + shop prices), admin only =================
// Everything pickable is read LIVE from the game's own tables, so new items/swords/skins show up by themselves.
window.GCFG=window.GCFG||{daily:{},prices:{},hidden:{}};
const PRICE_DEF={};
function priceTargets(){
  const out=[];
  const add=(pre,O,grp)=>{if(O)for(const k in O)out.push({key:pre+k,o:O[k],grp,n:O[k].n||k})};
  add('item:',typeof SHOP_ITEMS!=='undefined'?SHOP_ITEMS:null,'🎒 Run items');
  add('skin:',typeof SKINS!=='undefined'?SKINS:null,'🛡️ Armor skins');
  add('wpn:',typeof WPNS!=='undefined'?WPNS:null,'🗡️ Swords / blades');
  add('pet:',typeof PETS!=='undefined'?PETS:null,'🐾 Pets');
  add('sm:',typeof SMOVES!=='undefined'?SMOVES:null,'✨ Special moves');
  if(typeof PSKINS!=='undefined')for(const pet in PSKINS)for(const s of PSKINS[pet])
    out.push({key:'ps:'+pet+':'+s.id,o:s,grp:'🎨 Pet skins',n:((typeof PETS!=='undefined'&&PETS[pet])?PETS[pet].n:pet)+' → '+s.n});
  return out;
}
function applyPrices(){
  for(const t of priceTargets()){
    if(!(t.key in PRICE_DEF))PRICE_DEF[t.key]=t.o.p||0;
    const v=window.GCFG.prices[t.key];
    t.o.p=(v===undefined||v===null)?PRICE_DEF[t.key]:Math.max(0,Math.floor(+v)||0);
  }
}
async function loadConfig(){
  try{
    const {data,error}=await sb.rpc('get_config');
    if(error||!data||typeof data!=='object')return;
    window.GCFG={daily:(data.daily&&typeof data.daily==='object')?data.daily:{},prices:(data.prices&&typeof data.prices==='object')?data.prices:{},hidden:(data.hidden&&typeof data.hidden==='object')?data.hidden:{}};
    applyPrices();
    try{shopRender()}catch(e){}
    try{window.dlyRender&&window.dlyRender()}catch(e){}
  }catch(e){console.error(e)}
}
async function cfgSave(key,val){
  const {data,error}=await sb.rpc('admin_set_config',{p_key:key,p_value:val});
  if(error){say('Save failed: '+error.message);return false}
  if(data!=='ok'){say('Save failed: '+data+(data==='bad_key'||data==='not_admin'?'':' (did you run PART 6 of the SQL?)'));return false}
  return true;
}
const cEsc=s=>esc(String(s));
const iName=k=>(typeof SHOP_ITEMS!=='undefined'&&SHOP_ITEMS[k])?SHOP_ITEMS[k].n:k;
const sName=k=>(typeof SKINS!=='undefined'&&SKINS[k])?SKINS[k].n:k;
const wName=k=>(typeof WPNS!=='undefined'&&WPNS[k])?WPNS[k].n:k;
function psFind(x){const p=String(x).split(':');const l=typeof PSKINS!=='undefined'&&PSKINS[p[0]];const s=l&&l.find(y=>y.id==p[1]);return s?{pet:p[0],id:p[1],s}:null}
const psName=x=>{const o=psFind(x);return o?((typeof PETS!=='undefined'&&PETS[o.pet])?PETS[o.pet].n:o.pet)+' → '+o.s.n:x};
function psOptions(){const o=[];if(typeof PSKINS!=='undefined')for(const pet in PSKINS)for(const s of PSKINS[pet])o.push([pet+':'+s.id,psName(pet+':'+s.id)]);return o}

// ---- Daily rewards editor ----
let dd=null;
function effDay(n){
  const c=window.GCFG.daily[n];
  if(c)return{day:n,g:Math.floor(+c.g)||0,items:{...(c.items||{})},wpn:[...(c.wpn||[])],skn:[...(c.skn||[])],ps:[...(c.ps||[])],custom:true};
  const r=window.DLY?window.DLY.reward(n):{g:0,items:{}};   // no override saved for this day, so this is the built-in default
  return{day:n,g:r.g,items:{...r.items},wpn:[...(r.wpn||[])],skn:[...(r.skn||[])],ps:[...(r.ps||[])],custom:false};
}
function daySummary(e){
  const p=['🪙'+e.g];
  for(const k in e.items)p.push((e.items[k]>1?e.items[k]+'× ':'')+iName(k));
  for(const k of e.wpn)p.push(wName(k));
  for(const k of (e.skn||[]))p.push(sName(k));
  for(const x of e.ps)p.push(psName(x));
  return p.join(' + ');
}
function renderDaily(n,keep){
  if(!keep||!dd||dd.day!==n)dd=effDay(n||(dd&&dd.day)||1);
  const chip=(t,k,label)=>`<span style="display:inline-flex;gap:4px;align-items:center;background:#27272a;border-radius:999px;padding:2px 8px;margin:0 4px 4px 0;font-size:12px">${cEsc(label)} <button data-cf="dl-rm" data-t="${t}" data-k="${cEsc(k)}" style="color:#f87171">✕</button></span>`;
  const sel=(id,opts)=>`<select id="${id}" class="acct-in" style="flex:1;min-width:0">${opts.map(o=>`<option value="${cEsc(o[0])}">${cEsc(o[1])}</option>`).join('')}</select>`;
  const itemOpts=typeof SHOP_ITEMS!=='undefined'?Object.entries(SHOP_ITEMS).map(([k,v])=>[k,v.n]):[];
  const sknOpts=typeof SKINS!=='undefined'?Object.entries(SKINS).map(([k,v])=>[k,v.n]):[];
  const wpnOpts=typeof WPNS!=='undefined'?Object.entries(WPNS).map(([k,v])=>[k,v.n]):[];
  const grid=Array.from({length:30},(_,i)=>{const d=i+1,c=!!window.GCFG.daily[d];
    return `<button data-cf="dl-day" data-d="${d}" title="${cEsc(daySummary(effDay(d)))}" style="padding:4px 0;border-radius:5px;font-size:12px;background:${d===dd.day?'#a16207':c?'#78350f':'#27272a'};color:#fff;outline:${c?'1px solid #f59e0b':'none'}">${d}</button>`}).join('');
  $('#adm-body').innerHTML=`<div style="font-weight:bold;color:#facc15;margin-bottom:4px">📅 Daily streak rewards (days 1-30)</div>
    <div style="font-size:12px;color:#a1a1aa;margin-bottom:6px">Orange days are customised; the rest use the game's default. Players get the new rewards the next time they open the game logged in. Days past 30 keep the default.</div>
    <div style="display:grid;grid-template-columns:repeat(10,1fr);gap:4px;margin-bottom:10px">${grid}</div>
    <div style="border:1px solid #a16207;border-radius:8px;padding:8px;background:#1c1408">
      <div style="color:#fcd34d;font-weight:bold;margin-bottom:6px">Day ${dd.day} ${dd.custom?'<span style="color:#f59e0b;font-size:12px">(custom)</span>':'<span style="color:#71717a;font-size:12px">(default)</span>'}</div>
      <div style="font-size:12px;color:#a1a1aa">Gold</div>
      <input id="dl-g" class="acct-in" type="number" min="0" max="1000000" value="${dd.g}" style="margin-bottom:8px">
      <div style="font-size:12px;color:#a1a1aa">Run items</div>
      <div style="display:flex;gap:6px;margin-bottom:4px">${sel('dl-item',itemOpts)}<input id="dl-iq" class="acct-in" type="number" min="1" max="99" value="1" style="width:64px"><button class="acct-b" data-cf="dl-additem" style="background:#059669">Add</button></div>
      <div style="font-size:12px;color:#a1a1aa;margin-top:6px">Swords</div>
      <div style="display:flex;gap:6px;margin-bottom:4px">${sel('dl-wpn',wpnOpts)}<button class="acct-b" data-cf="dl-addwpn" style="background:#059669">Add</button></div>
      <div style="font-size:12px;color:#a1a1aa;margin-top:6px">Armor skins</div>
      <div style="display:flex;gap:6px;margin-bottom:4px">${sel('dl-skn',sknOpts)}<button class="acct-b" data-cf="dl-addskn" style="background:#059669">Add</button></div>
      <div style="font-size:12px;color:#a1a1aa;margin-top:6px">Pet skins</div>
      <div style="display:flex;gap:6px;margin-bottom:8px">${sel('dl-ps',psOptions())}<button class="acct-b" data-cf="dl-addps" style="background:#059669">Add</button></div>
      <div style="font-size:12px;color:#a1a1aa;margin-bottom:4px">This day gives:</div>
      <div id="dl-list" style="margin-bottom:8px">${Object.keys(dd.items).map(k=>chip('item',k,(dd.items[k]>1?dd.items[k]+'× ':'')+iName(k))).join('')}${dd.wpn.map(k=>chip('wpn',k,wName(k))).join('')}${(dd.skn||[]).map(k=>chip('skn',k,sName(k))).join('')}${dd.ps.map(k=>chip('ps',k,psName(k))).join('')}${(!Object.keys(dd.items).length&&!dd.wpn.length&&!(dd.skn||[]).length&&!dd.ps.length)?'<span style="font-size:12px;color:#71717a">Gold only</span>':''}</div>
      <button class="acct-b" data-cf="dl-save" style="background:#059669;margin-right:6px">💾 Save day ${dd.day}</button>
      <button class="acct-b" data-cf="dl-reset" style="background:#7f1d1d">Reset to default</button>
    </div>`;
}
async function dailySave(del){
  if(!dd)return;
  const d={...window.GCFG.daily};
  if(del)delete d[dd.day];
  else{
    const g=Math.floor(Number($('#dl-g').value));
    if(!Number.isFinite(g)||g<0||g>1000000)return say('Gold must be 0 to 1,000,000');
    dd.g=g;d[dd.day]={g,items:dd.items,wpn:dd.wpn,skn:dd.skn||[],ps:dd.ps};
  }
  if(!await cfgSave('daily',d))return;
  window.GCFG.daily=d;
  try{window.dlyRender&&window.dlyRender()}catch(e){}
  say(del?'Day '+dd.day+' reset to default':'Day '+dd.day+' saved');
  renderDaily(dd.day);
}

// ---- Shop price editor ----
function renderShopCfg(){
  applyPrices();
  const groups={};
  for(const t of priceTargets())(groups[t.grp]=groups[t.grp]||[]).push(t);
  const order=['🎨 Pet skins',...Object.keys(groups).filter(g=>g!=='🎨 Pet skins')];
  $('#adm-body').innerHTML=`<div style="font-weight:bold;color:#facc15;margin-bottom:4px">🛒 Shop prices</div>
    <div style="font-size:12px;color:#a1a1aa;margin-bottom:8px">Everything below is read live from the game. <b>Pet skins:</b> tick <b>in shop</b> to list a skin (it shows on that pet's card, only for players who own that pet), untick to remove it. Players who already own a removed skin keep it. Price above 0 = for sale, 0 = free. Changing a price to its default removes the override.</div>
    <button class="acct-b" data-cf="shop-save" style="background:#059669;margin:0 6px 8px 0">💾 Save prices</button>
    <button class="acct-b" data-cf="shop-reset" style="background:#7f1d1d;margin-bottom:8px">Reset ALL to defaults</button>`
    +order.filter(g=>groups[g]).map(g=>`<div style="color:#fcd34d;font-weight:bold;margin:8px 0 4px">${g}</div>`+groups[g].map(t=>
      `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;border-bottom:1px solid #27272a;padding:4px 0"><span style="font-size:13px;min-width:0">${g==='🎨 Pet skins'?`<label style="cursor:pointer;margin-right:6px" title="Show in shop"><input type="checkbox" data-hk="${cEsc(t.key)}" ${window.GCFG.hidden[t.key]?'':'checked'}> in shop</label>`:''}${cEsc(t.n)}<span style="color:#71717a;font-size:11px"> · default 🪙${(PRICE_DEF[t.key]||0).toLocaleString()}</span></span><input class="acct-in" data-pk="${cEsc(t.key)}" type="number" min="0" max="1000000" value="${t.o.p||0}" style="width:96px"></div>`).join('')).join('');
}
async function shopSave(reset){
  const prices={};
  if(!reset){
    for(const inp of document.querySelectorAll('#adm-body [data-pk]')){
      const v=Math.floor(Number(inp.value)),k=inp.dataset.pk;
      if(!Number.isFinite(v)||v<0||v>1000000)return say('Prices must be 0 to 1,000,000');
      if(v!==PRICE_DEF[k])prices[k]=v;
    }
  }
  if(!await cfgSave('prices',prices))return;
  window.GCFG.prices=prices;applyPrices();
  if(!reset){
    const hidden={};
    document.querySelectorAll('#adm-body [data-hk]').forEach(c=>{if(!c.checked)hidden[c.dataset.hk]=true});
    if(!await cfgSave('hidden',hidden))return;
    window.GCFG.hidden=hidden;
  }
  try{shopRender()}catch(e){}
  say(reset?'All prices reset':'Shop saved');
  renderShopCfg();
}
async function cfgClick(e){
  const b=e.target.closest('button[data-cf]');if(!b||!isAdmin)return;
  const a=b.dataset.cf;
  if(a==='dl-day')return renderDaily(+b.dataset.d);
  if(a==='dl-additem'){const k=$('#dl-item').value,q=Math.max(1,Math.min(99,Math.floor(Number($('#dl-iq').value)||1)));if(k){dd.g=Math.floor(Number($('#dl-g').value))||0;dd.items[k]=q;renderDaily(dd.day,true)}return}
  if(a==='dl-addwpn'){const k=$('#dl-wpn').value;if(k&&!dd.wpn.includes(k)){dd.g=Math.floor(Number($('#dl-g').value))||0;dd.wpn.push(k);renderDaily(dd.day,true)}return}
  if(a==='dl-addskn'){const k=$('#dl-skn').value;dd.skn=dd.skn||[];if(k&&!dd.skn.includes(k)){dd.g=Math.floor(Number($('#dl-g').value))||0;dd.skn.push(k);renderDaily(dd.day,true)}return}
  if(a==='dl-addps'){const k=$('#dl-ps').value;if(k&&!dd.ps.includes(k)){dd.g=Math.floor(Number($('#dl-g').value))||0;dd.ps.push(k);renderDaily(dd.day,true)}return}
  if(a==='dl-rm'){const t=b.dataset.t,k=b.dataset.k;dd.g=Math.floor(Number($('#dl-g').value))||0;if(t==='item')delete dd.items[k];else dd[t]=(dd[t]||[]).filter(x=>x!==k);renderDaily(dd.day,true);return}
  if(a==='dl-save')return dailySave(false);
  if(a==='dl-reset'){if(confirm('Reset day '+dd.day+' to the default reward?'))dailySave(true);return}
  if(a==='shop-save')return shopSave(false);
  if(a==='shop-reset'){if(confirm('Reset ALL shop prices to the game defaults?'))shopSave(true);return}
}

// ---------- admin panel ----------
function openAdmin(){if(!isAdmin)return;$('#adm-modal').style.display='flex';admLoad()}

async function admLoad(){
  if(!isAdmin)return;
  const body=$('#adm-body');body.textContent='Loading…';
  document.querySelectorAll('.adm-tab').forEach(b=>b.style.background=b.dataset.tab===admTab?'#a16207':'#3f3f46');
  if(admTab==='items'){renderItems();return}
  if(admTab==='daily'){await loadConfig();renderDaily(dd&&dd.day||1);return}
  if(admTab==='shopcfg'){await loadConfig();renderShopCfg();return}
  if(admTab==='players'){
    const {data,error}=await sb.rpc('admin_list_players');
    if(error){body.textContent='Error: '+error.message;return}
    await loadBadges(true);
    body.innerHTML=`<div style="font-size:12px;color:#a1a1aa;margin-bottom:6px">${data.length} players</div>`+data.map(r=>{
      const me=r.uid===myId;
      return `<div style="border:1px solid #27272a;border-radius:8px;padding:8px;margin-bottom:6px;background:#0b0912">
        <div><b style="color:#fff">${esc(r.uname||'(no name yet)')}</b>${pfBadges(r.uname,r.uid)} ${r.urole==='admin'?'<span style="color:#facc15">[admin]</span>':''} ${r.isbanned?'<span style="color:#f87171">[BANNED]</span>':''} ${me?'<span style="color:#34d399">(you)</span>':''}</div>
        <div style="font-size:11px;color:#a1a1aa">${esc(r.mail||'')}</div>
        <div style="font-size:11px;color:#a1a1aa">Invited by: ${esc(r.invited_by_name||'—')} · Invited ${r.invited_n} players · Pending gold: ${r.pend}</div>
        <div style="margin-top:6px">
          <button class="acct-b" data-act="rename" data-uid="${esc(r.uid)}" data-name="${esc(r.uname||'')}" style="background:#3f3f46;margin:0 4px 4px 0">✏️ Rename</button>
          <button class="acct-b" data-act="view" data-name="${esc(r.uname||'')}" style="background:#0e7490;margin:0 4px 4px 0">👁 View</button>
          ${badgeBtns(r)}
          <button class="acct-b" data-act="feat" data-uid="${esc(r.uid)}" data-flag="${r.feat?'0':'1'}" style="background:#ca8a04;margin:0 4px 4px 0">${r.feat?'Unfeature':'⭐ Feature'}</button>
          ${me?'':`<button class="acct-b" data-act="ban" data-uid="${esc(r.uid)}" data-flag="${r.isbanned?'0':'1'}" style="background:${r.isbanned?'#059669':'#7f1d1d'};margin:0 4px 4px 0">${r.isbanned?'Unban':'Ban'}</button>
          <button class="acct-b" data-act="role" data-uid="${esc(r.uid)}" data-role="${r.urole==='admin'?'player':'admin'}" style="background:#7c3aed;margin:0 4px 4px 0">${r.urole==='admin'?'Make player':'Make admin'}</button>`}
        </div></div>`}).join('');
  }else{
    const {data,error}=await sb.rpc('admin_list_codes');
    if(error){body.textContent='Error: '+error.message;return}
    body.innerHTML=`<div style="font-weight:bold;color:#facc15;margin-bottom:6px">Create a gift code</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px">
        <input id="gc-code" class="acct-in" placeholder="CODE (A-Z, 0-9)" maxlength="24" autocomplete="off">
        <input id="gc-gold" class="acct-in" type="number" min="1" placeholder="Gold" value="500">
        <input id="gc-max" class="acct-in" type="number" min="1" placeholder="Max uses (blank = unlimited)">
        <input id="gc-days" class="acct-in" type="number" min="1" placeholder="Valid days (blank = forever)">
      </div>
      <button id="gc-create" class="acct-b" data-act="gc-create" style="background:#059669;margin-bottom:12px">Create code</button>
      <div style="font-weight:bold;color:#facc15;margin-bottom:6px">Existing codes</div>`+
      ((data&&data.length)?data.map(r=>`<div style="display:flex;justify-content:space-between;align-items:center;border:1px solid #27272a;border-radius:8px;padding:8px;margin-bottom:6px;background:#0b0912">
        <div><b style="color:#fff">${esc(r.code)}</b> · ${r.gold} gold<div style="font-size:11px;color:#a1a1aa">Used ${r.uses}${r.max_uses?' / '+r.max_uses:''} · ${r.expires_at?'expires '+new Date(r.expires_at).toLocaleDateString():'no expiry'}</div></div>
        <button class="acct-b" data-act="gc-del" data-code="${esc(r.code)}" style="background:#7f1d1d">Delete</button></div>`).join(''):'<div style="color:#a1a1aa">No codes yet.</div>');
  }
}

async function admClick(e){
  const b=e.target.closest('button[data-act]');if(!b||!isAdmin)return;
  const act=b.dataset.act;
  try{
    if(act==='rename'){
      const n=prompt('New name for '+(b.dataset.name||'this player')+' (3-16 letters, numbers or _):',b.dataset.name||'');
      if(n===null)return;
      const {data,error}=await sb.rpc('admin_set_username',{target:b.dataset.uid,new_name:n.trim()});
      if(error)return say(error.message);
      say({ok:'Renamed',taken:'That name is taken',invalid:'Invalid name'}[data]||data);
    }else if(act==='ban'){
      const ban=b.dataset.flag==='1';
      if(!confirm((ban?'Ban':'Unban')+' this player?'))return;
      const {data,error}=await sb.rpc('admin_set_banned',{target:b.dataset.uid,flag:ban});
      if(error)return say(error.message);
      say(data==='ok'?(ban?'Player banned':'Player unbanned'):data);
    }else if(act==='role'){
      if(!confirm('Make this player a '+b.dataset.role+'?'))return;
      const {data,error}=await sb.rpc('admin_set_role',{target:b.dataset.uid,new_role:b.dataset.role});
      if(error)return say(error.message);
      say(data==='ok'?'Role updated':data);
    }else if(act==='it-give'||act==='it-take'){
      await itemsDo(act==='it-give'?1:-1);return;
    }else if(act==='view'){
      if(!b.dataset.name)return say('This player has no name yet');
      viewPlayer(b.dataset.name);return;
    }else if(act==='feat'){
      const f=b.dataset.flag==='1';
      const {data,error}=await sb.rpc('admin_set_featured',{target:b.dataset.uid,flag:f});
      if(error)return say(error.message);
      say(data==='ok'?(f?'Player featured':'Feature removed'):data);
    }else if(act==='badge'){
      const f=b.dataset.flag==='1';
      const {data,error}=await sb.rpc('admin_set_badge',{target:b.dataset.uid,badge_key:b.dataset.badge,flag:f});
      if(error)return say(error.message);
      say(data==='ok'?(f?'Badge given':'Badge removed'):data);
      await loadBadges(true);
    }else if(act==='gc-create'){
      const num=id=>{const v=$(id).value.trim();return v===''?null:Math.floor(Number(v))};
      const {data,error}=await sb.rpc('admin_create_code',{p_code:$('#gc-code').value.trim(),p_gold:num('#gc-gold'),p_max_uses:num('#gc-max'),p_days:num('#gc-days')});
      if(error)return say(error.message);
      say({ok:'Code created',exists:'That code already exists',invalid:'Code must be 3-24 letters, numbers, - or _',bad_gold:'Gold must be 1 to 1,000,000'}[data]||data);
    }else if(act==='gc-del'){
      if(!confirm('Delete code '+b.dataset.code+'?'))return;
      const {error}=await sb.rpc('admin_delete_code',{p_code:b.dataset.code});
      if(error)return say(error.message);
      say('Code deleted');
    }
  }catch(err){say('Failed: '+err.message)}
  admLoad();
}

// ================= v9: give / take items, pets, treats, badges, deaths =================
const BADGES=[['dall','🏅 Collector (all deaths seen)'],['mall','🏅 Swordmaster (all moves seen)'],['drun','🏅 Doomed'],['nd','🏅 Untouchable'],['sp','🏅 Blitz'],['bs','🏅 Inferno'],['pm','🏅 Flawless'],['ng','🏅 Relentless'],['two','🏅 Duality (both endings)'],['lair','🏅 Wanderer'],['bond','🏅 Soulbound'],['item','🏅 Alchemist'],['prun','🏅 Conqueror']];
const CATS=[['item','🛡️ Run items (shield, orb, key…)'],['treat','🍖 Pet treats (food)'],['pet','🐾 Pets & mounts (1 each)'],['skin','🧥 Armor skins'],['pskin','🎨 Pet skins (recolours)'],['blade','🗡️ Blades'],['death','💀 Deaths & moves (gallery)'],['badge','🏅 Badges'],['tool','🧰 Tools (unlock shop, max bonds, unlimited abilities, restore streak, reset save)']];
const MAINDEATHS=()=>typeof GN!=='undefined'?GN:[...Array(30).keys()].map(String);
const SECRETS=()=>typeof GSK!=='undefined'?GSK:['spike','axe','boulder','lava','ghost','fire','dart','gas','ice','fall'];
const deathKeys=()=>MAINDEATHS().concat(SECRETS().map(k=>'s:'+k));
const MOVEKEYS=()=>[...Array(typeof SKILLS!=='undefined'?SKILLS.length:10).keys()].map(i=>'mv:'+i);
const galKeys=()=>deathKeys().concat(MOVEKEYS());
const countSeen=keys=>keys.filter(k=>(S.seen||{})[k]).length;
function deathName(k){
  try{
    if(String(k).startsWith('mv:')){const i=+k.slice(3);return '⚔️ Move: '+((typeof SKILLS!=='undefined'&&SKILLS[i]&&typeof galTitle==='function')?galTitle(SKILLS[i].n):'#'+(i+1))}
    if(String(k).startsWith('s:')){const sk=k.slice(2);return '🔒 Secret: '+((typeof SDN!=='undefined'&&SDN[sk]&&SDN[sk][0])||sk)}
    return typeof galNName==='function'?galNName(k):'Death #'+(+k+1);
  }catch(e){return String(k)}
}
function optList(c){
  if(c==='tool')return [['shopall','🛍️ Unlock all shop items'],['bonds','💞 Max pet bonds'],['unlimited','♾️ Unlimited abilities'],['streak','🔥 Restore broken daily streak'],['jumpstreak','🔥 Jump streak: today\'s claim becomes Day N (type N in the amount box)'],['setstreak','🔥 Set streak to N days, today counted as claimed (type N in the amount box)'],['streakfill','♻️ Refill monthly streak restores (3)'],['unjump','↩️ Restore streak from before the last jump / set'],['reset','🗑️ Reset save']];
  if(c==='item')return Object.entries(SHOP_ITEMS).map(([k,v])=>[k,v.n]);
  if(c==='treat'||c==='pet')return Object.entries(PETS).map(([k,v])=>[k,v.n]);
  if(c==='skin')return Object.entries(SKINS).map(([k,v])=>[k,v.n]);
  if(c==='blade')return Object.entries(WPNS).map(([k,v])=>[k,v.n]);
  if(c==='pskin'){const o=[];if(typeof PSKINS!=='undefined')for(const pet in PSKINS)for(const s of PSKINS[pet])o.push([pet+':'+s.id,((typeof PETS!=='undefined'&&PETS[pet])?PETS[pet].n:pet)+' → '+s.n]);return o}
  if(c==='death')return galKeys().map(k=>[k,deathName(k)]);
  if(c==='badge')return BADGES;
  return [];
}
function applyBadge(id,d){
  const on=d>0,st=S.st=S.st||{};
  switch(id){
    case 'dall':S.seen=S.seen||{};for(const k of deathKeys()){if(on)S.seen[k]=S.seen[k]||1;else delete S.seen[k]}break;
    case 'mall':S.seen=S.seen||{};for(const k of MOVEKEYS()){if(on)S.seen[k]=S.seen[k]||1;else delete S.seen[k]}break;
    case 'drun':st.adr=on?1:0;st.bdk=on?Math.max(st.bdk||0,deathKeys().length):0;break;
    case 'nd':st.nd=on?1:0;break;
    case 'sp':st.sp=on?1:0;st.bsp=on?Math.min(st.bsp||12,12):0;break;
    case 'bs':st.bs=on?Math.max(st.bs||0,10):0;break;
    case 'pm':st.pm=on?1:0;break;
    case 'ng':st.ng=on?1:0;st.bng=on?Math.max(st.bng||0,10):0;break;
    case 'two':S.badges=S.badges||{good:0,bad:0};S.badges.good=on?Math.max(1,S.badges.good||0):0;S.badges.bad=on?Math.max(1,S.badges.bad||0):0;break;
    case 'lair':st.lairs=st.lairs||{};if(on){for(let i=6;i<=25;i++)st.lairs[i]=1}else st.lairs={};break;
    case 'bond':S.pb=S.pb||{};for(const k in PETS){const b=S.pb[k]||(S.pb[k]={nm:'',xp:0,fed:0,mood:50,lp:0,food:0});b.xp=on?Math.max(b.xp||0,1e9):0}break;
    case 'item':st.items=st.items||{};for(const k of ['orb','fav','shield','phx','key']){if(on)st.items[k]=1;else delete st.items[k]}break;
    case 'prun':st.fr=on?1:0;break;
  }
}
function applyOne(c,k,n,d){
  const h=shopS();
  if(c==='item'){h.inv[k]=Math.max(0,(h.inv[k]||0)+d*n)}
  else if(c==='treat'){S.pb=S.pb||{};const b=S.pb[k]||(S.pb[k]={nm:'',xp:0,fed:0,mood:50,lp:0,food:0});b.food=Math.min(20,Math.max(0,(b.food||0)+d*n))}
  else if(c==='pet'){if(d>0)h.own['pet'+k]=1;else{delete h.own['pet'+k];if(h.eq.pet===k)h.eq.pet='crow'}}
  else if(c==='skin'){if(d>0)h.own['skin'+k]=1;else{delete h.own['skin'+k];if(h.eq.skin===k)delete h.eq.skin}}
  else if(c==='pskin'){const p=String(k).split(':');if(p.length===2){if(d>0)h.own['ps'+p[0]+p[1]]=1;else{delete h.own['ps'+p[0]+p[1]];if(h.eq.pskin&&h.eq.pskin[p[0]]===p[1])h.eq.pskin[p[0]]=null}}}
  else if(c==='blade'){if(d>0)h.own['wpn'+k]=1;else{delete h.own['wpn'+k];if(h.eq.wpn===k)delete h.eq.wpn}}
  else if(c==='death'){S.seen=S.seen||{};if(d>0)S.seen[k]=S.seen[k]||1;else delete S.seen[k]}
  else if(c==='badge'){applyBadge(k,d)}
}
function applyOp(op){
  const c=op.c,d=op.d>0?1:-1,n=Math.max(1,Math.min(c==='tool'?999:99,Math.floor(Number(op.n)||1)));
  if(c==='tool'){applyTool(op.k,d,n);return}
  const keys=op.k==='*'?optList(c).map(x=>x[0]):op.k==='*streak'?Object.keys(WPNS).filter(x=>WPNS[x].st):[op.k];
  for(const k of keys)applyOne(c,k,n,d);
  if(c==='blade'&&d>0&&op.eq&&op.k!=='*'&&op.k!=='*streak'&&WPNS[op.k])shopS().eq.wpn=op.k;   // 'also equip it' so a new weapon can be tested straight away
}
function opLabel(op){
  if(op.c==='tool'){const t=optList('tool').find(x=>x[0]===op.k);return (op.k==='reset'?'':(op.d>0?'Enabled ':'Disabled '))+(t?t[1]:op.k)}
  const cat=(CATS.find(x=>x[0]===op.c)||[0,op.c])[1];
  const it=op.k==='*'?'ALL':op.k==='*streak'?'ALL streak weapons':((optList(op.c).find(x=>x[0]===op.k)||[0,op.k])[1]);
  return (op.d>0?'Gave ':'Took ')+((op.c==='item'||op.c==='treat')&&op.k!=='*'?op.n+' x ':'')+it+' ('+cat.replace(/^\S+\s/,'')+')';
}
function refreshGame(){const g=$('#gold');if(g)g.textContent='🪙 '+S.gold;try{shopGold()}catch(e){}try{shopRender()}catch(e){}}

async function viewPlayer(name){
  if(!name)return;
  $('#pf-modal').style.display='flex';
  const body=$('#pf-body');body.textContent='Loading…';
  const {data,error}=await sb.rpc(isAdmin?'admin_get_player':'get_player',{p_name:name});
  if(error){body.textContent='Could not load: '+error.message;return}
  if(!data){body.textContent='Player not found';return}
  await loadBadges();
  const st=data.stats||{},has=v=>v!==undefined&&v!==null;
  const d=v=>v?new Date(v).toLocaleDateString():'—';
  const box=(l,v)=>`<div class="acct-stat">${l}<b>${esc(has(v)?v:'—')}</b></div>`;
  const eq=st.eq||{};
  const eqTxt=[eq.pet&&typeof PETS!=='undefined'&&PETS[eq.pet]?PETS[eq.pet].n:'',eq.skin&&typeof SKINS!=='undefined'&&SKINS[eq.skin]?SKINS[eq.skin].n:'',eq.blade&&typeof WPNS!=='undefined'&&WPNS[eq.blade]?WPNS[eq.blade].n:''].filter(Boolean).join(' · ');
  let html=`<div style="font:bold 20px sans-serif;color:#fff;margin-bottom:2px">${data.featured?'⭐ ':''}${esc(data.name)}${pfBadges(data.name)}</div>
    <div style="font-size:12px;color:#a1a1aa;margin-bottom:10px">Joined ${d(data.joined)} · Last seen ${d(data.last_seen)}</div>${pfAch(st.ach)}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">`
    +box('🪙 Gold',has(st.gold)?Number(st.gold).toLocaleString():null)+box('🧩 Puzzles solved',data.solved)
    +box('🔥 Best streak',data.streak)+box('⚔️ Runs',data.runs)
    +box('🏅 Badges',has(st.badges)?st.badges+' / '+(st.badgesMax||13):null)+box('💀 Deaths seen',has(st.deaths)?st.deaths+' / '+(st.deathsMax||40):null)
    +box('🐾 Pets owned',st.pets)+box('🧥 Skins owned',st.skins)+box('🗡️ Blades owned',st.blades)+box('📅 Best daily streak',st.daily)
    +`</div>`+(eqTxt?`<div style="font-size:12px;color:#a1a1aa;margin-top:8px">Equipped: ${esc(eqTxt)}</div>`:'');
  if(isAdmin){
    html+=`<div style="margin-top:10px;border:1px solid #a16207;border-radius:8px;padding:8px;font-size:12px;background:#1c1408"><div style="color:#facc15;font-weight:bold;margin-bottom:4px">🛠️ Admin info</div>
      Email: ${esc(data.email)}<br>Role: ${esc(data.role)}${data.banned?' · <span style="color:#f87171">BANNED</span>':''}<br>
      Pending gold: ${data.pending_gold} · Pending removal: ${data.gold_penalty}<br>Invited by: ${esc(data.invited_by||'—')} · Invited ${data.invited_n} players</div>`;
  }
  html+=`<div style="font-size:11px;color:#71717a;margin-top:8px">Numbers are reported by the player's browser and update when they open the game.</div>`;
  body.innerHTML=html;
}
function syncSpam(){   // 'unlimited abilities' is stored in the save, so it can be given to any player
  if(S.unlimAb&&!spamT)spamT=setInterval(()=>{try{if(G&&G.abUsed&&!G.abBusy)G.abUsed=null}catch(e){}},250);
  if(!S.unlimAb&&spamT){clearInterval(spamT);spamT=null}
  const b=$('#adm-spam');if(b)b.textContent='Unlimited abilities: '+(S.unlimAb?'ON':'OFF');
}
function doReset(){
  cloudPause=true;
  try{const o=(S&&S.owner)||localStorage.suff_owner;if(o)localStorage.removeItem('suff_save_'+o)}catch(e){}
  try{localStorage.sufference_backup=localStorage.sufference_save_v14||'';localStorage.removeItem('sufference_save_v14');localStorage.suff_skip_unlock='1'}catch(e){}
  const go=()=>location.reload();
  try{Promise.race([sb.rpc('clear_game'),new Promise(r=>setTimeout(r,2500))]).then(go,go)}catch(e){go()}
}
function applyTool(k,d,n){
  const on=d>0;
  if(k==='shopall'){
    const h=shopS();
    for(const x in SKINS){if(on)h.own['skin'+x]=1;else delete h.own['skin'+x]}
    for(const x in WPNS){if(on)h.own['wpn'+x]=1;else delete h.own['wpn'+x]}
    for(const x in PETS){if(on)h.own['pet'+x]=1;else if(x!=='crow')delete h.own['pet'+x]}
    if(typeof PSKINS!=='undefined')for(const p in PSKINS)for(const s of PSKINS[p]){if(on)h.own['ps'+p+s.id]=1;else delete h.own['ps'+p+s.id]}
    if(!on){delete h.eq.skin;delete h.eq.wpn;if(h.eq.pet&&h.eq.pet!=='crow')h.eq.pet='crow'}
  }else if(k==='bonds'){
    S.pb=S.pb||{};
    for(const x in PETS){const b=S.pb[x]||(S.pb[x]={nm:'',xp:0,fed:0,mood:50,lp:0,food:0});if(on){b.xp=Math.max(b.xp||0,1e9);b.mood=100;b.fed=Math.max(b.fed||0,99);b.food=20}else b.xp=0}
  }else if(k==='unlimited'){S.unlimAb=on?1:0;syncSpam()}
  else if(k==='jumpstreak'&&on){if(window.DLY&&window.DLY.jump)window.DLY.jump(n)}
  else if(k==='setstreak'&&on){if(window.DLY&&window.DLY.setStreak)window.DLY.setStreak(n)}
  else if(k==='streak'&&on){if(window.DLY&&window.DLY.adminRestore)window.DLY.adminRestore()}
  else if(k==='unjump'&&on){if(window.DLY&&window.DLY.undoJump)window.DLY.undoJump()}
  else if(k==='streakfill'&&on){if(window.DLY&&window.DLY.refillRestores)window.DLY.refillRestores()}
  else if(k==='reset'&&on){doReset()}
}
async function claimOps(){   // apply anything an admin queued for this account
  try{
    const {data,error}=await sb.rpc('claim_ops');
    if(error||!Array.isArray(data)||!data.length)return;
    if(data.some(o=>o.c==='tool'&&o.k==='reset'&&o.d>0)){localStorage.suff_notice='An admin reset your save.';doReset();return}
    let n=0;for(const op of data){try{applyOp(op);n++}catch(e){console.error(e)}}
    save();refreshGame();
    say('🎁 An admin updated your inventory ('+n+' change'+(n>1?'s':'')+')');
  }catch(e){console.error(e)}
}

function fillItemKeys(){
  const c=$('#it-cat').value,opt=x=>`<option value="${esc(x[0])}">${esc(x[1])}</option>`;
  if(c==='blade'){   // new streak-reward weapons get their own group + an ALL option, so they are easy to find and test
    const all=Object.entries(WPNS),st=all.filter(([k,v])=>v.st).map(([k,v])=>[k,v.n]),shop=all.filter(([k,v])=>!v.st).map(([k,v])=>[k,v.n]);
    $('#it-key').innerHTML='<option value="*">\u2605 ALL blades</option><option value="*streak">\u2605 ALL streak weapons ('+st.length+' new)</option>'
      +'<optgroup label="Streak-reward weapons (new)">'+st.map(opt).join('')+'</optgroup><optgroup label="Shop blades">'+shop.map(opt).join('')+'</optgroup>';
  }else $('#it-key').innerHTML=(c==='tool'?'':'<option value="*">\u2605 ALL</option>')+optList(c).map(opt).join('');
  $('#it-amt').style.display=(c==='item'||c==='treat'||(c==='tool'&&/streak$/.test($('#it-key').value)&&$('#it-key').value!=='streak'))?'block':'none';
  const er=$('#it-eqrow');if(er)er.style.display=c==='blade'?'block':'none';
}
function renderItems(){
  $('#adm-body').innerHTML=`<div style="font-weight:bold;color:#facc15;margin-bottom:6px">Give or take items</div>
    <div style="font-size:12px;color:#a1a1aa;margin-bottom:6px">Blank name = you (instant). A player's name = queued, and it applies the next time they open the game logged in.</div>
    <input id="it-target" class="acct-in" placeholder="Player name (blank = you)" maxlength="16" autocomplete="off" style="margin-bottom:6px">
    <select id="it-cat" class="acct-in" style="margin-bottom:6px">${CATS.map(x=>`<option value="${x[0]}">${esc(x[1])}</option>`).join('')}</select>
    <select id="it-key" class="acct-in" style="margin-bottom:6px"></select>
    <input id="it-amt" class="acct-in" type="number" min="1" max="999" value="1" style="margin-bottom:6px" placeholder="Amount / day number">
    <label id="it-eqrow" style="display:none;font-size:12px;color:#d4d4d8;margin-bottom:6px"><input type="checkbox" id="it-eq" checked> Also equip it (so you can test its swing right away)</label>
    <button class="acct-b" data-act="it-give" style="background:#059669;margin-right:6px">Give</button>
    <button class="acct-b" data-act="it-take" style="background:#b91c1c">Take</button>
    <div style="font-size:11px;color:#71717a;margin-top:10px">Pets, skins, blades, deaths and badges are on/off (1 each). Under Blades, the new streak-reward weapons have their own group and an ALL option. Run items and pet treats use the amount (treats max 20 per pet). The Scholar badge (solve every question) isn't included.</div>`;
  fillItemKeys();
}
async function itemsDo(d){
  const name=$('#it-target').value.trim(),c=$('#it-cat').value,k=$('#it-key').value;
  const n=Math.max(1,Math.min(c==='tool'?999:99,Math.floor(Number($('#it-amt').value)||1)));
  const op={c,k,n,d};if(c==='blade'&&d>0&&$('#it-eq')&&$('#it-eq').checked&&k!=='*'&&k!=='*streak')op.eq=1;
  if(c==='tool'&&k==='reset'){
    if(d<0)return say('Reset only works with Give');
    if(!confirm('Reset '+(name?name+"'s":'YOUR')+' save? This wipes gold, decks and progress.'))return;
  }
  const self=!name||(profile.username&&name.toLowerCase()===profile.username.toLowerCase());
  if(self)return admin(()=>applyOp(op),opLabel(op)+' for you');
  const {data,error}=await sb.rpc('admin_queue_op',{target_name:name,p_op:op});
  if(error)return say('Failed: '+error.message);
  if(data==='ok')say('📨 Queued for '+name+': '+opLabel(op));
  else if(data==='no_such_player')say('No player named "'+name+'"');
  else say('Could not queue that: '+data);
}


// ================= v13: cloud save (progress follows the Google account, not the browser) =================
let cloudPause=false,cloudBusy=false,cloudWarned=false;
const CLOUD_MAX=1800000;   // matches the limit in save_game()
// Every upload carries a random tag (S.cloudSent) and this browser remembers the tags it sent.
// If the cloud copy has one of OUR tags, this browser wrote it, so it can never be "newer progress from elsewhere".
// (This is what used to trigger the popup: the upload landed, but the page closed before the reply came back,
//  so S.cloudAt stayed old, later saves were rejected as conflicts, and "OK" rolled you back to a stale cloud copy.)
const SENT_KEY='suff_cloud_sent';
function sentTags(){try{return JSON.parse(localStorage[SENT_KEY]||'[]')}catch(e){return []}}
function rememberTag(t){try{const l=sentTags();l.push(t);localStorage[SENT_KEY]=JSON.stringify(l.slice(-40))}catch(e){}}
function isOurs(remote){try{const t=remote&&remote.save&&remote.save.cloudSent;return !!t&&sentTags().indexOf(t)>-1}catch(e){return false}}
function saveIsBlank(){
  try{return !S.shop&&!(S.mem&&S.mem.runs)&&!Object.keys(S.seen||{}).length&&!(S.st&&S.st.tot)&&(!S.decks||S.decks.length<=1)}catch(e){return true}
}
function adoptCloud(obj,at){   // put the cloud copy in place of the local save, then reload
  try{
    localStorage.sufference_local_backup=localStorage[MAIN]||'';   // never throw the local copy away
    obj.owner=myId;obj.cloudAt=at;
    localStorage[MAIN]=JSON.stringify(obj);
    localStorage.suff_owner=myId;
  }catch(e){return false}
  cloudPause=true;location.reload();return true;
}
// returns true if it is reloading the page
async function cloudSync(){
  try{
    if(!sb||!myId||cloudPause)return false;
    const {data,error}=await sb.rpc('load_game');
    if(error){console.error('cloud load',error);return false}
    const remote=data&&data.save?data:null;
    if(!remote){                                   // nothing in the cloud yet: upload what this browser has
      if(!saveIsBlank())await cloudSave(true,true);
      return false;
    }
    const rAt=Date.parse(remote.saved_at),lAt=S.cloudAt?Date.parse(S.cloudAt):0;
    if(saveIsBlank())return adoptCloud(remote.save,remote.saved_at);   // new browser / cleared browser: bring the progress back
    if(lAt&&rAt<=lAt+1)return false;               // this browser is already up to date
    if(isOurs(remote)){                            // the cloud copy was uploaded by this very browser: keep local, just sync the timestamp
      S.cloudAt=remote.saved_at;save();return false;
    }
    const keep=confirm('Your account has a saved game in the cloud'+(lAt?' that is newer than this browser\'s copy':'')+'.\n\nOK = load the cloud save (this browser\'s copy is kept as a backup)\nCancel = keep THIS browser\'s save and overwrite the cloud');
    if(keep)return adoptCloud(remote.save,remote.saved_at);
    await cloudSave(true,true);
    return false;
  }catch(e){console.error(e);return false}
}
async function cloudSave(quiet,force,retry){
  if(cloudBusy||cloudPause||!sb||!myId)return;
  try{
    if(!S||S.owner!==myId||saveIsBlank())return;   // never upload another account's save or an empty one
    const tag=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
    S.cloudSent=tag;rememberTag(tag);
    const blob=JSON.stringify(S);
    if(blob.length>CLOUD_MAX){if(!cloudWarned){cloudWarned=true;say('Your save is too large for cloud backup')}return}
    cloudBusy=true;
    const {data,error}=await sb.rpc('save_game',{p_save:S,p_base:S.cloudAt||null,p_force:!!force});
    if(error){console.error('cloud save',error);return}
    if(data&&data.status==='ok'){S.cloudAt=data.at;save()}
    else if(data&&data.status==='conflict'&&!force&&!retry){
      // maybe a previous upload of ours landed but its reply was lost: if so, just catch the timestamp up and retry once
      const r=await sb.rpc('load_game');
      if(r&&r.data&&r.data.save&&isOurs(r.data)){S.cloudAt=r.data.saved_at;save();cloudBusy=false;return await cloudSave(quiet,false,true)}
      if(!cloudWarned){cloudWarned=true;say('Another device saved newer progress. Reload the page to choose which save to keep.')}
    }
    else if(data&&data.status==='conflict'&&!cloudWarned){
      cloudWarned=true;
      say('Another device saved newer progress. Reload the page to choose which save to keep.');
    }
  }catch(e){console.error(e)}
  finally{cloudBusy=false}
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')cloudSave(true)});
window.addEventListener('pagehide',()=>cloudSave(true));

// ================= v13: Profile tab (pick a player, see their gold, runs, pet, weapon and armor) =================
let pfPlayers=[],pfSel=null,pfFilter='';
const pfBox=(l,v)=>`<div class="acct-stat" style="color:#d4d4d8;font-size:12px;text-align:left">${l}<b>${esc(v==null||v===''?'—':v)}</b></div>`;
function pfTabOn(){const t=$('#t-p');return !!t&&!t.hidden}
function pfItem(label,table,key,owned){
  const it=key&&table&&table[key];
  return `<div style="background:#0b0912;border:1px solid #27272a;border-radius:8px;padding:8px;text-align:left">
    <div style="font-size:11px;color:#a1a1aa">${label}</div>
    <div style="color:#fff;font-weight:bold;font-size:14px;margin-top:2px">${it?esc(it.n):'<span style="color:#71717a">None equipped</span>'}</div>
    ${it&&it.d?`<div style="font-size:11px;color:#a1a1aa;margin-top:2px">${esc(it.d)}</div>`:''}
    ${owned!=null?`<div style="font-size:11px;color:#71717a;margin-top:4px">Owns ${esc(owned)}</div>`:''}</div>`;
}
async function profileTabOpen(){
  const el=$('#t-p');if(!el)return;
  if(!sb||!myId){
    el.innerHTML=`<h3 class="title-font text-lg font-bold text-emerald-400 border-b border-emerald-950 pb-2 text-left">👤 Player Profiles</h3>
      <div style="color:#a1a1aa;font-size:14px;text-align:center;padding:16px 0">Sign in with Google to see other players' profiles.</div>
      <button id="pf-signin" type="button" class="w-full bg-emerald-600 hover:bg-emerald-500 text-zinc-950 font-bold py-3 rounded-lg title-font">👤 Sign in</button>`;
    const b=$('#pf-signin');if(b)b.onclick=()=>{const a=$('#acctbtn');if(a)a.click()};
    return;
  }
  el.innerHTML=`<h3 class="title-font text-lg font-bold text-emerald-400 border-b border-emerald-950 pb-2 text-left">👤 Player Profiles</h3>
    <input id="pf-search" type="text" placeholder="Search players…" autocomplete="off" style="width:100%;background:#0b0912;border:1px solid #27272a;border-radius:6px;padding:8px;color:#fff;font-size:14px">
    <div id="pf-list" style="max-height:170px;overflow-y:auto;border:1px solid #27272a;border-radius:8px;background:#0b0912">Loading…</div>
    <div id="pf-card"></div>`;
  $('#pf-search').oninput=e=>{pfFilter=e.target.value.trim().toLowerCase();pfRenderList()};
  $('#pf-list').onclick=e=>{const r=e.target.closest('[data-pf]');if(r)pfSelect(r.dataset.pf)};
  await syncStats();   // so your own numbers are current
  await loadBadges(true);
  const {data,error}=await sb.rpc('get_players');
  if(error){$('#pf-list').textContent='Could not load: '+error.message;return}
  pfPlayers=data||[];
  if(!pfSel||!pfPlayers.some(r=>r.uname===pfSel))pfSel=profile.username&&pfPlayers.some(r=>r.uname===profile.username)?profile.username:(pfPlayers[0]&&pfPlayers[0].uname)||null;
  pfRenderList();
  if(pfSel)pfSelect(pfSel);else $('#pf-card').innerHTML='<div style="color:#a1a1aa;text-align:center">No players yet.</div>';
}
function pfRenderList(){
  const box=$('#pf-list');if(!box)return;
  const rows=pfPlayers.filter(r=>!pfFilter||String(r.uname).toLowerCase().includes(pfFilter));
  box.innerHTML=rows.length?rows.map(r=>`<div data-pf="${esc(r.uname)}" style="cursor:pointer;display:flex;justify-content:space-between;gap:8px;padding:6px 8px;border-bottom:1px solid #27272a;${r.featured?'background:#2a1f05;':''}${r.uname===pfSel?'outline:1px solid #34d399;outline-offset:-1px;':''}">
      <span style="text-align:left">${r.featured?'⭐ ':''}<b style="color:${r.featured?'#facc15':'#fff'}">${esc(r.uname)}</b>${pfBadges(r.uname)}${r.uname===profile.username?' <span style="color:#34d399;font-size:11px">(you)</span>':''}</span>
      <span style="color:#a1a1aa;font-size:12px;white-space:nowrap">${r.solved} puzzles</span></div>`).join(''):'<div style="color:#a1a1aa;padding:8px">No match.</div>';
}
async function pfSelect(name){
  pfSel=name;pfRenderList();
  const card=$('#pf-card');if(!card)return;
  card.textContent='Loading…';
  const {data,error}=await sb.rpc(isAdmin?'admin_get_player':'get_player',{p_name:name});
  if(pfSel!==name)return;   // another player was picked meanwhile
  await loadBadges();
  if(error){card.textContent='Could not load: '+error.message;return}
  if(!data){card.textContent='Player not found';return}
  const st=data.stats||{},eq=st.eq||{},has=v=>v!==undefined&&v!==null;
  const d=v=>v?new Date(v).toLocaleDateString():'—';
  const num=v=>has(v)?Number(v).toLocaleString():null;
  const synced=Object.keys(st).length>0;
  const PT_=typeof PETS!=='undefined'?PETS:null,WP_=typeof WPNS!=='undefined'?WPNS:null,SK_=typeof SKINS!=='undefined'?SKINS:null;
  card.innerHTML=`<div style="border:1px solid #27272a;border-radius:10px;padding:12px;background:#0f0c18;text-align:left;color:#d4d4d8">
    <div style="font:bold 22px sans-serif;color:#fff">👤 ${data.featured?'⭐ ':''}${esc(data.name)}${pfBadges(data.name)}</div>
    <div style="font-size:12px;color:#a1a1aa;margin:2px 0 10px">Joined ${d(data.joined)} · Last seen ${d(data.last_seen)}</div>${pfAch(st.ach)}
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
      ${pfBox('🪙 Gold',num(st.gold))}${pfBox('⚔️ Runs',num(data.runs))}
      ${pfBox('🧩 Puzzles solved',num(data.solved))}${pfBox('🔥 Best streak',num(data.streak))}
      ${pfBox('🏅 Achievements',has(st.badges)?st.badges+' / '+(st.badgesMax||13):null)}${pfBox('💀 Deaths seen',has(st.deaths)?st.deaths+' / '+(st.deathsMax||40):null)}
    </div>
    ${synced?'':'<div style="margin-top:10px;font-size:12px;color:#fbbf24">⏳ This player has not synced gold, pet, weapon and armor yet. Their numbers appear after they open the game once with the latest version.</div>'}
    <div style="color:#facc15;font-weight:bold;margin:12px 0 6px;font-size:13px">Loadout</div>
    <div style="display:grid;grid-template-columns:1fr;gap:6px">
      ${pfItem('🐾 Favourite pet',PT_,eq.pet,has(st.pets)?st.pets+' pets':null)}
      ${pfItem('🗡️ Favourite weapon',WP_,eq.blade,has(st.blades)?st.blades+' blades':null)}
      ${pfItem('🛡️ Armor',SK_,eq.skin,has(st.skins)?st.skins+' skins':null)}
    </div>
    <div style="font-size:11px;color:#71717a;margin-top:8px">Numbers are reported by the player's browser and update when they open the game.</div></div>`;
}
window.profileTabOpen=profileTabOpen;

// ================= v15: profile badges (tiny, hidden until a player has one; only admins can give them) =================
// Add a new badge by adding a line here AND its key to the SQL list (badge_ok). Nobody sees a badge they don't have.
const PBADGES={
  beta:{i:'🧪',n:'Beta Tester',d:'Helped test the game early',c:'#38bdf8'},
  owner:{i:'👑',n:'Owner',d:'Owner of the game',c:'#facc15'}
};

// the 13 achievements as tiny chips (same order as badgeFlags). Only earned ones are shown.
const ACH=[
  ['dall','💀','Collector','All deaths seen'],['mall','🗡️','Swordmaster','All moves seen'],['drun','🩸','Doomed','Doomed'],
  ['nd','🛡️','Untouchable','Untouchable'],['sp','⚡','Blitz','Blitz'],['bs','🔥','Inferno','Inferno'],
  ['pm','💎','Flawless','Flawless'],['ng','♾️','Relentless','Relentless'],['two','☯️','Duality','Both endings'],
  ['lair','🧭','Wanderer','Wanderer'],['bond','🐾','Soulbound','Soulbound'],['item','⚗️','Alchemist','Alchemist'],
  ['prun','🏆','Conqueror','Conqueror']
];
function pfAch(keys){
  const have=Array.isArray(keys)?keys:[];
  let extra=[];try{extra=(window.myAchList?window.myAchList():[]).map(a=>[a.id,a.e,a.name])}catch(e){}
  const out=ACH.concat(extra).filter(a=>have.includes(a[0])).map(a=>
    `<span title="${esc(a[2])} — achievement" aria-label="${esc(a[2])}" style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;font-size:11px;line-height:1;border:1px solid #a16207;background:#facc1526;border-radius:5px;cursor:help">${a[1]}</span>`).join('');
  return out?`<div style="margin:0 0 10px;display:flex;flex-wrap:wrap;gap:4px">${out}</div>`:'';
}
let badgeMap={},badgeAt=0;
async function loadBadges(force){
  if(!sb||(!force&&Date.now()-badgeAt<30000))return;
  badgeAt=Date.now();   // also on failure, so a missing server function is not hammered
  try{
    const {data,error}=await sb.rpc('get_all_badges');
    if(error||!Array.isArray(data)){if(error){console.error('get_all_badges:',error);if(isAdmin&&!window.__badgeWarned){window.__badgeWarned=1;say('Badges could not load: '+error.message+' (run Part 3 of the SQL?)')}}return}
    const m={};
    data.forEach(r=>{const b=(r.badges||[]).filter(k=>PBADGES[k]);if(r.uid)m['u:'+r.uid]=b;if(r.uname)m['n:'+String(r.uname).toLowerCase()]=b});
    badgeMap=m;
  }catch(e){}
}
function badgeKeys(name,uid){return (uid&&badgeMap['u:'+uid])||(name&&badgeMap['n:'+String(name).toLowerCase()])||[]}
function pfBadges(name,uid){   // the tiny badges shown next to a name; empty string when the player has none
  return badgeKeys(name,uid).map(k=>{const b=PBADGES[k];
    return `<span title="${esc(b.n)} — ${esc(b.d)}" aria-label="${esc(b.n)}" style="display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;font-size:11px;line-height:1;border:1px solid ${b.c};background:${b.c}26;border-radius:5px;margin-left:4px;vertical-align:middle;cursor:help">${b.i}</span>`}).join('');
}
function badgeBtns(r){   // admin panel: one give/remove button per badge
  const has=badgeKeys(r.uname,r.uid);
  return Object.keys(PBADGES).map(k=>{const on=has.includes(k);
    return `<button class="acct-b" data-act="badge" data-uid="${esc(r.uid)}" data-badge="${k}" data-flag="${on?'0':'1'}" style="background:${on?'#0f766e':'#3f3f46'};margin:0 4px 4px 0">${PBADGES[k].i} ${on?'Remove':'Give'} ${PBADGES[k].n}</button>`}).join('');
}


// ---------- admin: teleport to any puzzle room (secret trick rooms, boss room, normal rooms) ----------
function teleOpen(){
  if(!isAdmin)return;
  const m=$('#tele-modal');
  let h='<div style="font-size:12px;color:#fcd34d;margin-bottom:8px">Pick a room and you are sent there instantly. If no run is going, one is started for you. Use it as often as you like.</div>';
  h+='<div style="font-weight:bold;color:#34d399;margin:6px 0 4px">🗝️ Secret puzzle rooms</div><div>';
  try{SRM.forEach((d,i)=>{h+=`<button class="acct-b" data-tk="s" data-ti="${i}" style="background:#4338ca;margin:0 5px 5px 0">${esc(d.name)}</button>`})}catch(e){h+='<span style="color:#f87171">Secret rooms not loaded yet.</span>'}
  h+='</div><div style="font-weight:bold;color:#34d399;margin:8px 0 4px">👹 Boss room</div><button class="acct-b" data-tk="b" style="background:#991b1b;margin:0 5px 5px 0">Boss room</button>';
  let n=0;try{if(G&&!G.gal)n=G.rooms.length-1}catch(e){}
  h+='<div style="font-weight:bold;color:#34d399;margin:8px 0 4px">🚪 Normal rooms'+(n?'':' <span style="color:#a1a1aa;font-weight:normal">(start a run to see them all)</span>')+'</div>';
  for(let i=0;i<n;i++)h+=`<button class="acct-b" data-tk="r" data-ti="${i}" style="background:#3f3f46;margin:0 4px 4px 0;min-width:38px">${i+1}</button>`;
  $('#tele-body').innerHTML=h;
  m.style.display='flex';
}
function teleGo(kind,idx){
  if(!isAdmin)return;
  try{
    if(typeof SAVED!=='undefined'&&SAVED){say('Close the Death Gallery / scorecard first');return}
    if(!G||G.gal||G.ended){G=null;keys={};startRun();if(!G){say('Pick a deck with questions first');return}}
    const ok=['play','secret','secretOut','secretDie'];
    if(!ok.includes(G.state)){say('Wait until you are standing in a room, then try again');return}
    if(G.paused)G.paused=0;
    const inSec=G.state!=='play';
    if(kind==='s'){
      const d=SRM[idx];if(!d)return;
      if(!inSec)G.qtxt=$('#q').textContent;
      G.sec={x:(G.sec&&G.sec.x)||300,used:1};
      $('#q').textContent='🗝️ '+d.name+'! '+d.hint+(d.axes?' Red blade = low sweep, don\'t crawl.':' Traps only knock you back.');
      G.state='secret';G.sc={t:0,hurt:0,out:0,bl:[],rem:[],gold:0,k:idx,def:d,vx:0,vy:0,sup:-1};d.init(G.sc);G.hx=70;G.hy=320;G.moving=0;
      say('🌀 '+d.name);
    }else{
      const last=G.rooms.length-1,i=kind==='b'?last:Math.max(0,Math.min(last-1,idx));
      G.sc=null;G.state='play';G.i=i;mkRoom();
      say('🌀 '+(kind==='b'?'Boss room':'Room '+(i+1)));
    }
    $('#tele-modal').style.display='none';$('#acct-modal').style.display='none';
  }catch(e){console.error(e);say('Teleport failed')}
}
function buildTele(){
  document.body.insertAdjacentHTML('beforeend',`
  <div id="tele-modal" style="display:none;position:fixed;inset:0;z-index:95;align-items:center;justify-content:center;background:rgba(0,0,0,.65)"><div style="background:#14101c;border:2px solid #0f766e;border-radius:10px;padding:16px 18px;width:min(560px,94vw);max-height:86vh;overflow:auto;color:#e6dcc0">
    <div style="font:900 20px Cinzel,serif;color:#5eead4;margin-bottom:8px">🌀 Teleport</div>
    <div id="tele-body"></div>
    <div style="margin-top:10px;text-align:right"><button id="tele-close" style="color:#a1a1aa;font-size:12px">Close</button></div>
  </div></div>`);
  const m=$('#tele-modal');
  m.addEventListener('keydown',e=>e.stopPropagation());m.addEventListener('keyup',e=>e.stopPropagation());
  $('#tele-close').onclick=()=>m.style.display='none';
  $('#tele-body').addEventListener('click',e=>{const b=e.target.closest('button[data-tk]');if(b)teleGo(b.dataset.tk,+b.dataset.ti)});
  $('#adm-tele').onclick=teleOpen;
}

// ---------- start ----------
function start(){
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);window.SUFF_SB=sb;window.SUFF_claimGold=claimGold;   // used by wager-v1.js
  buildUI();buildExtra();buildTele();
  setInterval(()=>{if(roleName!=='unknown'||profile.code)syncStats()},90000);
  setInterval(()=>cloudSave(true),60000);
  sb.auth.onAuthStateChange((ev,session)=>{
    if(session&&(ev==='SIGNED_IN'||ev==='INITIAL_SESSION'))setTimeout(afterLogin,0);
    else{render();if(pfTabOn())profileTabOpen()}
  });
}
const s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
s.onload=()=>{if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start()};
document.head.appendChild(s);
})();
