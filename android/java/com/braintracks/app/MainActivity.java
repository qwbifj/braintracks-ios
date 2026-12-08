package com.braintracks.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * 脑力双轨 安卓壳。
 *
 * 本地资源通过虚拟域名 https://appassets.local 提供，避免 file:// 下 ES Module 被 CORS 拦截；
 * 网络请求走真实服务端 http://211.101.233.9:8090。
 * 调试：adb shell am start -n com.braintracks.app/.MainActivity -e play pfc-nback-entry-01
 */
public class MainActivity extends Activity {

    private static final String ASSET_HOST = "appassets.local";
    private static final String START_URL = "https://" + ASSET_HOST + "/index.html";

    private WebView web;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor("#070B14"));
        getWindow().setNavigationBarColor(Color.parseColor("#070B14"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070B14"));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            // 页面来自 https，接口是 http，必须放行混合内容
            s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && ASSET_HOST.equals(uri.getHost())) {
                    return serveAsset(uri.getPath());
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                if (ASSET_HOST.equals(uri.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                Log.e("BrainTracks", "加载失败 " + request.getUrl() + " : " + error.getDescription());
            }
        });

        web.setWebChromeClient(new WebChromeClient());
        setContentView(web);

        String play = getIntent() != null ? getIntent().getStringExtra("play") : null;
        String screen = getIntent() != null ? getIntent().getStringExtra("screen") : null;
        String url = START_URL;
        if (play != null && !play.isEmpty()) {
            url = START_URL + "?play=" + Uri.encode(play) + "&auto=1";
        } else if (screen != null && !screen.isEmpty()) {
            url = START_URL + "?screen=" + Uri.encode(screen);
        }
        web.loadUrl(url);
    }

    private WebResourceResponse serveAsset(String path) {
        String target = path == null || path.equals("/") ? "/index.html" : path;
        try {
            InputStream is = getAssets().open("www" + target);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            is.close();
            byte[] data = bos.toByteArray();

            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Cache-Control", "no-cache");

            String mime = mimeOf(target);
            String encoding = mime.startsWith("text/") || mime.contains("json") ? "utf-8" : null;
            WebResourceResponse resp = new WebResourceResponse(mime, encoding, new ByteArrayInputStream(data));
            resp.setResponseHeaders(headers);
            return resp;
        } catch (IOException e) {
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            WebResourceResponse resp = new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
            resp.setStatusCodeAndReasonPhrase(404, "Not Found");
            resp.setResponseHeaders(headers);
            return resp;
        }
    }

    private String mimeOf(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".webmanifest")) return "application/manifest+json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".ico")) return "image/x-icon";
        return "application/octet-stream";
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
