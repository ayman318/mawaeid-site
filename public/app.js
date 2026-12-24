// ===== تصدير PDF وصورة، تثبيت التطبيق، والمنبه =====
const LEAD_MIN = 15; // المنبه قبل كل حلقة بكام دقيقة

function drawSchedule() {
  const list = sorted(), W = 1240, pageH = 1754, pad = 60, pages = [];
  let canvas, ctx, y;
  const text = (t, x, ty, font, color = "#173b2a", align = "right") => {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.direction = "rtl";
    ctx.fillText(t, x, ty, W - pad * 2 - 40);
  };
  const newPage = () => {
    canvas = document.createElement("canvas"); canvas.width = W; canvas.height = pageH;
    pages.push(canvas); ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, pageH);
    text("جدول مجموعات تحفيظ القرآن الكريم", W / 2, 90, "bold 40px Tahoma,Arial", "#173b2a", "center");
    text("إشراف الشيخ Ahmed Elsheikh", W / 2, 140, "26px Tahoma,Arial", "#637568", "center");
    y = 180;
  };
  newPage();
  days.forEach(day => {
    const items = list.filter(a => a.day === day);
    const lines = items.length ? items.map(a => `${a.time} — ${a.group}${a.note ? " (" + a.note + ")" : ""}`) : ["لا توجد حلقات"];
    let header = false;
    lines.forEach(line => {
      if (y + (header ? 46 : 110) > pageH - pad) { newPage(); header = false; }
      if (!header) {
        ctx.fillStyle = "#e8efe8"; ctx.fillRect(pad, y, W - pad * 2, 56);
        text(day, W - pad - 20, y + 39, "bold 30px Tahoma,Arial"); y += 64; header = true;
      }
      text(line, W - pad - 20, y + 32, "26px Tahoma,Arial"); y += 46;
    });
    y += 18;
  });
  return pages;
}

const bytes = dataUrl => Uint8Array.from(atob(dataUrl.split(",")[1]), c => c.charCodeAt(0));

// ملف PDF بسيط: كل صفحة A4 عبارة عن صورة، عشان العربي يظهر مظبوط
function makePdf(pages) {
  const enc = new TextEncoder(), parts = [], offsets = [];
  let size = 0;
  const push = d => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (n, head, stream) => {
    offsets[n] = size; push(`${n} 0 obj\n${head}\n`);
    if (stream) { push("stream\n"); push(stream); push("\nendstream\n"); }
    push("endobj\n");
  };
  push("%PDF-1.4\n");
  obj(1, "<</Type/Catalog/Pages 2 0 R>>");
  obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}]>>`);
  pages.forEach((c, i) => {
    const n = 3 + i * 3, img = bytes(c.toDataURL("image/jpeg", 0.92)), draw = "q 595 0 0 842 0 0 cm /I Do Q";
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
    obj(n + 1, `<</Length ${draw.length}>>`, draw);
    obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>`, img);
  });
  const xref = size, count = offsets.length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) push(String(offsets[n]).padStart(10, "0") + " 00000 n \n");
  push(`trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}

function saveFile(blob, name) {
  if (window.Android) {
    const reader = new FileReader();
    reader.onload = () => Android.saveFile(name, blob.type, reader.result.split(",")[1]);
    return reader.readAsDataURL(blob);
  }
  const file = new File([blob], name, { type: blob.type });
  const download = () => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] }))
    navigator.share({ files: [file] }).catch(e => { if (e.name !== "AbortError") download(); });
  else download();
}
const ready = () => appointments.length || (message("لا توجد مواعيد لتصديرها."), false);

$("downloadPdf").onclick = () => ready() && saveFile(makePdf(drawSchedule()), "جدول-التحفيظ.pdf");
$("downloadImage").onclick = () => ready() && drawSchedule().forEach((c, i) =>
  saveFile(new Blob([bytes(c.toDataURL("image/png"))], { type: "image/png" }), `جدول-التحفيظ-${i + 1}.png`));

// ---------- المنبه ----------
function nextLesson(a, now = new Date()) {
  const d = new Date(now), weekday = (days.indexOf(a.day) + 6) % 7; // السبت = 6
  d.setDate(d.getDate() + (weekday - d.getDay() + 7) % 7);
  d.setHours(Math.floor(mins(a.time) / 60), mins(a.time) % 60, 0, 0);
  if (d <= now) d.setDate(d.getDate() + 7);
  return d;
}
let audio, ringer;
const unlock = () => { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume(); };
function beep() {
  navigator.vibrate?.([400, 200, 400]);
  if (!audio) return;
  [0, .35, .7].forEach(t => {
    const o = audio.createOscillator(); o.frequency.value = 880; o.connect(audio.destination);
    o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .22);
  });
}
function stopRing() { clearInterval(ringer); ringer = null; $("ring").classList.add("hidden"); }
function ring(texts) {
  $("ringText").textContent = texts.join("\n"); $("ring").classList.remove("hidden");
  if (!ringer) { beep(); ringer = setInterval(beep, 1500); setTimeout(stopRing, 60000); }
  if (window.Notification?.permission === "granted")
    navigator.serviceWorker?.ready.then(r => r.showNotification("تذكير بموعد الحلقة", { body: texts.join("\n"), icon: "/icon-192.png" }));
}
function checkAlarms() {
  if (localStorage.alarmOn !== "1") return;
  const done = JSON.parse(localStorage.rang || "[]"), due = [], now = Date.now();
  appointments.forEach(a => {
    const at = nextLesson(a).getTime(), key = a.id + "@" + at;
    if (now >= at - LEAD_MIN * 6e4 && !done.includes(key)) { done.push(key); due.push(`${a.group}: ${a.day} ${a.time}`); }
  });
  if (due.length) { localStorage.rang = JSON.stringify(done.slice(-300)); ring(due); }
}
const label = () => $("alarmBtn").textContent = localStorage.alarmOn === "1" ? "🔔 المنبه شغال" : "🔕 تشغيل المنبه";
$("alarmBtn").onclick = async () => {
  unlock();
  localStorage.alarmOn = localStorage.alarmOn === "1" ? "0" : "1"; label();
  if (localStorage.alarmOn !== "1") return stopRing();
  beep();
  message(`المنبه هيرن قبل كل حلقة بـ ${LEAD_MIN} دقيقة طالما التطبيق مفتوح. عشان يرن وهو مقفول اضغط «أضف للتقويم».`, "success");
  await window.Notification?.requestPermission();
  checkAlarms();
};
document.addEventListener("pointerdown", () => localStorage.alarmOn === "1" && unlock());
$("ringStop").onclick = stopRing;

// ملف تقويم: الموبايل نفسه يرن حتى لو التطبيق مقفول
$("calendarBtn").onclick = () => {
  if (!ready()) return;
  const p = n => String(n).padStart(2, "0");
  const stamp = d => `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`;
  const clean = s => String(s).replace(/[\\;,]/g, "\\$&").replace(/\n/g, " ");
  const events = appointments.flatMap(a => ["BEGIN:VEVENT", `UID:${a.id}@mawaeid`, `DTSTAMP:${stamp(new Date())}Z`,
    `DTSTART:${stamp(nextLesson(a))}`, "DURATION:PT1H", "RRULE:FREQ=WEEKLY", `SUMMARY:${clean("حلقة " + a.group)}`,
    "BEGIN:VALARM", `TRIGGER:-PT${LEAD_MIN}M`, "ACTION:DISPLAY", "DESCRIPTION:تذكير بالحلقة", "END:VALARM", "END:VEVENT"]);
  saveFile(new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mawaeid//AR", ...events, "END:VCALENDAR"].join("\r\n")], { type: "text/calendar" }), "حلقات-التحفيظ.ics");
};

// ---------- التطبيق ----------
let installPrompt;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installPrompt = e; });
$("installBtn").onclick = () => installPrompt ? installPrompt.prompt()
  : message("من قائمة المتصفح اختر «إضافة إلى الشاشة الرئيسية» (في الآيفون: زر المشاركة في Safari).", "success");
navigator.serviceWorker?.register("/sw.js");
label();
setInterval(checkAlarms, 20000);
setTimeout(checkAlarms, 3000);

// داخل تطبيق أندرويد: المنبه بيتظبط من الموبايل نفسه
if (window.Android) {
  ["alarmBtn", "calendarBtn", "installBtn"].forEach(id => $(id).classList.add("hidden"));
  localStorage.alarmOn = "0";
  const show = render;
  render = () => { show(); Android.update(JSON.stringify(appointments)); };
}
