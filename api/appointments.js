const GITHUB_API = "https://api.github.com";
const FILE_PATH = process.env.DATA_FILE_PATH || "data/appointments.json";

function config() {
  const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_OWNER || !GITHUB_REPO) {
    throw new Error("إعدادات GitHub غير مكتملة في Vercel Environment Variables.");
  }
  return { token: GITHUB_TOKEN, owner: GITHUB_OWNER, repo: GITHUB_REPO,
    branch: process.env.GITHUB_BRANCH || "main" };
}

async function githubRequest(url, options = {}) {
  const c = config();
  const response = await fetch(url, {
    ...options,
    headers: {
      "Authorization": `Bearer ${c.token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    }
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || `GitHub API error: ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function fileUrl() {
  const c = config();
  return `${GITHUB_API}/repos/${c.owner}/${c.repo}/contents/${FILE_PATH}`;
}

async function readAppointments() {
  try {
    const data = await githubRequest(`${fileUrl()}?ref=${encodeURIComponent(config().branch)}`);
    const decoded = Buffer.from(data.content || "", "base64").toString("utf8");
    return { appointments: JSON.parse(decoded || "[]"), sha: data.sha };
  } catch (error) {
    if (error.status === 404) return { appointments: [], sha: null };
    throw error;
  }
}

async function saveAppointments(appointments, sha) {
  const c = config();
  const payload = {
    message: "Update appointments",
    content: Buffer.from(JSON.stringify(appointments, null, 2), "utf8").toString("base64"),
    branch: c.branch
  };
  if (sha) payload.sha = sha;
  return githubRequest(fileUrl(), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

function cleanName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 60);
}
function cleanGroup(value) {
  return String(value || "").trim().replace(/\s+/g, " ").slice(0, 60);
}
function validTime(value) {
  return /^(0?[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(value);
}
function sameSlot(a, day, time, exceptId = null) {
  return a.id !== exceptId && a.day === day && a.time === time;
}
function send(res, status, data) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(data));
}

module.exports = async function handler(req, res) {
  try {
    if (req.method === "GET") {
      const { appointments } = await readAppointments();
      return send(res, 200, { appointments });
    }

    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return send(res, 405, { error: "طريقة الطلب غير مدعومة." });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const action = body.action;
    const name = cleanName(body.name);

    if (!name) return send(res, 400, { error: "اكتب اسمك أولاً." });

    // A small retry loop handles occasional simultaneous GitHub file updates.
    for (let attempt = 0; attempt < 3; attempt++) {
      const current = await readAppointments();
      let list = current.appointments;

      if (action === "add") {
        const day = String(body.day || "");
        const group = cleanGroup(body.group);
        const time = String(body.time || "");
        const days = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
        if (!days.includes(day) || !group || !validTime(time)) {
          return send(res, 400, { error: "راجع اليوم واسم المجموعة والوقت." });
        }
        const occupied = list.find(a => sameSlot(a, day, time));
        if (occupied) {
          return send(res, 409, { error: "الموعد ده محجوز بالفعل لمجموعة أخرى. اختار يوم أو وقت مختلف.", appointment: occupied });
        }
        const existing = list.find(a => a.name.toLocaleLowerCase("ar") === name.toLocaleLowerCase("ar"));
        if (existing) {
          return send(res, 409, { error: "أنت مسجل بالفعل، لا يمكن إضافة موعد ثانٍ.", appointment: existing });
        }
        const appointment = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name, day, group, time, createdAt: new Date().toISOString()
        };
        list = [...list, appointment];
      } else if (action === "update" || action === "delete") {
        const id = String(body.id || "");
        const index = list.findIndex(a => a.id === id && a.name.toLocaleLowerCase("ar") === name.toLocaleLowerCase("ar"));
        if (index < 0) return send(res, 404, { error: "لم نعثر على موعد بهذا الاسم. تأكد من كتابة الاسم نفسه." });
        if (action === "delete") {
          list = list.filter(a => a.id !== id);
        } else {
          const day = String(body.day || "");
          const group = cleanGroup(body.group);
          const time = String(body.time || "");
          const days = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
          if (!days.includes(day) || !group || !validTime(time)) {
            return send(res, 400, { error: "راجع اليوم واسم المجموعة والوقت." });
          }
          const occupied = list.find(a => sameSlot(a, day, time, id));
          if (occupied) {
            return send(res, 409, { error: "الموعد ده محجوز بالفعل لمجموعة أخرى. اختار يوم أو وقت مختلف.", appointment: occupied });
          }
          list = list.map(a => a.id === id ? { ...a, day, group, time, updatedAt: new Date().toISOString() } : a);
        }
      } else {
        return send(res, 400, { error: "طلب غير معروف." });
      }

      try {
        await saveAppointments(list, current.sha);
        return send(res, 200, { ok: true, appointments: list });
      } catch (error) {
        if (error.status === 409 && attempt < 2) continue;
        throw error;
      }
    }
    return send(res, 409, { error: "فيه تحديث حصل في نفس اللحظة. جرّب مرة تانية." });
  } catch (error) {
    console.error(error);
    return send(res, 500, { error: error.message || "حصل خطأ في الخادم." });
  }
};