import ca.uwaterloo.flix.api.Flix;
import ca.uwaterloo.flix.api.Version;
import ca.uwaterloo.flix.language.CompilationMessage;
import ca.uwaterloo.flix.language.ast.shared.SecurityContext;
import ca.uwaterloo.flix.util.Options;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import scala.collection.immutable.List$;
import scala.collection.immutable.Map$;

/**
 * Checks Flix snippets with <strong>one</strong> {@link Flix} instance.
 *
 * <p>Args mode: {@code <version> <lib> <doneSoFar> <total> [file.flix]...}
 * <p>Daemon mode: {@code <version> --daemon <lib>} then lines on stdin:
 * {@code CHECK <absPath>} / {@code DONE}. Replies {@code AUDIT OK|ERR|CRASH|BYE}
 * on stdout; progress on stderr. {@code lib} is {@code nix}, {@code min}, or {@code all}.
 */
public class FlixFixtureAudit {
    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException(
                "usage: FlixFixtureAudit <version> (--daemon <lib> | <lib> <doneSoFar> <total> [file...])");
        }
        String version = Version.CurrentVersion().toString();
        if (!version.equals(args[0])) {
            throw new IllegalArgumentException("Expected Flix " + args[0] + ", got " + version);
        }
        var context = (SecurityContext) Class.forName(SecurityContext.class.getName() + "$Unrestricted$")
            .getField("MODULE$").get(null);

        if (args.length >= 2 && args[1].equals("--daemon")) {
            if (args.length < 3) throw new IllegalArgumentException("daemon mode needs <lib>");
            runDaemon(context, args[2]);
            return;
        }
        if (args.length < 4) {
            throw new IllegalArgumentException(
                "usage: FlixFixtureAudit <version> <lib> <doneSoFar> <total> [file.flix]...");
        }
        String lib = args[1];
        int doneSoFar = Integer.parseInt(args[2]);
        int total = Integer.parseInt(args[3]);
        List<String> files = List.of(args).subList(4, args.length);
        try (var flix = newFlix(lib)) {
            for (int i = 0; i < files.size(); i++) {
                Path file = Path.of(files.get(i));
                int n = doneSoFar + i + 1;
                System.err.printf("  [%d/%d] checking%n", n, total);
                System.err.flush();
                checkOne(flix, file, context);
            }
        }
    }

    private static Options baseOptions(String lib) {
        return switch (lib) {
            case "nix" -> Options.TestWithLibNix();
            case "min" -> Options.TestWithLibMin();
            case "all" -> Options.TestWithLibAll();
            default -> throw new IllegalArgumentException("lib must be nix, min, or all; got " + lib);
        };
    }

    private static Flix newFlix(String lib) {
        var flix = new Flix(List$.MODULE$.empty(), List$.MODULE$.empty(), Map$.MODULE$.empty());
        // progress=false keeps the daemon's stdout clean for the AUDIT protocol.
        var base = baseOptions(lib);
        flix.setOptions(base.copy(
            base.lib(),
            base.build(),
            base.compilerTop(),
            base.entryPoint(),
            base.githubToken(),
            base.incremental(),
            base.installDeps(),
            base.json(),
            false,
            base.threads(),
            base.assumeYes(),
            base.xprintphases(),
            base.xnodeprecated(),
            base.xnewmono(),
            base.XPerfFrontend(),
            base.XPerfMode(),
            base.XPerfN(),
            base.xchaosMonkey(),
            base.xsve(),
            base.xverify()
        ));
        return flix;
    }

    private static void runDaemon(SecurityContext context, String lib) throws Exception {
        try (var flix = newFlix(lib);
             var in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
            String line;
            int n = 0;
            while ((line = in.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty()) continue;
                if (line.equals("DONE")) {
                    System.out.println("AUDIT BYE");
                    System.out.flush();
                    return;
                }
                if (!line.startsWith("CHECK ")) {
                    System.out.println("AUDIT ERR bad-command");
                    System.out.flush();
                    continue;
                }
                Path file = Path.of(line.substring("CHECK ".length()).trim());
                n++;
                System.err.printf("  [%d] checking%n", n);
                System.err.flush();
                try {
                    String diagnostics = checkOne(flix, file, context);
                    // Prefixed so Flix/JVM chatter on stdout cannot be mistaken for a reply.
                    System.out.println(diagnostics.isEmpty() ? "AUDIT OK" : "AUDIT ERR");
                } catch (Throwable error) {
                    var trace = new StringWriter();
                    error.printStackTrace(new PrintWriter(trace));
                    Files.writeString(file.resolveSibling("crash.txt"), trace.toString(), StandardCharsets.UTF_8);
                    System.out.println("AUDIT CRASH");
                }
                System.out.flush();
            }
        }
    }

    /** add → check → rem on the shared instance; returns diagnostics text (may be empty). */
    private static String checkOne(Flix flix, Path file, SecurityContext context) throws Exception {
        flix.addFile(file, context);
        try {
            var checked = flix.check();
            var messages = checked._2();
            String text = messages.isEmpty()
                ? ""
                : CompilationMessage.formatAll(messages, flix.getFormatter(), checked._1());
            Files.writeString(file.resolveSibling("diagnostics.txt"), text, StandardCharsets.UTF_8);
            return text;
        } finally {
            flix.remFile(file);
            flix.clearCaches();
        }
    }
}
