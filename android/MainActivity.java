package com.xthepug.simuladoroptcg;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** El juego entero va dentro del .apk; esta ventana lo sirve como si fuera una web en http://simulador.localhost. */
public class MainActivity extends Activity {
  private static final String HOST = "simulador.localhost";
  private static final Pattern CARD = Pattern.compile("((?:(?:OP|ST|EB|PRB)\\d\\d|P)-\\d{3})(_[a-z]\\d{1,2})?(_small)?");
  private static final Map<String, String> MIME = Map.of("html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "jpg", "image/jpeg", "png", "image/png", "mp4", "video/mp4", "webm", "video/webm");
  private WebView web;
  private ValueCallback<Uri[]> picking;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(8, 41, 54));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setUseWideViewPort(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setBuiltInZoomControls(true); s.setDisplayZoomControls(false); // ampliar con dos dedos
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return HOST.equals(r.getUrl().getHost()) ? serve(r.getUrl().getPath()) : null; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = done;
        try { startActivityForResult(p.createIntent(), 1); } catch (android.content.ActivityNotFoundException e) { picking = null; return false; }
        return true;
      }
    });
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.rgb(8, 41, 54));
    root.addView(web);
    // Ni la camara ni el teclado tapan el juego.
    root.setOnApplyWindowInsetsListener((v, in) -> { Insets i = in.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); v.setPadding(i.left, i.top, i.right, i.bottom); return WindowInsets.CONSUMED; });
    setContentView(root);
    getWindow().setDecorFitsSystemWindows(false);
    if (state == null || web.restoreState(state) == null) web.loadUrl("http://" + HOST + "/");
  }

  @Override public void onWindowFocusChanged(boolean focus) {
    super.onWindowFocusChanged(focus);
    WindowInsetsController c = getWindow().getInsetsController();
    if (!focus || c == null) return;
    c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    c.hide(WindowInsets.Type.systemBars());
  }
  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override protected void onActivityResult(int request, int result, Intent data) {
    if (picking != null) picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
    picking = null;
  }
  /** Atras no cierra la partida: vuelve de una carta en grande o deja la aplicacion en segundo plano. */
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

  private WebResourceResponse serve(String path) {
    for (String file : files(path)) {
      try {
        InputStream in = getAssets().open(file);
        String mime = MIME.getOrDefault(file.substring(file.lastIndexOf('.') + 1), "application/octet-stream");
        return new WebResourceResponse(mime, mime.startsWith("text/") || mime.endsWith("json") ? "utf-8" : null, in);
      } catch (IOException e) { /* se prueba el siguiente */ }
    }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
  }

  /** Mismo orden que imageFiles en server/images.ts. */
  private static List<String> files(String path) {
    List<String> f = new ArrayList<>();
    if (path == null || path.equals("/") || path.isEmpty()) { f.add("index.html"); return f; }
    if (!path.startsWith("/img/")) { f.add(path.substring(1)); return f; }
    String key = path.substring(5);
    Matcher m = CARD.matcher(key);
    if (!m.matches()) { f.add("imagenes/" + key + ".png"); return f; }
    String id = m.group(1), small = m.group(3) == null ? "" : "_small";
    if (m.group(2) != null) f.add("artes/" + id + m.group(2) + small + ".jpg");
    if (!small.isEmpty()) f.add("imagenes/" + id + "_small.jpg");
    f.add("imagenes/" + id + ".png"); f.add("imagenes/" + id + ".jpg"); f.add("artes/" + id + small + ".jpg");
    return f;
  }
}
