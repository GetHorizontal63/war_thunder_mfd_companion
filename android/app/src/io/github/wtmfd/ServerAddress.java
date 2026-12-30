package io.github.wtmfd;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The PC running WtMfd: a host name or IPv4 address, and a port. */
final class ServerAddress {
    static final int DEFAULT_PORT = 8112;

    private static final Pattern FORMAT = Pattern.compile(
            "(?:http://)?([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\\d{1,5}))?(?:[/?#].*)?",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern ONLY_NUMBERS = Pattern.compile("[\\d.]+");
    private static final Pattern IPV4 = Pattern.compile(
            "(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)(?:\\.(?!$)|$)){4}");

    final String host;
    final int port;

    ServerAddress(String host, int port) {
        this.host = host;
        this.port = port;
    }

    /** Reads what someone typed or pasted, such as 192.168.1.20 or http://192.168.1.20:8112/. Null if unusable. */
    static ServerAddress parse(String text) {
        if (text == null) return null;
        Matcher match = FORMAT.matcher(text.trim());
        if (!match.matches()) return null;
        String host = match.group(1);
        if (ONLY_NUMBERS.matcher(host).matches() && !IPV4.matcher(host).matches()) return null;
        int port = match.group(2) == null ? DEFAULT_PORT : Integer.parseInt(match.group(2));
        if (port < 1 || port > 65535) return null;
        return new ServerAddress(host.toLowerCase(java.util.Locale.ROOT), port);
    }

    String url() {
        return "http://" + this + "/";
    }

    @Override
    public String toString() {
        return host + ":" + port;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof ServerAddress && toString().equals(other.toString());
    }

    @Override
    public int hashCode() {
        return toString().hashCode();
    }
}
