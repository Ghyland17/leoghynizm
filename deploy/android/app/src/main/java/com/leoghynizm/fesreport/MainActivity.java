package com.leoghynizm.fesreport;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;

/**
 * FES Emergency Report (Android). Opens the FES website of the organisation (https://…/app.html) in a WebView,
 * so the hosting provider's browser check (e.g. InfinityFree) runs like in Chrome and the site's service worker
 * keeps the app usable offline. The local pages (setup / error) only ask for the server address.
 */
public class MainActivity extends Activity {
    private static final String LOCAL = "appassets.androidplatform.net";
    private static final String SETUP = "https://" + LOCAL + "/assets/www/setup.html";
    private static final String OFFLINE = "https://" + LOCAL + "/assets/www/offline.html";
    private static final int REQ_FILE = 10, REQ_LOC = 11, REQ_CAM = 12;

    private WebView web;
    private WebViewAssetLoader assets;
    private SharedPreferences prefs;
    private volatile String pageHost = "";
    private ValueCallback<Uri[]> fileCb;
    private Uri photoUri;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCb;
    private PermissionRequest pendingMedia;

    private String serverHost() { return Uri.parse(prefs.getString("server", "")).getHost(); }
    private boolean trusted(String host) { return host != null && (host.equals(LOCAL) || host.equalsIgnoreCase(serverHost())); }

    /** Only the app's own local pages may change the server address. */
    public class Bridge {
        @JavascriptInterface public boolean setServer(String url) {
            if (!LOCAL.equals(pageHost)) return false;
            Uri u = Uri.parse(url == null ? "" : url.trim());
            if (!"https".equals(u.getScheme()) || u.getHost() == null || !u.getHost().contains(".")) return false;
            String base = "https://" + u.getHost() + (u.getPort() > 0 ? ":" + u.getPort() : "") + (u.getPath() == null ? "" : u.getPath().replaceAll("/+$", ""));
            prefs.edit().putString("server", base).apply();
            web.post(() -> web.loadUrl(base + "/app.html"));
            return true;
        }
        @JavascriptInterface public String getServer() { return LOCAL.equals(pageHost) ? prefs.getString("server", "") : ""; }
        @JavascriptInterface public void retry() { if (LOCAL.equals(pageHost)) web.post(MainActivity.this::openApp); }
        @JavascriptInterface public void changeServer() { if (LOCAL.equals(pageHost)) web.post(() -> web.loadUrl(SETUP)); }
    }

    private void openApp() {
        String s = prefs.getString("server", "");
        web.loadUrl(s.isEmpty() ? SETUP : s + "/app.html");
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("fes", MODE_PRIVATE);
        assets = new WebViewAssetLoader.Builder().addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web = new WebView(this);
        web.setBackgroundColor(0xFF0B0D10);
        setContentView(web);
        CookieManager.getInstance().setAcceptCookie(true);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " FESReportApp/2.2");
        web.addJavascriptInterface(new Bridge(), "FESNative");

        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap f) { pageHost = Uri.parse(url).getHost() == null ? "" : Uri.parse(url).getHost(); }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return assets.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (trusted(u.getHost()) && "https".equals(u.getScheme())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
                return true; // other sites open outside the app
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame() && !LOCAL.equals(r.getUrl().getHost())) v.loadUrl(OFFLINE);
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (!trusted(Uri.parse(origin).getHost())) { cb.invoke(origin, false, false); return; }
                if (has(Manifest.permission.ACCESS_FINE_LOCATION)) { cb.invoke(origin, true, false); return; }
                geoOrigin = origin; geoCb = cb;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
            }
            @Override public void onPermissionRequest(PermissionRequest req) {
                boolean cam = false;
                for (String r : req.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) cam = true;
                if (!cam || !trusted(req.getOrigin().getHost())) { req.deny(); return; }
                if (has(Manifest.permission.CAMERA)) { req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return; }
                pendingMedia = req;
                requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent chooser = Intent.createChooser(p.createIntent(), "Pilih foto");
                Intent cam = cameraIntent();
                if (cam != null) chooser.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                try { startActivityForResult(chooser, REQ_FILE); } catch (ActivityNotFoundException e) { fileCb = null; return false; }
                return true;
            }
        });

        if (state != null) web.restoreState(state); else openApp();
    }

    private Intent cameraIntent() {
        if (!has(Manifest.permission.CAMERA)) return null;
        try {
            File dir = new File(getCacheDir(), "photos");
            if (!dir.exists() && !dir.mkdirs()) return null;
            File f = File.createTempFile("FES_", ".jpg", dir);
            photoUri = FileProvider.getUriForFile(this, getPackageName() + ".files", f);
            Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
            i.putExtra(MediaStore.EXTRA_OUTPUT, photoUri);
            i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            return i;
        } catch (Exception e) { return null; }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != REQ_FILE || fileCb == null) { super.onActivityResult(code, result, data); return; }
        Uri[] out = null;
        if (result == RESULT_OK) {
            if (data != null && (data.getData() != null || data.getClipData() != null)) out = WebChromeClient.FileChooserParams.parseResult(result, data);
            else if (photoUri != null) out = new Uri[]{photoUri};
        }
        fileCb.onReceiveValue(out); fileCb = null; photoUri = null;
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
        if (code == REQ_LOC && geoCb != null) { geoCb.invoke(geoOrigin, ok, false); geoCb = null; }
        if (code == REQ_CAM && pendingMedia != null) { if (ok) pendingMedia.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else pendingMedia.deny(); pendingMedia = null; }
    }

    private boolean has(String perm) { return checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED; }

    @Override protected void onResume() {
        super.onResume();
        if (Build.VERSION.SDK_INT >= 23 && !has(Manifest.permission.CAMERA) && prefs.getBoolean("askCam", true)) {
            prefs.edit().putBoolean("askCam", false).apply();
            requestPermissions(new String[]{Manifest.permission.CAMERA}, 99);
        }
    }
    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
