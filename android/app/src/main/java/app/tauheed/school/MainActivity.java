package app.tauheed.school;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.net.http.SslError;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;
import org.json.JSONTokener;

public class MainActivity extends Activity {
    private static final String HOME = "https://tauheed-school.vercel.app/";
    private static final String HOST = "tauheed-school.vercel.app";
    private static final int PICK_FILE = 11, SAVE_FILE = 12;
    private static final int MAX_DOWNLOAD = 20 * 1024 * 1024;
    private WebView web;
    private LinearLayout errorPanel;
    private ValueCallback<Uri[]> fileCallback;
    private byte[] pendingDownload;

    private boolean trusted(Uri uri) {
        return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
            && (uri.getPort() == -1 || uri.getPort() == 443) && uri.getUserInfo() == null;
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR |
            (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(android.view.WindowInsets.Type.systemBars()
                    | android.view.WindowInsets.Type.displayCutout());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }
        setContentView(root);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("tauheed-save".equals(uri.getScheme()) && request.isForMainFrame()
                    && view.getUrl() != null && trusted(Uri.parse(view.getUrl()))) {
                    String blob = uri.getQueryParameter("url");
                    if (blob != null && blob.startsWith("blob:" + HOME.substring(0, HOME.length() - 1) + "/"))
                        download(blob, null, "application/octet-stream", uri.getQueryParameter("name"));
                    return true;
                }
                if (trusted(uri)) return false;
                if (request.isForMainFrame()) openExternal(uri);
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) { showingError = true; errorPanel.setVisibility(View.VISIBLE); }
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (trusted(Uri.parse(url)) && !showingError) {
                    errorPanel.setVisibility(View.GONE);
                    view.evaluateJavascript("(function(){if(window.__tauheedSaveHook)return;window.__tauheedSaveHook=true;" +
                        "const original=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){" +
                        "if(this.download&&this.href.startsWith('blob:' + location.origin + '/')){" +
                        "location.href='tauheed-save://download?url='+encodeURIComponent(this.href)+'&name='+encodeURIComponent(this.download);return;}" +
                        "return original.call(this)};})();", null);
                }
            }
            private boolean showingError;
            @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                showingError = true;
                handler.cancel();
                errorPanel.setVisibility(View.VISIBLE);
            }
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                showingError = false;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                String[] types = params.getAcceptTypes();
                if (types != null && types.length > 0 && types[0] != null && types[0].contains("/")) {
                    intent.setType(types.length == 1 ? types[0] : "*/*");
                    if (types.length > 1) intent.putExtra(Intent.EXTRA_MIME_TYPES, types);
                } else intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(intent, PICK_FILE); }
                catch (ActivityNotFoundException e) { fileCallback.onReceiveValue(null); fileCallback = null; }
                return true;
            }
        });
        web.setDownloadListener((url, agent, disposition, mime, length) -> download(url, disposition, mime, null));
        errorPanel = new LinearLayout(this);
        errorPanel.setOrientation(LinearLayout.VERTICAL);
        errorPanel.setGravity(Gravity.CENTER);
        errorPanel.setBackgroundColor(Color.WHITE);
        errorPanel.setVisibility(View.GONE);
        TextView message = new TextView(this);
        message.setText("Unable to connect to Tauheed School. Check your internet connection.");
        message.setGravity(Gravity.CENTER);
        message.setTextSize(18);
        errorPanel.addView(message);
        Button retry = new Button(this);
        retry.setText("Try again");
        retry.setOnClickListener(v -> { errorPanel.setVisibility(View.GONE); web.loadUrl(HOME); });
        errorPanel.addView(retry);
        root.addView(errorPanel, new FrameLayout.LayoutParams(-1, -1));
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private void openExternal(Uri uri) {
        String scheme = uri.getScheme();
        if (!("https".equalsIgnoreCase(scheme) || "mailto".equalsIgnoreCase(scheme) || "tel".equalsIgnoreCase(scheme))) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (ActivityNotFoundException ignored) { Toast.makeText(this, "No app available to open this link", Toast.LENGTH_SHORT).show(); }
    }

    private void download(String url, String disposition, String mime, String suggestedName) {
        String type = mime == null || mime.isEmpty() ? "application/octet-stream" : mime;
        String name = suggestedName != null && !suggestedName.isEmpty()
            ? suggestedName.replaceAll("[\\\\/\\p{Cntrl}]", "_")
            : android.webkit.URLUtil.guessFileName(url, disposition, type);
        if (url.startsWith("blob:" + HOME.substring(0, HOME.length() - 1) + "/") &&
            web.getUrl() != null && trusted(Uri.parse(web.getUrl()))) {
            String script = "(async()=>{return await fetch(" + JSONObject.quote(url) +
                ").then(r=>r.blob()).then(b=>new Promise((ok,fail)=>{if(b.size>" + MAX_DOWNLOAD +
                ")return fail();let f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.onerror=fail;f.readAsDataURL(b)}))})()";
            // evaluateJavascript does not await promises. Store the result in the page and poll briefly.
            String start = "window.__tauheedDownload=null;(" + script + ").then(v=>window.__tauheedDownload=v).catch(()=>window.__tauheedDownload=false);";
            web.evaluateJavascript(start, ignored -> pollDownload(name, type, 0));
        } else if (trusted(Uri.parse(url))) {
            String cookies = CookieManager.getInstance().getCookie(url);
            new Thread(() -> {
                try {
                    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(15000); connection.setReadTimeout(30000);
                    if (cookies != null) connection.setRequestProperty("Cookie", cookies);
                    if (connection.getResponseCode() != 200) throw new java.io.IOException();
                    ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                    try (InputStream input = connection.getInputStream()) {
                        byte[] buffer = new byte[8192]; int n;
                        while ((n = input.read(buffer)) != -1) {
                            if (bytes.size() + n > MAX_DOWNLOAD) throw new java.io.IOException();
                            bytes.write(buffer, 0, n);
                        }
                    } finally { connection.disconnect(); }
                    runOnUiThread(() -> save(bytes.toByteArray(), name, type));
                } catch (Exception e) { runOnUiThread(this::downloadFailed); }
            }).start();
        } else downloadFailed();
    }

    private void pollDownload(String name, String type, int attempts) {
        if (attempts > 100 || web.getUrl() == null || !trusted(Uri.parse(web.getUrl()))) { downloadFailed(); return; }
        web.evaluateJavascript("window.__tauheedDownload", result -> {
            try {
                Object value = new JSONTokener(result).nextValue();
                if (value instanceof String) {
                    save(Base64.decode((String)value, Base64.DEFAULT), name, type);
                } else if (Boolean.FALSE.equals(value)) downloadFailed();
                else web.postDelayed(() -> pollDownload(name, type, attempts + 1), 200);
            } catch (Exception e) { downloadFailed(); }
        });
    }

    private void save(byte[] bytes, String name, String type) {
        pendingDownload = bytes;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType(type).putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(intent, SAVE_FILE); }
        catch (ActivityNotFoundException e) { pendingDownload = null; downloadFailed(); }
    }
    private void downloadFailed() { Toast.makeText(this, "Unable to save this file", Toast.LENGTH_SHORT).show(); }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        } else if (request == SAVE_FILE) {
            if (result == RESULT_OK && data != null && data.getData() != null && pendingDownload != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                    if (out == null) throw new java.io.IOException();
                    out.write(pendingDownload);
                    Toast.makeText(this, "File saved", Toast.LENGTH_SHORT).show();
                } catch (Exception e) { downloadFailed(); }
            }
            pendingDownload = null;
        }
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override public void onBackPressed() {
        if (errorPanel.getVisibility() == View.VISIBLE) { super.onBackPressed(); return; }
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        if (web != null) { ((FrameLayout)web.getParent()).removeView(web); web.destroy(); }
        super.onDestroy();
    }
}
