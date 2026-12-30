package io.github.wtmfd;

/** Run by build.ps1 on the PC's own Java, before the APK is made. */
public final class ServerAddressTest {
    private static int failed;

    public static void main(String[] args) {
        expect("192.168.1.20", "192.168.1.20:8112");
        expect(" 192.168.1.20:8120 ", "192.168.1.20:8120");
        expect("http://192.168.1.20:8112/?panes=map,auto", "192.168.1.20:8112");
        expect("HTTP://Gaming-PC:8112", "gaming-pc:8112");
        expect("gaming-pc.local", "gaming-pc.local:8112");
        expect("192.168.1.20?panes=map", "192.168.1.20:8112");

        expect(null, null);
        expect("", null);
        expect("192.168.1", null);
        expect("192.168.1.300", null);
        expect("192.168.1.20.", null);
        expect("192.168.1.20:0", null);
        expect("192.168.1.20:70000", null);
        expect("https://192.168.1.20", null);
        expect("user@192.168.1.20", null);
        expect("my pc", null);

        if (failed > 0) System.exit(1);
        System.out.println("ServerAddress tests passed");
    }

    private static void expect(String input, String wanted) {
        ServerAddress address = ServerAddress.parse(input);
        String got = address == null ? null : address.toString();
        if (wanted == null ? got == null : wanted.equals(got)) return;
        failed++;
        System.err.println("parse(" + input + "): wanted " + wanted + ", got " + got);
    }
}
