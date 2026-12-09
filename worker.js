const OWNER = "psh41781-svg";
const REPO = "bazi-khane-arabi-hossein-jalili";
const BRANCH = "main";

function json(data, status=200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
function b64utf8(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (let i=0; i<bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign","verify"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
async function makeSession(secret) {
  const payload = btoa(JSON.stringify({ exp: Date.now()+8*60*60*1000, nonce: crypto.randomUUID() })).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
  return payload + "." + await hmac(secret, payload);
}
async function validSession(request, secret) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)teacher_session=([^;]+)/);
  if (!match) return false;
  const parts = match[1].split(".");
  if (parts.length !== 2 || !(await hmac(secret, parts[0]) === parts[1])) return false;
  try {
    const payload = JSON.parse(atob(parts[0].replace(/-/g,"+").replace(/_/g,"/")));
    return Number(payload.exp) > Date.now();
  } catch { return false; }
}
function cookie(value, maxAge) {
  return "teacher_session="+value+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+maxAge;
}
async function github(path, method="GET", body=null) {
  const url = "https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/"+path;
  const headers = {
    "Authorization": "Bearer "+(env.GITHUB_TOKEN || ""),
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "BaziKhaneArabi-TeacherPanel"
  };
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(url, {method, headers, body: body ? JSON.stringify(body) : undefined});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error("GitHub API "+response.status+": "+(data.message || "خطا"));
  return data;
}
async function readFile(path, fallback, env) {
  const url = "https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/"+path+"?ref="+BRANCH;
  const response = await fetch(url, {headers:{
    "Authorization":"Bearer "+(env.GITHUB_TOKEN || ""),
    "Accept":"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28",
    "User-Agent":"BaziKhaneArabi-TeacherPanel"
  }});
  if (response.status === 404) return {value:fallback, sha:null};
  const data = await response.json();
  if (!response.ok) throw new Error("خواندن فایل از مخزن ناموفق بود: "+response.status);
  const bytes = Uint8Array.from(atob(data.content.replace(/\n/g,"")), c=>c.charCodeAt(0));
  const decoded = new TextDecoder().decode(bytes);
  const value = JSON.parse(decoded);
  if (path === "games.json" && Array.isArray(value.games)) value.games = value.games.map((game,index)=>({...game,id:game.id || "legacy-"+index}));
  return {value, sha:data.sha};
}
async function writeFile(path, value, sha, message, env) {
  const body = {message, content:b64utf8(JSON.stringify(value,null,2)+"\n"), branch:BRANCH};
  if (sha) body.sha = sha;
  const url = "https://api.github.com/repos/"+OWNER+"/"+REPO+"/contents/"+path;
  const response = await fetch(url,{method:"PUT",headers:{
    "Authorization":"Bearer "+(env.GITHUB_TOKEN || ""),
    "Accept":"application/vnd.github+json",
    "X-GitHub-Api-Version":"2022-11-28",
    "User-Agent":"BaziKhaneArabi-TeacherPanel",
    "Content-Type":"application/json"
  },body:JSON.stringify(body)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error("ذخیره در مخزن ناموفق بود: "+response.status+" "+(data.message||""));
  return data;
}
async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/api/login" && request.method === "POST") {
    const body = await request.json().catch(()=>({}));
    if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return json({error:"تنظیمات امنیتی پنل کامل نیست."},503);
    if (typeof body.password !== "string" || body.password.length > 200 || body.password !== env.ADMIN_PASSWORD) {
      return json({error:"رمز عبور درست نیست."},401);
    }
    const session = await makeSession(env.SESSION_SECRET);
    return new Response(JSON.stringify({ok:true}),{headers:{
      "content-type":"application/json; charset=utf-8",
      "cache-control":"no-store",
      "set-cookie":cookie(session,8*60*60)
    }});
  }
  if (path === "/api/logout" && request.method === "POST") {
    return new Response(JSON.stringify({ok:true}),{headers:{
      "content-type":"application/json; charset=utf-8",
      "set-cookie":cookie("",0)
    }});
  }
  if (!path.startsWith("/api/")) return env.ASSETS.fetch(request);
  if (!(await validSession(request, env.SESSION_SECRET || ""))) return json({error:"ابتدا وارد پنل معلم شوید."},401);
  if (request.headers.get("Origin") !== url.origin) return json({error:"درخواست نامعتبر است."},403);

  try {
    if (path === "/api/games" && request.method === "GET") {
      const file = await readFile("games.json",{games:[]},env);
      return json(file.value);
    }
    if (path === "/api/games" && request.method === "POST") {
      const body = await request.json();
      const name = String(body.name||"").trim();
      const creator = String(body.creator||"").trim();
      const grade = String(body.grade||"").trim();
      const gameUrl = String(body.url||"").trim();
      if (!name || !creator || !["7","8","9"].includes(grade) || !/^https?:\/\//i.test(gameUrl)) return json({error:"نام بازی، سازنده، پایه و لینک معتبر الزامی است."},400);
      const file = await readFile("games.json",{games:[]});
      const games = Array.isArray(file.value.games) ? file.value.games : [];
      const record = {name,creator,grade,url:gameUrl};
      if (body.id) {
        const index = games.findIndex(g=>g.id===body.id);
        if (index < 0) return json({error:"بازی موردنظر پیدا نشد."},404);
        games[index] = {...games[index],...record};
      } else {
        record.id = crypto.randomUUID();
        games.push(record);
      }
      await writeFile("games.json",{games},file.sha,"Manage games from teacher panel",env);
      return json({ok:true,games});
    }
    if (path === "/api/games" && request.method === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) return json({error:"شناسه بازی مشخص نیست."},400);
      const file = await readFile("games.json",{games:[]});
      const games = (file.value.games||[]).filter(g=>g.id!==id);
      if (games.length === (file.value.games||[]).length) return json({error:"بازی پیدا نشد."},404);
      await writeFile("games.json",{games},file.sha,"Delete game from teacher panel",env);
      return json({ok:true,games});
    }
    if (path === "/api/settings" && request.method === "GET") {
      const file = await readFile("settings.json",{destinationUrl:"https://eitaa.com/JaliliTakalifarabi",destinationLabel:"ارتباط با معلم در ایتا"},env);
      return json(file.value);
    }
    if (path === "/api/settings" && request.method === "POST") {
      const body = await request.json();
      let parsed;
      try { parsed = new URL(String(body.destinationUrl||"")); } catch { return json({error:"لینک مقصد معتبر نیست."},400); }
      if (parsed.protocol!=="https:" || parsed.hostname!=="eitaa.com") return json({error:"فعلاً فقط لینک معتبر ایتا پذیرفته می‌شود."},400);
      const file = await readFile("settings.json",{},env);
      const value = {destinationUrl:parsed.href,destinationLabel:"ارتباط با معلم در ایتا"};
      await writeFile("settings.json",value,file.sha,"Update Eitaa destination from teacher panel",env);
      return json({ok:true,settings:value});
    }
    return json({error:"مسیر پیدا نشد."},404);
  } catch (error) {
    return json({error:error.message || "خطای نامشخص هنگام ذخیره."},500);
  }
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/") return Response.redirect(url.origin+"/admin.html",302);
    return handle(request,env);
  }
};