const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const WebSocket = require("ws");

const PORT = Number(process.env.PORT || 3000);
const DB_FILE = path.join(process.env.DATA_DIR||__dirname, "data.json");
const rooms = new Map(), sockets = new Set(), sessions = new Map();
const mime = {".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon"};
const initial = {users:[], bans:[], shop:[
  {id:"nova",name:"Nova",rarity:"Commun",price:0,description:"Le combattant turquoise."},
  {id:"volt",name:"Volt",rarity:"Rare",price:500,description:"Une énergie électrique."},
  {id:"moss",name:"Moss",rarity:"Rare",price:500,description:"Un style inspiré de la nature."},
  {id:"ember",name:"Ember",rarity:"Épique",price:900,description:"Un combattant incandescent."},
  {id:"frost",name:"Frost",rarity:"Épique",price:700,description:"Skin Frost."},
  {id:"shadow",name:"Shadow",rarity:"Épique",price:900,description:"Skin Shadow."},
  {id:"rose",name:"Rose",rarity:"Épique",price:700,description:"Skin Rose."},
  {id:"gold",name:"Gold",rarity:"Légendaire",price:2000,description:"Skin Gold."}
]};
function loadDB(){try{return JSON.parse(fs.readFileSync(DB_FILE,"utf8"))}catch{return structuredClone(initial)}}
let db=loadDB();
for(const item of initial.shop)if(!db.shop.some(x=>x.id===item.id))db.shop.push(item);
function save(){fs.writeFileSync(DB_FILE,JSON.stringify(db,null,2))}
function hash(password,salt=crypto.randomBytes(16).toString("hex")){return {salt,hash:crypto.scryptSync(password,salt,64).toString("hex")}}
function verify(password,entry){return crypto.timingSafeEqual(Buffer.from(hash(password,entry.salt).hash,"hex"),Buffer.from(entry.hash,"hex"))}
function safeUser(u){return {username:u.username,role:u.role,coins:u.coins||0,owned:u.owned||["nova"]}}
const adminName=process.env.ADMIN_USER||"admin";
const given=process.env.ADMIN_PASSWORD||"";
const adminPass=given.length>=12?given:crypto.randomBytes(12).toString("base64url");
if(!db.users.some(u=>u.username.toLowerCase()===adminName.toLowerCase()) && !db.users.some(u=>u.role==="admin")){
  fs.writeFileSync(path.join(__dirname,"ADMIN.txt"),`Utilisateur : ${adminName}\nMot de passe : ${adminPass}\n`);
  const h=hash(adminPass); db.users.push({username:adminName,...h,role:"admin",coins:9999,owned:[]}); save();
}
for(const u of db.users)if(u.role==="admin")u.owned=db.shop.map(x=>x.id);
save();
function send(ws,data){if(ws&&ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data))}
function json(res,status,obj){res.writeHead(status,{"Content-Type":"application/json","Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS","Cache-Control":"no-store"});res.end(JSON.stringify(obj))}
function body(req){return new Promise((resolve,reject)=>{let s="";req.on("data",c=>{s+=c;if(s.length>1e6)reject(new Error("Body trop volumineux"))});req.on("end",()=>{try{resolve(s?JSON.parse(s):{})}catch{reject(new Error("JSON invalide"))}})})}
function auth(req){const token=(req.headers.authorization||"").replace(/^Bearer\s+/i,"");const sess=sessions.get(token);if(!sess)return null;const user=db.users.find(u=>u.username===sess.username);return user?{user,token}:null}
function isBanned(username){return db.bans.find(b=>b.username.toLowerCase()===username.toLowerCase()&&(!b.expiresAt||b.expiresAt>Date.now()))}
function drop(name,why){let n=0;for(const k of sockets)if(k.username===name){k.close(4001,why);n++;}return n}
function command(cmd,a,admin){
 if(cmd==="help")return "/list\n/give pseudo pièces\n/skin pseudo id|all\n/ban pseudo heures(0=permanent) motif\n/unban pseudo\n/kick pseudo\n/announce message\nSkins : "+db.shop.map(x=>x.id).join(", ");
 if(cmd==="list")return db.users.map(u=>`${u.username} (${u.role}) ${u.coins||0} pièces`).join("\n");
 if(cmd==="announce"){for(const k of sockets)send(k,{type:"announce",text:a.join(" ").slice(0,200)});return "Annonce envoyée aux joueurs en partie.";}
 const u=db.users.find(x=>x.username.toLowerCase()===String(a[0]||"").toLowerCase());
 if(!u)return "Commande ou joueur inconnu. Tape /help";
 if(cmd==="give"){const n=Math.floor(Number(a[1]));if(!Number.isFinite(n))return "Montant invalide.";u.coins=Math.max(0,(u.coins||0)+n);save();return `${u.username} a ${u.coins} pièces.`;}
 if(cmd==="skin"){const ids=db.shop.map(x=>x.id);if(a[1]!=="all"&&!ids.includes(a[1]))return "Skin inconnu.";u.owned=[...new Set([...(u.owned||[]),...(a[1]==="all"?ids:[a[1]])])];save();return "Skin donné.";}
 if(cmd==="kick")return `${drop(u.username,"Expulsé")} connexion(s) coupée(s).`;
 if(cmd==="unban"){db.bans=db.bans.filter(x=>x.username!==u.username);save();return "Débanni.";}
 if(cmd==="ban"){if(u.role==="admin")return "Impossible de bannir un admin.";const h=Number(a[1]||0);if(!(h>=0))return "Durée invalide.";db.bans=db.bans.filter(x=>x.username!==u.username);db.bans.push({username:u.username,reason:a.slice(2).join(" ").slice(0,200)||"Non précisé",createdAt:Date.now(),expiresAt:h?Date.now()+h*3600000:null,by:admin.username});save();for(const [t,se] of sessions)if(se.username===u.username)sessions.delete(t);drop(u.username,"Banni");return "Banni.";}
 return "Commande inconnue. Tape /help";
}
const fails=new Map();
async function api(req,res,url){
 if(req.method==="OPTIONS")return json(res,204,{});
 if(url.pathname==="/api/status"&&req.method==="GET")return json(res,200,{online:true,players:sockets.size,rooms:rooms.size});
 if(url.pathname==="/api/register"&&req.method==="POST"){const b=await body(req),username=String(b.username||"").trim(),password=String(b.password||"");if(!/^[a-zA-Z0-9_]{3,18}$/.test(username)||password.length<10)return json(res,400,{error:"Pseudo : 3 à 18 caractères (lettres, chiffres, _). Mot de passe : 10 caractères minimum."});if(db.users.some(u=>u.username.toLowerCase()===username.toLowerCase()))return json(res,409,{error:"Ce pseudo existe déjà."});const h=hash(password),u={username,...h,role:"player",coins:1000,owned:["nova"]};db.users.push(u);save();const token=crypto.randomBytes(32).toString("hex");sessions.set(token,{username});return json(res,201,{token,user:safeUser(u)});}
 if(url.pathname==="/api/login"&&req.method==="POST"){const b=await body(req),name=String(b.username||"").toLowerCase().slice(0,18),u=db.users.find(x=>x.username.toLowerCase()===name);let f=fails.get(name);if(!f||Date.now()>f.until)f={n:0,until:Date.now()+300000};if(f.n>=10)return json(res,429,{error:"Trop d'essais. Réessaie dans 5 minutes."});if(!u||!verify(String(b.password||""),u)){f.n++;fails.set(name,f);return json(res,401,{error:"Identifiants incorrects."});}fails.delete(name);if(isBanned(u.username))return json(res,403,{error:"Compte banni : "+(isBanned(u.username).reason||"aucun motif indiqué")});const token=crypto.randomBytes(32).toString("hex");sessions.set(token,{username:u.username});return json(res,200,{token,user:safeUser(u)});}
 const session=auth(req);
 if(url.pathname==="/api/me"&&req.method==="GET")return session?json(res,200,{user:safeUser(session.user)}):json(res,401,{error:"Non connecté."});
 if(url.pathname==="/api/logout"&&req.method==="POST"){if(session)sessions.delete(session.token);return json(res,200,{ok:true});}
 if(url.pathname==="/api/shop"&&req.method==="GET")return json(res,200,{items:db.shop});
 if(url.pathname==="/api/shop/buy"&&req.method==="POST"){if(!session)return json(res,401,{error:"Connecte-toi."});const b=await body(req),item=db.shop.find(x=>x.id===b.id);if(!item)return json(res,404,{error:"Skin introuvable."});if((session.user.owned||[]).includes(item.id))return json(res,409,{error:"Tu possèdes déjà ce skin."});if((session.user.coins||0)<item.price)return json(res,400,{error:"Pas assez de pièces."});session.user.coins-=item.price;session.user.owned.push(item.id);save();return json(res,200,{user:safeUser(session.user)});}
 if(url.pathname.startsWith("/api/admin/")){
  if(!session)return json(res,401,{error:"Connexion requise."});
  if(session.user.role!=="admin")return json(res,403,{error:"Accès administrateur refusé."});
  if(url.pathname==="/api/admin/players"&&req.method==="GET")return json(res,200,{players:db.users.map(u=>({...safeUser(u),banned:!!isBanned(u.username)})),online:sockets.size});
  if(url.pathname==="/api/admin/bans"&&req.method==="GET")return json(res,200,{bans:db.bans});
  if(url.pathname==="/api/admin/ban"&&req.method==="POST"){const b=await body(req),u=db.users.find(x=>x.username.toLowerCase()===String(b.username||"").toLowerCase());if(!u)return json(res,404,{error:"Joueur introuvable."});if(u.role==="admin")return json(res,400,{error:"Impossible de bannir un administrateur."});const duration=Number(b.durationHours||0),ban={username:u.username,reason:String(b.reason||"Non précisé").slice(0,200),createdAt:Date.now(),expiresAt:duration>0?Date.now()+duration*3600000:null,by:session.user.username};db.bans=db.bans.filter(x=>x.username!==u.username);db.bans.push(ban);save();for(const [t,se] of sessions)if(se.username===u.username)sessions.delete(t);for(const k of sockets)if(k.username===u.username)k.close(4003,"Banni");return json(res,200,{ok:true});}
  if(url.pathname==="/api/admin/unban"&&req.method==="POST"){const b=await body(req);db.bans=db.bans.filter(x=>x.username.toLowerCase()!==String(b.username||"").toLowerCase());save();return json(res,200,{ok:true});}
  if(url.pathname==="/api/admin/kick"&&req.method==="POST"){const b=await body(req);let found=false;for(const sock of sockets){if(sock.username&&sock.username.toLowerCase()===String(b.username||"").toLowerCase()){sock.close(4001,"Expulsé par un administrateur");found=true;}}return json(res,200,{ok:true,found});}
  if(url.pathname==="/api/admin/command"&&req.method==="POST"){const b=await body(req),[cmd,...a]=String(b.command||"").trim().replace(/^\//,"").split(/\s+/);return json(res,200,{output:command(cmd.toLowerCase(),a,session.user)});}
  if(url.pathname==="/api/admin/shop"&&req.method==="POST"){const b=await body(req);if(!b.id||!b.name)return json(res,400,{error:"ID et nom obligatoires."});db.shop=db.shop.filter(x=>x.id!==b.id);db.shop.push({id:String(b.id).slice(0,24),name:String(b.name).slice(0,40),rarity:String(b.rarity||"Commun").slice(0,20),price:Math.max(0,Math.floor(Number(b.price)||0)),description:String(b.description||"").slice(0,160)});save();return json(res,200,{items:db.shop});}
 }
 return json(res,404,{error:"Route introuvable."});
}
const server=http.createServer(async(req,res)=>{
 const url=new URL(req.url,"http://localhost");
 if(url.pathname.startsWith("/api/")){try{return await api(req,res,url)}catch(e){return json(res,400,{error:e.message||"Erreur"})}}
 const pathname=url.pathname==="/"?"/launcher.html":url.pathname;
 if(!["/launcher.html","/launcher.css","/launcher.js","/index.html","/style.css","/client.js"].includes(pathname)){res.writeHead(404);return res.end("Not found")}
 const file=path.join(__dirname,pathname.slice(1));

 fs.readFile(file,(err,data)=>{if(err){res.writeHead(404);return res.end("Not found")}res.writeHead(200,{"Content-Type":mime[path.extname(file)]||"application/octet-stream"});res.end(data)});
});
const wss=new WebSocket.Server({server,maxPayload:16384});
function roomCode(){const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";let s="";for(let i=0;i<5;i++)s+=chars[Math.floor(Math.random()*chars.length)];return s}
wss.on("connection",ws=>{sockets.add(ws);ws.on("message",raw=>{let m;try{m=JSON.parse(raw)}catch{return}
 if(!m)return;
 if(m.type==="auth"){const se=sessions.get(m.token);if(se&&!isBanned(se.username))ws.username=se.username;return}
 if((m.type==="create"||m.type==="join")&&!ws.username)return send(ws,{type:"error",message:"Connecte-toi dans le launcher pour jouer en ligne."});
 if(m.type==="create"){let id;do{id=roomCode()}while(rooms.has(id));rooms.set(id,{host:ws,guest:null});ws.room=id;ws.role="host";send(ws,{type:"created",code:id,role:"host"});}
 else if(m.type==="join"){const id=String(m.code||"").toUpperCase().replace(/[^A-Z0-9]/g,""),r=rooms.get(id);if(!r)return send(ws,{type:"error",message:"Salon introuvable."});if(r.guest)return send(ws,{type:"error",message:"Salon complet."});r.guest=ws;ws.room=id;ws.role="guest";send(ws,{type:"joined",code:id,role:"guest"});send(r.host,{type:"peer-joined",skin:(db.users.find(u=>u.username===ws.username)?.owned||[]).includes(m.skin)?m.skin:"nova"});send(ws,{type:"peer-ready"});}
 else if(["input","state","rematch"].includes(m.type)){const r=rooms.get(ws.room);if(!r)return;if(m.type==="input"&&ws.role==="guest")send(r.host,m);if(m.type==="state"&&ws.role==="host")send(r.guest,m);if(m.type==="rematch"){send(r.host,{type:"rematch"});send(r.guest,{type:"rematch"});}}
 });ws.on("close",()=>{sockets.delete(ws);const r=rooms.get(ws.room);if(!r)return;const other=ws.role==="host"?r.guest:r.host;send(other,{type:"peer-left"});if(ws.role==="host")rooms.delete(ws.room);else r.guest=null;});});
server.listen(PORT,"0.0.0.0",()=>console.log(`ARENA DUEL server: http://localhost:${PORT}`));
