package com.mawaeid.app;

import android.app.*;
import android.content.*;
import android.media.*;

public class AlarmReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    if ("RING".equals(i.getAction())) {
      NotificationManager nm = c.getSystemService(NotificationManager.class);
      NotificationChannel ch = new NotificationChannel("alarm", "منبه الحلقات", NotificationManager.IMPORTANCE_HIGH);
      ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
          new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
      ch.enableVibration(true);
      nm.createNotificationChannel(ch);
      Notification n = new Notification.Builder(c, "alarm")
          .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
          .setContentTitle("باقي 15 دقيقة على الحلقة")
          .setContentText(i.getStringExtra("text"))
          .setCategory(Notification.CATEGORY_ALARM)
          .setTimeoutAfter(60000)
          .setAutoCancel(true)
          .setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE))
          .build();
      n.flags |= Notification.FLAG_INSISTENT; // يفضل يرن لحد ما تقفله
      nm.notify(i.getDataString().hashCode(), n);
    }
    Alarms.schedule(c, Alarms.prefs(c).getString("json", "[]"));
  }
}
