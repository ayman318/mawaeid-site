const GITHUB_API = "https://api.github.com";
const FILE_PATH = process.env.DATA_FILE_PATH || "data/appointments.json";
function config() {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, ADMIN_PASSWORD } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO || !ADMIN_PASSWORD) {
    throw new Error("إعدادات GitHub أو كلمة مرور الإدارة غير مكتملة في Vercel.");
  }
  return { token:GITHUB_TOKEN, owner:GITHUB_OWNER, repo:GITHUB_REPO, branch:process.env.GITHUB_BRANCH||"main", adminPassword:ADMIN_PASSWORD };
}
function send(res,status,data){res.status(status).setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.end(JSON.stringify(data))}
async function githubRequest(url,options={}) {
  const c=config();const r=await fetch(url,{...options,headers:{"Authorization":`Bearer ${c.token}`,"Accept":"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28",...(options.headers||{})}});
  const b=await r.json().catch(()=>({}));if(!r.ok){let e=new Error(b.message||`GitHub API error: ${r.status}`);e.status=r.status;throw e}return b;
}
function fileUrl(){const c=config();return `${GITHUB_API}/repos/${c.owner}/${c.repo}/contents/${FILE_PATH}`}
async function readAppointments(){try{let d=await githubRequest(`${fileUrl()}?ref=${encodeURIComponent(config().branch)}`);let raw=Buffer.from(d.content||"","base64").toString("utf8");let list=JSON.parse(raw||"[]");return {appointments:Array.isArray(list)?list:[],sha:d.sha}}catch(e){if(e.status===404)return {appointments:[],sha:null};throw e}}
async function saveAppointments(list,sha){const c=config();let p={message:"Update Quran lesson schedule",content:Buffer.from(JSON.stringify(list,null,2),"utf8").toString("base64"),branch:c.branch};if(sha)p.sha=sha;return githubRequest(fileUrl(),{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(p)})}
function validTime(t){return /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(t)}
function clean(s,n=70){return String(s||"").trim().replace(/\s+/g," ").slice(0,n)}
function sameSlot(a,day,time,except){return a.id!==except&&a.day===day&&a.time===time}
module.exports=async function handler(req,res){
 try{
  const c=config();
  if(req.method==="GET"){const d=await readAppointments();return send(res,200,{appointments:d.appointments})}
  if(req.method!=="POST"){res.setHeader("Allow","GET, POST");return send(res,405,{error:"طريقة الطلب غير مدعومة."})}
  const key=String(req.headers["x-admin-key"]||"");
  const body=typeof req.body==="string"?JSON.parse(req.body):(req.body||{});
  if(key!==c.adminPassword)return send(res,401,{error:"كلمة مرور الإدارة غير صحيحة."});
  if(body.action==="verify")return send(res,200,{ok:true});
  if(!["add","update","delete"].includes(body.action))return send(res,400,{error:"طلب غير معروف."});
  const days=["السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة"];
  for(let attempt=0;attempt<4;attempt++){
   const current=await readAppointments();let list=current.appointments;
   if(body.action==="delete"){
    const id=String(body.id||"");if(!list.some(a=>a.id===id))return send(res,404,{error:"الحلقة غير موجودة، ربما حُذفت بالفعل."});
    list=list.filter(a=>a.id!==id);
   }else{
    const group=clean(body.group),day=String(body.day||""),time=String(body.time||""),note=clean(body.note,120),id=String(body.id||"");
    if(!group||!days.includes(day)||!validTime(time))return send(res,400,{error:"راجع اسم المجموعة واليوم والساعة."});
    const occupied=list.find(a=>sameSlot(a,day,time,body.action==="update"?id:null));
    if(occupied)return send(res,409,{error:`هذا الموعد محجوز بالفعل لمجموعة «${occupied.group}» يوم ${occupied.day} الساعة ${occupied.time}. اختر وقتًا آخر.`});
    if(body.action==="add")list=[...list,{id:`${Date.now()}-${Math.random().toString(36).slice(2,9)}`,group,day,time,note,createdAt:new Date().toISOString()}];
    else {if(!list.some(a=>a.id===id))return send(res,404,{error:"الحلقة غير موجودة."});list=list.map(a=>a.id===id?{...a,group,day,time,note,updatedAt:new Date().toISOString()}:a)}
   }
   try{await saveAppointments(list,current.sha);return send(res,200,{ok:true,appointments:list})}catch(e){if(e.status===409&&attempt<3)continue;throw e}
  }
  return send(res,409,{error:"حدث تعديل متزامن. حدّث الصفحة وحاول مرة أخرى."});
 }catch(e){console.error(e);return send(res,500,{error:e.message||"حدث خطأ في الخادم."})}
};