package com.mawaeid.app;

import android.app.*;
import android.app.job.*;
import android.content.*;
import android.graphics.*;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

public class MainActivity extends Activity {
  private LinearLayout list;
  private JSONArray items = new JSONArray();
  private String key = ""; // كلمة مرور الإدارة، مش بتتحفظ على الموبايل

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
    LinearLayout root = column();
    root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
    root.setFitsSystemWindows(true);
    root.addView(text("حلقات تحفيظ القرآن الكريم\nإشراف الشيخ Ahmed Elsheikh", 20));
    root.addView(button("تحديث الجدول", () -> call(null)));
    root.addView(button("إضافة حلقة", () -> admin(() -> edit(null))));
    root.addView(button("دخول الإدارة (للتعديل والحذف)", () -> admin(() -> toast("اضغط على أي حلقة لتعديلها"))));
    root.addView(button("حفظ PDF", this::pdf));
    root.addView(button("رابط الموقع", this::askUrl));
    list = column();
    root.addView(list);
    ScrollView scroll = new ScrollView(this);
    scroll.addView(root);
    setContentView(scroll);
    try { items = new JSONArray(Alarms.prefs(this).getString("json", "[]")); } catch (JSONException e) { toast("تعذر قراءة البيانات"); }
    show();
    getSystemService(JobScheduler.class).schedule(new JobInfo.Builder(1, new ComponentName(this, SyncJob.class))
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(60 * 60 * 1000L).setPersisted(true).build());
    if (url().isEmpty()) askUrl(); else call(null);
  }

  private String url() { return Alarms.prefs(this).getString("url", ""); }
  private void toast(String s) { Toast.makeText(this, s, Toast.LENGTH_LONG).show(); }
  private LinearLayout column() {
    LinearLayout l = new LinearLayout(this);
    l.setOrientation(LinearLayout.VERTICAL);
    l.setPadding(24, 12, 24, 12);
    return l;
  }
  private TextView text(String s, int size) {
    TextView t = new TextView(this);
    t.setText(s); t.setTextSize(size); t.setPadding(8, 20, 8, 20);
    return t;
  }
  private Button button(String s, Runnable action) {
    Button x = new Button(this);
    x.setText(s); x.setOnClickListener(v -> action.run());
    return x;
  }
  private void dialog(String title, View view, Runnable ok) {
    new AlertDialog.Builder(this).setTitle(title).setView(view)
        .setPositiveButton("حفظ", (d, w) -> ok.run()).setNegativeButton("إلغاء", null).show();
  }
  private EditText input(String hint, String value) {
    EditText e = new EditText(this);
    e.setHint(hint); e.setText(value);
    return e;
  }

  private void askUrl() {
    EditText e = input("https://example.vercel.app", url());
    dialog("رابط موقعك على Vercel", e, () -> {
      String u = e.getText().toString().trim().replaceAll("/+$", "").replaceFirst("^https?://", "");
      Alarms.prefs(this).edit().putString("url", "https://" + u).apply();
      call(null);
    });
  }

  // body = null للقراءة، غير كده إضافة/تعديل/حذف. السيرفر هو اللي بيكتب على GitHub
  private void call(JSONObject body) { call(body, null); }
  private void call(JSONObject body, Runnable done) {
    String address = url() + "/api/appointments";
    new Thread(() -> {
      try {
        HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
        c.setConnectTimeout(15000); c.setReadTimeout(20000); c.setUseCaches(false);
        if (body != null) {
          c.setRequestMethod("POST"); c.setDoOutput(true);
          c.setRequestProperty("Content-Type", "application/json");
          c.setRequestProperty("X-Admin-Key", key);
          try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
        }
        int status = c.getResponseCode();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = status < 400 ? c.getInputStream() : c.getErrorStream()) {
          byte[] buf = new byte[4096];
          for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        }
        JSONObject r = new JSONObject(new String(out.toByteArray(), StandardCharsets.UTF_8));
        runOnUiThread(() -> {
          if (status >= 400) { if (status == 401) key = ""; toast(r.optString("error", "تعذر تنفيذ الطلب")); return; }
          JSONArray fresh = r.optJSONArray("appointments");
          if (fresh != null) { items = fresh; Alarms.schedule(this, items.toString()); show(); }
          if (done != null) done.run();
        });
      } catch (Exception e) {
        runOnUiThread(() -> toast("تعذر الاتصال، تأكد من النت والرابط"));
      }
    }).start();
  }

  private JSONObject json(String... pairs) {
    JSONObject o = new JSONObject();
    try { for (int i = 0; i < pairs.length; i += 2) o.put(pairs[i], pairs[i + 1]); } catch (JSONException e) { toast("خطأ في البيانات"); }
    return o;
  }
  private void admin(Runnable next) {
    if (!key.isEmpty()) { next.run(); return; }
    EditText e = input("كلمة مرور الإدارة", "");
    e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
    dialog("دخول الإدارة", e, () -> {
      key = e.getText().toString().trim();
      call(json("action", "verify"), next);
    });
  }

  private List<JSONObject> sorted() {
    List<JSONObject> l = new ArrayList<>();
    for (int i = 0; i < items.length(); i++) l.add(items.optJSONObject(i));
    l.sort(Comparator.comparingInt((JSONObject a) -> Alarms.DAYS.indexOf(a.optString("day"))).thenComparingInt(a -> minutes(a.optString("time"))));
    return l;
  }
  private int minutes(String time) {
    String[] t = time.split("[: ]");
    if (t.length < 3) return 0;
    return (Integer.parseInt(t[0]) % 12 + (t[2].equals("PM") ? 12 : 0)) * 60 + Integer.parseInt(t[1]);
  }
  private String line(JSONObject a) {
    String note = a.optString("note");
    return a.optString("time") + " - " + a.optString("group") + (note.isEmpty() ? "" : " (" + note + ")");
  }

  private void show() {
    list.removeAllViews();
    for (String day : Alarms.DAYS) {
      TextView head = text(day, 18);
      head.setTypeface(null, Typeface.BOLD);
      list.addView(head);
      for (JSONObject a : sorted()) if (day.equals(a.optString("day"))) {
        TextView row = text(line(a), 16);
        row.setOnClickListener(v -> { if (!key.isEmpty()) edit(a); });
        list.addView(row);
      }
    }
  }

  private void edit(JSONObject a) {
    LinearLayout form = column();
    EditText group = input("اسم المجموعة", a == null ? "" : a.optString("group"));
    EditText note = input("ملاحظة", a == null ? "" : a.optString("note"));
    Spinner day = new Spinner(this);
    day.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, Alarms.DAYS));
    if (a != null) day.setSelection(Math.max(0, Alarms.DAYS.indexOf(a.optString("day"))));
    int start = a == null ? 17 * 60 : minutes(a.optString("time"));
    TimePicker time = new TimePicker(this);
    time.setIs24HourView(false); time.setHour(start / 60); time.setMinute(start % 60);
    form.addView(group); form.addView(day); form.addView(time); form.addView(note);
    ScrollView scroll = new ScrollView(this);
    scroll.addView(form);
    AlertDialog.Builder d = new AlertDialog.Builder(this).setTitle(a == null ? "حلقة جديدة" : "تعديل الحلقة").setView(scroll)
        .setPositiveButton("حفظ", (x, w) -> {
          int h = time.getHour();
          String value = String.format(Locale.US, "%d:%02d %s", h % 12 == 0 ? 12 : h % 12, time.getMinute(), h < 12 ? "AM" : "PM");
          call(json("action", a == null ? "add" : "update", "id", a == null ? "" : a.optString("id"),
              "group", group.getText().toString(), "day", (String) day.getSelectedItem(), "time", value, "note", note.getText().toString()));
        }).setNegativeButton("إلغاء", null);
    if (a != null) d.setNeutralButton("حذف", (x, w) -> new AlertDialog.Builder(this).setMessage("تأكيد حذف الحلقة؟")
        .setPositiveButton("حذف", (y, z) -> call(json("action", "delete", "id", a.optString("id"))))
        .setNegativeButton("إلغاء", null).show());
    d.show();
  }

  private void pdf() {
    PdfDocument doc = new PdfDocument();
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
    p.setTextAlign(Paint.Align.RIGHT);
    List<String> lines = new ArrayList<>();
    for (String day : Alarms.DAYS) {
      lines.add(day);
      for (JSONObject a : sorted()) if (day.equals(a.optString("day"))) lines.add("    " + line(a));
    }
    PdfDocument.Page page = null;
    int y = 0, number = 0;
    for (String s : lines) {
      if (page == null || y > 800) {
        if (page != null) doc.finishPage(page);
        page = doc.startPage(new PdfDocument.PageInfo.Builder(595, 842, ++number).create());
        p.setTextSize(18);
        page.getCanvas().drawText("جدول حلقات تحفيظ القرآن الكريم", 555, 45, p);
        y = 85;
      }
      p.setTextSize(Alarms.DAYS.contains(s) ? 16 : 13);
      page.getCanvas().drawText(s, 555, y, p);
      y += 24;
    }
    doc.finishPage(page);
    try {
      ContentValues v = new ContentValues();
      v.put(MediaStore.MediaColumns.DISPLAY_NAME, "جدول-التحفيظ.pdf");
      v.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
      Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
      try (OutputStream out = getContentResolver().openOutputStream(uri)) { doc.writeTo(out); }
      toast("اتحفظ في مجلد التنزيلات");
    } catch (Exception e) {
      toast("تعذر حفظ الملف");
    }
    doc.close();
  }
}
