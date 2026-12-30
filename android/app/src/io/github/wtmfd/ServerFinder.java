package io.github.wtmfd;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/** Finds PCs running WtMfd. Everything here blocks, so call it off the main thread. */
final class ServerFinder {
    private static final String PAGE_MARKER = "<title>WT MFD</title>";
    private static final int PAGE_LIMIT = 16 * 1024;
    private static final int THREADS = 64;
    private static final int CONNECT_MS = 700;
    private static final int READ_MS = 2000;

    private ServerFinder() {}

    /** Tries every address on the phone's own Wi-Fi or Ethernet network (its /24). */
    static List<ServerAddress> scan(Context context, int port) {
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        try {
            List<Future<ServerAddress>> attempts = new ArrayList<>();
            for (String host : neighbours(context)) {
                ServerAddress address = new ServerAddress(host, port);
                attempts.add(pool.submit(() -> accepts(address) && isMfd(address) ? address : null));
            }
            List<ServerAddress> found = new ArrayList<>();
            for (Future<ServerAddress> attempt : attempts) {
                ServerAddress address = attempt.get();
                if (address != null) found.add(address);
            }
            return found;
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new ArrayList<>();
        } finally {
            pool.shutdownNow();
        }
    }

    /** True if WtMfd itself answers, rather than some other device that has the port open. */
    static boolean isMfd(ServerAddress address) {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(address.url()).openConnection();
            connection.setConnectTimeout(READ_MS);
            connection.setReadTimeout(READ_MS);
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            if (connection.getResponseCode() != 200) return false;
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream page = new ByteArrayOutputStream();
                byte[] buffer = new byte[4096];
                int read;
                while (page.size() < PAGE_LIMIT && (read = in.read(buffer)) > 0) page.write(buffer, 0, read);
                return page.toString("UTF-8").contains(PAGE_MARKER);
            }
        } catch (IOException e) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static boolean accepts(ServerAddress address) {
        try (Socket socket = new Socket()) {
            socket.connect(new InetSocketAddress(address.host, address.port), CONNECT_MS);
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation") // getAllNetworks: the callback replacement adds nothing to a one-off look.
    private static Set<String> neighbours(Context context) {
        Set<String> hosts = new LinkedHashSet<>();
        ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
        for (Network network : manager.getAllNetworks()) {
            NetworkCapabilities type = manager.getNetworkCapabilities(network);
            LinkProperties link = manager.getLinkProperties(network);
            if (type == null || link == null || type.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue;
            if (!type.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    && !type.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) continue;
            for (LinkAddress address : link.getLinkAddresses()) {
                if (!(address.getAddress() instanceof Inet4Address)) continue;
                String own = address.getAddress().getHostAddress();
                String prefix = own.substring(0, own.lastIndexOf('.') + 1);
                for (int i = 1; i < 255; i++) {
                    if (!own.equals(prefix + i)) hosts.add(prefix + i);
                }
            }
        }
        return hosts;
    }
}
