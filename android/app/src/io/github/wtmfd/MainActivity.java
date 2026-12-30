package io.github.wtmfd;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Shows the MFD page from the PC, full screen. The first run finds the PC; after that the app opens straight
 * into the MFD, waits for the PC if it is off, and looks for it again if its address has changed.
 */
public final class MainActivity extends Activity {
    private static final int GREEN = Color.rgb(77, 255, 154);
    private static final int DIM = Color.rgb(140, 170, 155);
    private static final int RED = Color.rgb(255, 81, 72);

    private static final String KEY_SERVER = "server";
    private static final String KEY_LAYOUT = "layout";

    private static final long CHECK_MS = 5000;
    private static final long RETRY_MS = 2000;
    private static final int FAILURES_BEFORE_WAITING = 2;
    private static final int FAILURES_PER_SCAN = 4;
    /** After this long in the background the live stream may be dead without the page knowing. */
    private static final long STALE_MS = 30_000;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private final ExecutorService background = Executors.newCachedThreadPool();

    private SharedPreferences settings;
    private WebView web;
    private ScrollView panelScroll;
    private LinearLayout panel;

    private ServerAddress server;
    private boolean pageShown;
    private int failures;
    private long stoppedAt;
    /** Bumped whenever the app changes what it is doing, so late answers from old work are ignored. */
    private int session;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        settings = getSharedPreferences("mfd", MODE_PRIVATE);
        server = ServerAddress.parse(settings.getString(KEY_SERVER, null));

        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams window = getWindow().getAttributes();
            window.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(window);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.background));
        web = createWebView();
        root.addView(web, matchParent());

        panel = new LinearLayout(this);
        panel.setOrientation(LinearLayout.VERTICAL);
        panel.setPadding(dp(24), dp(24), dp(24), dp(24));
        panelScroll = new ScrollView(this);
        panelScroll.setBackgroundColor(getColor(R.color.background));
        panelScroll.setFillViewport(true);
        FrameLayout centred = new FrameLayout(this);
        int width = Math.min(dp(480), Math.min(getResources().getDisplayMetrics().widthPixels,
                getResources().getDisplayMetrics().heightPixels));
        centred.addView(panel, new FrameLayout.LayoutParams(width,
                ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        panelScroll.addView(centred);
        root.addView(panelScroll, matchParent());

        root.setOnApplyWindowInsetsListener((view, insets) -> {
            keepClearOfCutoutAndKeyboard(view, insets);
            return insets;
        });
        setContentView(root);
    }

    @Override
    protected void onStart() {
        super.onStart();
        boolean stale = stoppedAt != 0 && SystemClock.elapsedRealtime() - stoppedAt > STALE_MS;
        if (server == null) {
            showSetup(null);
        } else if (pageShown && !stale) {
            watchServer();
        } else {
            connect();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onStop() {
        stoppedAt = SystemClock.elapsedRealtime();
        newSession();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        newSession();
        background.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideSystemBars();
    }

    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (!pageShown) {
            super.onBackPressed();
            return;
        }
        // Back leaves an expanded instrument first, like Esc does on a PC.
        web.evaluateJavascript("(() => { const v = document.getElementById('full-view');"
                + "if (!v || v.hidden) return false;"
                + "document.getElementById('full-exit').click(); return true; })()", closed -> {
            if (!"true".equals(closed) && !isFinishing()) showMenu();
        });
    }

    // ---- Connection ----

    private int newSession() {
        ui.removeCallbacksAndMessages(null);
        return ++session;
    }

    private void use(ServerAddress address) {
        server = address;
        settings.edit().putString(KEY_SERVER, address.toString()).apply();
        connect();
    }

    private void connect() {
        pageShown = false;
        showWaiting();
        watchServer();
    }

    private void watchServer() {
        failures = 0;
        check(newSession());
    }

    private void check(int current) {
        ServerAddress address = server;
        background.execute(() -> {
            boolean up = ServerFinder.isMfd(address);
            ui.post(() -> {
                if (current != session) return;
                if (up) {
                    failures = 0;
                    if (!pageShown) openPage();
                    ui.postDelayed(() -> check(current), CHECK_MS);
                    return;
                }
                failures++;
                if (pageShown && failures >= FAILURES_BEFORE_WAITING) {
                    pageShown = false;
                    showWaiting();
                }
                if (failures % FAILURES_PER_SCAN == 0) {
                    lookForMovedServer(current);
                } else {
                    ui.postDelayed(() -> check(current), RETRY_MS);
                }
            });
        });
    }

    /** Routers hand out new addresses. If exactly one MFD is on the network, that is the PC we lost. */
    private void lookForMovedServer(int current) {
        int port = server.port;
        background.execute(() -> {
            List<ServerAddress> found = ServerFinder.scan(this, port);
            ui.post(() -> {
                if (current != session) return;
                if (found.size() == 1 && !found.get(0).equals(server)) {
                    Toast.makeText(this, "Found your PC at " + found.get(0), Toast.LENGTH_LONG).show();
                    use(found.get(0));
                } else {
                    check(current);
                }
            });
        });
    }

    private void openPage() {
        pageShown = true;
        web.loadUrl(server.url() + settings.getString(KEY_LAYOUT, ""));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(getColor(R.color.background));
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings options = view.getSettings();
        options.setJavaScriptEnabled(true);
        options.setDomStorageEnabled(true);
        options.setAllowFileAccess(false);
        options.setAllowContentAccess(false);
        options.setTextZoom(100); // The MFD has its own GAIN control; the phone's font size would break the bezel.
        view.setDownloadListener((url, agent, disposition, type, length) ->
                Toast.makeText(this, "Save snapshots from a browser on the PC", Toast.LENGTH_LONG).show());
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return !isOurs(request.getUrl().toString());
            }

            @Override
            public void onPageCommitVisible(WebView v, String url) {
                if (pageShown && isOurs(url)) {
                    panelScroll.setVisibility(View.GONE);
                    v.clearHistory();
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) {
                // The page keeps its layout in the address, so remembering that restores the same screens.
                if (!pageShown || !isOurs(url)) return;
                String query = Uri.parse(url).getEncodedQuery();
                settings.edit().putString(KEY_LAYOUT, query == null ? "" : "?" + query).apply();
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (!request.isForMainFrame() || !pageShown) return;
                connect();
            }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                recreate();
                return true;
            }
        });
        return view;
    }

    private boolean isOurs(String url) {
        return server != null && url != null && url.startsWith(server.url());
    }

    // ---- Screens ----

    private void showMenu() {
        String[] items = {"Reload", "Change PC", "Close app"};
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("WT MFD  ·  " + server)
                .setItems(items, (d, item) -> {
                    if (item == 0) connect();
                    else if (item == 1) showSetup(null);
                    else finish();
                })
                .create();
        dialog.setOnDismissListener(d -> hideSystemBars());
        dialog.show();
    }

    private void showWaiting() {
        clearPanel();
        heading("CONNECTING");
        text("Looking for WT MFD at " + server + ".", DIM);
        text("Waiting for the PC? Start WtMfd there with --lan and this screen connects by itself.", DIM);
        button("CHANGE PC", () -> showSetup(null));
    }

    private void showSetup(String error) {
        newSession();
        pageShown = false;
        web.stopLoading();
        web.loadUrl("about:blank");

        clearPanel();
        heading("WT MFD SETUP");
        text("1.  On the gaming PC, start the app with:   WtMfd.exe --lan", DIM);
        text("2.  Connect this phone to the same network, then tap FIND MY PC.", DIM);
        TextView status = text(error == null ? "" : error, RED);
        LinearLayout results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        Button find = button("FIND MY PC", null);
        find.setOnClickListener(v -> find(find, status, results));
        panel.addView(results);

        text("Or type the address the PC shows:", DIM);
        EditText address = new EditText(this);
        address.setHint("192.168.1.20:8112");
        address.setText(server == null ? "" : server.toString());
        address.setTextColor(GREEN);
        address.setHintTextColor(Color.rgb(80, 100, 90));
        address.setTypeface(Typeface.MONOSPACE);
        address.setSingleLine(true);
        address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setImeOptions(EditorInfo.IME_ACTION_GO | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        panel.addView(address);
        Button connect = button("CONNECT", null);
        Runnable submit = () -> tryAddress(address, connect, status);
        connect.setOnClickListener(v -> submit.run());
        address.setOnEditorActionListener((v, action, event) -> {
            submit.run();
            return true;
        });
    }

    private void find(Button find, TextView status, LinearLayout results) {
        int current = newSession();
        find.setEnabled(false);
        results.removeAllViews();
        say(status, "Searching your network…", DIM);
        background.execute(() -> {
            List<ServerAddress> found = ServerFinder.scan(this, ServerAddress.DEFAULT_PORT);
            ui.post(() -> {
                if (current != session) return;
                find.setEnabled(true);
                if (found.size() == 1) {
                    use(found.get(0));
                } else if (found.isEmpty()) {
                    say(status, "No PC found. Check that WtMfd was started with --lan, that Windows Firewall allows it, "
                            + "and that this phone is on the same network (not guest Wi-Fi).", RED);
                } else {
                    say(status, "Found more than one. Pick yours:", DIM);
                    for (ServerAddress address : found) {
                        results.addView(styledButton(address.toString(), () -> use(address)), spaced());
                    }
                }
            });
        });
    }

    private void tryAddress(EditText field, Button connect, TextView status) {
        ServerAddress address = ServerAddress.parse(field.getText().toString());
        if (address == null) {
            say(status, "That isn't an address. It should look like 192.168.1.20:8112.", RED);
            return;
        }
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(field.getWindowToken(), 0);
        int current = newSession();
        connect.setEnabled(false);
        say(status, "Trying " + address + "…", DIM);
        background.execute(() -> {
            boolean up = ServerFinder.isMfd(address);
            ui.post(() -> {
                if (current != session) return;
                connect.setEnabled(true);
                if (up) use(address);
                else say(status, "WT MFD didn't answer at " + address + ". Check that it was started with --lan "
                        + "and that Windows Firewall allows it.", RED);
            });
        });
    }

    // ---- View helpers ----

    private void clearPanel() {
        panel.removeAllViews();
        panelScroll.setVisibility(View.VISIBLE);
        panelScroll.scrollTo(0, 0);
    }

    private void heading(String value) {
        TextView view = text(value, GREEN);
        view.setTextSize(24);
        view.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
    }

    private TextView text(String value, int color) {
        TextView view = new TextView(this);
        view.setTextSize(15);
        say(view, value, color);
        panel.addView(view, spaced());
        return view;
    }

    private static void say(TextView view, String value, int color) {
        view.setText(value);
        view.setTextColor(color);
        view.setVisibility(value.isEmpty() ? View.GONE : View.VISIBLE);
    }

    private Button button(String label, Runnable action) {
        Button button = styledButton(label, action);
        panel.addView(button, spaced());
        return button;
    }

    private Button styledButton(String label, Runnable action) {
        GradientDrawable outline = new GradientDrawable();
        outline.setColor(Color.rgb(11, 13, 14));
        outline.setStroke(dp(2), GREEN);
        outline.setCornerRadius(dp(6));
        Button button = new Button(this);
        button.setText(label);
        button.setTextColor(GREEN);
        button.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        button.setBackground(outline);
        if (action != null) button.setOnClickListener(v -> action.run());
        return button;
    }

    private LinearLayout.LayoutParams spaced() {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.bottomMargin = dp(14);
        return params;
    }

    private static FrameLayout.LayoutParams matchParent() {
        return new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private static void keepClearOfCutoutAndKeyboard(View view, WindowInsets insets) {
        if (Build.VERSION.SDK_INT >= 30) {
            Insets clear = insets.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            view.setPadding(clear.left, clear.top, clear.right, clear.bottom);
        } else if (Build.VERSION.SDK_INT >= 28 && insets.getDisplayCutout() != null) {
            view.setPadding(insets.getDisplayCutout().getSafeInsetLeft(), insets.getDisplayCutout().getSafeInsetTop(),
                    insets.getDisplayCutout().getSafeInsetRight(), insets.getDisplayCutout().getSafeInsetBottom());
        } else {
            view.setPadding(0, 0, 0, 0);
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
}
