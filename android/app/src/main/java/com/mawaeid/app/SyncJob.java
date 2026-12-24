package com.mawaeid.app;

import android.app.job.*;
import org.json.JSONObject;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;

public class SyncJob extends JobService {
  @Override public boolean onStartJob(JobParameters p) {
    new Thread(() -> {
      try (InputStream in = new URL(Alarms.prefs(this).getString("url", "") + "/api/appointments").openStream()) {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        String body = new String(out.toByteArray(), StandardCharsets.UTF_8);
        Alarms.schedule(this, new JSONObject(body).getJSONArray("appointments").toString());
      } catch (Exception e) {
        android.util.Log.e("mawaeid", "sync", e);
      }
      jobFinished(p, false);
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return true; }
}
