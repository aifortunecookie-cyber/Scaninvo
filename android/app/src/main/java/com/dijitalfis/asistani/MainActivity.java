package com.scaninvo;

import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Message;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.annotation.NonNull;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {
    private FrameLayout popupContainer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeGoogleAuthPlugin.class);
        super.onCreate(savedInstanceState);

        popupContainer = new FrameLayout(this);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT);
        popupContainer.setLayoutParams(params);
        popupContainer.setBackgroundColor(Color.TRANSPARENT);
        popupContainer.setClickable(false);
        popupContainer.setVisibility(View.GONE);
        addContentView(popupContainer, params);

        configureWebViewForPopups(getBridge());
    }

    private void configureWebViewForPopups(@NonNull Bridge bridge) {
        WebView webView = bridge.getWebView();
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setSupportMultipleWindows(true);

        webView.setWebChromeClient(new PopupEnabledWebChromeClient(bridge, popupContainer));
    }

    private static class PopupEnabledWebChromeClient extends BridgeWebChromeClient {
        private final FrameLayout popupContainer;
        private final Context context;

        PopupEnabledWebChromeClient(Bridge bridge, FrameLayout popupContainer) {
            super(bridge);
            this.popupContainer = popupContainer;
            this.context = bridge.getActivity();
        }

        @Override
        public boolean onCreateWindow(WebView view, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            WebView popupWebView = new WebView(context);
            configurePopupWebView(popupWebView);

            popupContainer.addView(popupWebView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT));
            popupContainer.setVisibility(View.VISIBLE);
            popupContainer.setClickable(true);
            popupContainer.bringToFront();

            WebView.WebViewTransport transport = (WebView.WebViewTransport) resultMsg.obj;
            transport.setWebView(popupWebView);
            resultMsg.sendToTarget();

            return true;
        }

        @Override
        public void onCloseWindow(WebView window) {
            popupContainer.removeView(window);
            window.destroy();
            if (popupContainer.getChildCount() == 0) {
                popupContainer.setVisibility(View.GONE);
                popupContainer.setClickable(false);
            }
        }

        private void configurePopupWebView(WebView popupWebView) {
            WebSettings popupSettings = popupWebView.getSettings();
            popupSettings.setJavaScriptEnabled(true);
            popupSettings.setDomStorageEnabled(true);
            popupSettings.setJavaScriptCanOpenWindowsAutomatically(true);
            popupSettings.setSupportMultipleWindows(true);

            popupWebView.setWebChromeClient(this);
            popupWebView.setWebViewClient(new PopupWebViewClient(context, popupContainer));
        }
    }

    private static class PopupWebViewClient extends WebViewClient {
        private final Context context;
        private final FrameLayout popupContainer;

        PopupWebViewClient(Context context, FrameLayout popupContainer) {
            this.context = context;
            this.popupContainer = popupContainer;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return handleUrl(view, url);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, android.webkit.WebResourceRequest request) {
            return handleUrl(view, request.getUrl() != null ? request.getUrl().toString() : null);
        }

        private boolean handleUrl(WebView view, String url) {
            if (url == null) {
                return false;
            }

            if (url.startsWith("scaninvo://") || url.startsWith("intent://")) {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    context.startActivity(intent);
                } catch (Exception ignored) {
                }
                return true;
            }

            if (url.startsWith("https://app.scaninvo.com/__/auth/handler")) {
                view.loadUrl(url);
                return false;
            }

            return false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (popupContainer.getChildCount() == 0) {
                popupContainer.setVisibility(View.GONE);
                popupContainer.setClickable(false);
            }
        }
    }
}
