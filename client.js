const $ = s => document.querySelector(s);
const menu=$("#menu"), gamePanel=$("#gamePanel"), canvas=$("#game"), ctx=canvas.getContext("2d");
let selectedSkin="nova", mode="local", ws=null, role="host", roomCode="", running=false, raf=0, last=0, peerInput={}, keys={}, state=null, ended=false;
const skins={frost:{main:"#a8e6ff",dark:"#3d7fa8",glow:"#e4f8ff"},shadow:{main:"#7b6a9e",dark:"#2e2547",glow:"#c79bff"},rose:{main:"#ff86b7",dark:"#a32f66",glow:"#ffd0e3"},gold:{main:"#ffcf4a",dark:"#8a5a00",glow:"#fff6c2"},nova:{main:"#55d9d1",dark:"#187f82",glow:"#8afff1"},volt:{main:"#f4d34e",dark:"#a27a16",glow:"#fff0a0"},moss:{main:"#83bd78",dark:"#3e784e",glow:"#c0f6a7"},ember:{main:"#ff795c",dark:"#a63838",glow:"#ffc09a"}};
document.querySelectorAll(".skin").forEach(b=>b.onclick=()=>{document.querySelectorAll(".skin").forEach(x=>x.classList.remove("active"));b.classList.add("active");selectedSkin=b.dataset.skin;});
function say(t){$("#status").textContent=t}
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))}
function connect(){return new Promise((resolve,reject)=>{const proto=location.protocol==="https:"?"wss":"ws";ws=new WebSocket(`${proto}://${location.host}`);ws.onopen=()=>{send({type:"auth",token:localStorage.getItem("arenaToken")});resolve();};ws.onerror=()=>reject(new Error("Connexion au serveur impossible."));ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==="created"||m.type==="joined"){roomCode=m.code;role=m.role;$("#roomBadge").textContent="SALON "+roomCode;$("#matchLabel").textContent="DUEL EN LIGNE";$("#netStatus").textContent=role==="host"?"En attente d’un adversaire…":"Connecté. En attente du lancement…";if(role==="guest") startGame();else say("Code du salon : "+roomCode+" — donne-le à ton ami, puis attends ici.");}if(m.type==="announce"){say("📢 "+m.text);$("#netStatus").textContent="📢 "+m.text;}if(m.type==="rematch"&&role==="host")restart();if(m.type==="peer-joined"){peerSkin=m.skin;peerInput={}; $("#netStatus").textContent="Adversaire connecté !";startGame();}if(m.type==="peer-ready") $("#netStatus").textContent="Connecté à l’hôte.";if(m.type==="input"&&role==="host")peerInput=m.input;if(m.type==="state"&&role==="guest"){state=m.state;draw();updateHud();if(state.winner)showEnd();else $("#overlay").classList.add("hidden");}if(m.type==="peer-left"){stopGame();$("#netStatus").textContent="L’adversaire a quitté le salon.";}if(m.type==="error"){say(m.message);}};ws.onclose=()=>{if(mode==="online"){stopGame();$("#netStatus").textContent="Connexion perdue.";say("Connexion perdue.");}};});}
$("#createBtn").onclick=async()=>{try{mode="online";await connect();send({type:"create"});say("Salon en création…");}catch(e){say(e.message)}};
$("#joinBtn").onclick=async()=>{const c=$("#roomInput").value.trim();if(c.length!==5)return say("Entre un code de salon à 5 caractères.");try{mode="online";await connect();send({type:"join",code:c,skin:selectedSkin});say("Connexion au salon…");}catch(e){say(e.message)}};
$("#localBtn").onclick=()=>{mode="local";role="host";$("#matchLabel").textContent="MODE LOCAL";$("#roomBadge").textContent="MÊME CLAVIER";startGame();};
let peerSkin="ember";
const plats=[{x:180,w:600,y:420},{x:250,w:140,y:300},{x:570,w:140,y:300}];
function fighter(x,face,skin){return {x,y:365,vx:0,vy:0,hp:0,stocks:3,face,attack:0,stun:0,inv:0,jumps:2,held:false,landed:false,skin};}
function freshState(){return {p:[fighter(300,1,selectedSkin),fighter(660,-1,mode==="local"?(selectedSkin==="ember"?"nova":"ember"):peerSkin)],winner:0};}
function restart(){state=freshState();ended=false;$("#overlay").classList.add("hidden");}
function myInput(){return {left:!!(keys.KeyA||keys.ArrowLeft),right:!!(keys.KeyD||keys.ArrowRight),jump:!!(keys.KeyW||keys.ArrowUp||keys.Space),hit:!!(keys.KeyF||keys.KeyL)};}
function startGame(){menu.classList.add("hidden");gamePanel.classList.remove("hidden");$("#overlay").classList.add("hidden");ended=false;if(mode==="local"||role==="host")state=freshState();running=true;last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);$("#p1Name").textContent=mode==="local"?"JOUEUR 1":"HÔTE";$("#p2Name").textContent=mode==="local"?"JOUEUR 2":"INVITÉ";}
function stopGame(){running=false;cancelAnimationFrame(raf);}
function inputFor(n){if(mode==="local")return n===0?{left:!!keys.KeyA,right:!!keys.KeyD,jump:!!keys.KeyW,hit:!!keys.KeyF}:{left:!!keys.ArrowLeft,right:!!keys.ArrowRight,jump:!!keys.ArrowUp,hit:!!keys.KeyL};return n===0?myInput():peerInput;}
window.addEventListener("keydown",e=>{keys[e.code]=true;if(["ArrowLeft","ArrowRight","ArrowUp","Space"].includes(e.code))e.preventDefault();});
window.addEventListener("keyup",e=>keys[e.code]=false);
function simulate(dt){if(!state||ended)return;
state.p.forEach((p,i)=>{const inp=inputFor(i),o=state.p[1-i];p.inv-=dt;p.attack-=dt;
if(p.stun>0){p.stun-=dt;p.vx*=Math.pow(.25,dt);}else{const d=(inp.right?1:0)-(inp.left?1:0);p.vx=d*270;if(d)p.face=d;
if(inp.jump&&!p.held&&p.jumps>0){p.vy=-680;p.jumps--;}
if(inp.hit&&p.attack<=-.18){p.attack=.22;p.landed=false;}}
p.held=!!inp.jump;const feet=p.y+55;p.vy+=1800*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
for(const s of plats){if(p.vy>=0&&feet<=s.y+1&&p.y+55>=s.y&&p.x>s.x-12&&p.x<s.x+s.w+12){p.y=s.y-55;p.vy=0;p.jumps=2;}}
if(p.attack>0&&!p.landed&&o.inv<=0&&(o.x-p.x)*p.face>-20&&Math.abs(o.x-p.x)<90&&Math.abs(o.y-p.y)<70){p.landed=true;o.hp=Math.min(999,o.hp+9);o.vx=p.face*(280+o.hp*6);o.vy=-(220+o.hp*3);o.stun=.18+o.hp/600;}
if(p.x<-60||p.x>1020||p.y>620||p.y<-220){p.stocks--;Object.assign(p,{x:480,y:100,vx:0,vy:0,hp:0,stun:0,inv:2,jumps:2});}});
const dead=state.p.findIndex(p=>p.stocks<=0);if(dead>=0){state.winner=2-dead;ended=true;showEnd();}}
function loop(now){if(!running)return;const dt=Math.min(.033,(now-last)/1000);last=now;if(mode==="local"||role==="host"){simulate(dt);draw();updateHud();if(mode==="online"&&state)send({type:"state",state});}else{send({type:"input",input:myInput()});}raf=requestAnimationFrame(loop);}
function rounded(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function drawFighter(p){const s=skins[p.skin]||skins.nova;ctx.save();ctx.translate(p.x,p.y+43);ctx.globalAlpha=p.inv>0?.5:1;ctx.fillStyle="#0008";ctx.beginPath();ctx.ellipse(0,53,28,8,0,0,Math.PI*2);ctx.fill();ctx.shadowColor=s.glow;ctx.shadowBlur=14;ctx.fillStyle=s.dark;rounded(-19,-42,38,43,10);ctx.fillStyle=s.main;rounded(-17,-62,34,27,10);const top={gold:[[-14,-61],[-14,-76],[-6,-68],[0,-78],[6,-68],[14,-76],[14,-61]],shadow:[[-17,-55],[-22,-76],[-6,-62],[6,-62],[22,-76],[17,-55]],frost:[[-10,-61],[0,-80],[10,-61]],rose:[[-18,-62],[-28,-72],[-8,-70],[0,-62],[8,-70],[28,-72],[18,-62]]}[p.skin];if(top){ctx.beginPath();top.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.fill();}ctx.shadowBlur=0;ctx.fillStyle="#101a2a";ctx.fillRect(p.face===1?4:-11,-51,6,5);ctx.fillRect(p.face===1?12:-3,-51,4,5);ctx.fillStyle=s.glow;ctx.fillRect(-13,-18,26,5);ctx.fillStyle=s.dark;rounded(-20,-2,15,12,4);rounded(5,-2,15,12,4);if(p.attack>0){ctx.strokeStyle=s.glow;ctx.lineWidth=7;ctx.beginPath();ctx.arc(p.face*25,-36,35,-.9,.9);ctx.stroke();}ctx.restore();}
function draw(){if(!state)return;const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,"#101e35");g.addColorStop(1,"#172b3b");ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.strokeStyle="#ffffff0b";ctx.lineWidth=1;for(let x=0;x<w;x+=48){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}for(let y=0;y<h;y+=48){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}for(const s of plats){ctx.fillStyle="#1d4350";ctx.fillRect(s.x,s.y,s.w,s.y===420?34:12);ctx.fillStyle="#55d9d1";ctx.fillRect(s.x,s.y,s.w,3);}ctx.fillStyle="#9ab0bb";ctx.font="12px DM Sans";ctx.fillText("ARENA 01",22,28);state.p.forEach(drawFighter);}
function updateHud(){if(!state)return;state.p.forEach((p,i)=>{$(`#p${i+1}Health`).style.width=p.stocks/3*100+"%";$(`#p${i+1}Damage`).textContent=Math.floor(p.hp)+"% · "+"♥".repeat(Math.max(0,p.stocks));});}
function showEnd(){const winner=state.winner;$("#overlayTitle").textContent=`JOUEUR ${winner} GAGNE !`;$("#overlayText").textContent="Bien joué. Prêt pour la revanche ?";$("#overlay").classList.remove("hidden");}
$("#againBtn").onclick=()=>{if(mode==="online")send({type:"rematch"});else restart();};
$("#menuBtn").onclick=()=>{stopGame();if(ws){ws.close();ws=null;}gamePanel.classList.add("hidden");menu.classList.remove("hidden");say("Prêt à combattre.");};
$("#exitBtn").onclick=()=>$("#menuBtn").click();

const q=new URLSearchParams(location.search);
if(q.has("create"))$("#createBtn").click();
if(q.get("join")){$("#roomInput").value=q.get("join").toUpperCase();$("#joinBtn").click();}

fetch("/api/me",{headers:{Authorization:"Bearer "+localStorage.getItem("arenaToken")}}).then(r=>r.ok?r.json():null).then(j=>{const own=j?j.user.owned:["nova"];document.querySelectorAll(".skin").forEach(b=>{if(!own.includes(b.dataset.skin)){b.disabled=true;b.style.opacity=.3;b.title="À acheter dans la boutique";}});});
