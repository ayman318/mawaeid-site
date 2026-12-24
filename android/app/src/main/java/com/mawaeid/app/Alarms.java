package com.mawaeid.app;

import android.app.*;
import android.content.*;
import org.json.*;
import java.util.*;

final class Alarms {
  static final long LEAD = 15 * 60 * 1000L;
  static final List<String> DAYS = Arrays.asList("السبت","الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة");

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("m", Context.MODE_PRIVATE); }

  private static Intent intent(Context c, String code) {
    return new Intent(c, AlarmReceiver.class).setAction("RING").setData(android.net.Uri.parse("alarm:" + code));
  }

  static synchronized void schedule(Context c, String json) {
    try {
      JSONArray list = new JSONArray(json);
      AlarmManager am = c.getSystemService(AlarmManager.class);
      for (String code : prefs(c).getStringSet("codes", new HashSet<>())) {
        PendingIntent old = PendingIntent.getBroadcast(c, 0, intent(c, code), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (old != null) am.cancel(old);
      }
      Set<String> codes = new HashSet<>();
      PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
      for (int i = 0; i < list.length(); i++) {
        JSONObject a = list.getJSONObject(i);
        String[] t = a.getString("time").split("[: ]");
        int day = DAYS.indexOf(a.getString("day"));
        if (day < 0) continue;
        Calendar when = Calendar.getInstance();
        when.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t[0]) % 12 + (t[2].equals("PM") ? 12 : 0));
        when.set(Calendar.MINUTE, Integer.parseInt(t[1]));
        when.set(Calendar.SECOND, 0);
        when.set(Calendar.MILLISECOND, 0);
        int target = day == 0 ? Calendar.SATURDAY : day;
        while (when.get(Calendar.DAY_OF_WEEK) != target || when.getTimeInMillis() - LEAD <= System.currentTimeMillis())
          when.add(Calendar.DATE, 1);
        String code = a.getString("id");
        Intent ring = intent(c, code).putExtra("text", a.getString("group") + " - " + a.getString("time"));
        PendingIntent pi = PendingIntent.getBroadcast(c, 0, ring, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(when.getTimeInMillis() - LEAD, open), pi);
        codes.add(code);
      }
      prefs(c).edit().putString("json", json).putStringSet("codes", codes).apply();
    } catch (Exception e) {
      android.util.Log.e("mawaeid", "schedule", e);
    }
  }
}
