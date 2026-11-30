import ca.uwaterloo.flix.api.Flix;
import ca.uwaterloo.flix.api.InstalledPackage;
import ca.uwaterloo.flix.api.Version;
import ca.uwaterloo.flix.language.CompilationMessage;
import ca.uwaterloo.flix.language.ast.shared.Mountpoint;
import ca.uwaterloo.flix.language.ast.shared.PackageId;
import ca.uwaterloo.flix.language.ast.shared.SecurityContext;
import ca.uwaterloo.flix.util.Options;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import scala.Option;
import scala.Tuple2;
import scala.collection.immutable.List$;
import scala.collection.immutable.Map;
import scala.collection.immutable.Map$;
import scala.jdk.javaapi.CollectionConverters;

/**
 * Checks Flix snippets with <strong>one</strong> {@link Flix} instance.
 *
 * <p>Args mode: {@code <version> <lib> <doneSoFar> <total> [--stubs <dir>] [file.flix]...}
 * <p>Daemon mode: {@code <version> --daemon <lib> [--stubs <dir>]} then lines on stdin:
 * {@code CHECK <absPath>[|<extra.flix>...]} / {@code DONE}. Replies
 * {@code AUDIT OK|ERR|CRASH|BYE} on stdout; progress on stderr. {@code lib} is
 * {@code nix}, {@code min}, or {@code all}. Extra paths after {@code |} are
 * per-snippet companions (added and removed with the main file).
 *
 * <p>When {@code --stubs <dir>} is set, every check also loads every {@code *.flix}
 * file directly under {@code <dir>} (not under {@code packages/}) and mounts
 * {@code <dir>/fpkg/*.fpkg} under mount names matching each file stem
 * ({@code Foo.fpkg} → {@code Foo}).
 */
public class FlixFixtureAudit {
    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException(
                "usage: FlixFixtureAudit <version> (--daemon <lib> | <lib> <doneSoFar> <total>) [--stubs <dir>] [file...]");
        }
        String version = Version.CurrentVersion().toString();
        if (!version.equals(args[0])) {
            throw new IllegalArgumentException("Expected Flix " + args[0] + ", got " + version);
        }
        var context = (SecurityContext) Class.forName(SecurityContext.class.getName() + "$Unrestricted$")
            .getField("MODULE$").get(null);

        if (args.length >= 2 && args[1].equals("--daemon")) {
            if (args.length < 3) throw new IllegalArgumentException("daemon mode needs <lib>");
            ParsedRest rest = parseRest(args, 3);
            runDaemon(context, args[2], rest.stubsDir);
            return;
        }
        if (args.length < 4) {
            throw new IllegalArgumentException(
                "usage: FlixFixtureAudit <version> <lib> <doneSoFar> <total> [--stubs <dir>] [file.flix]...");
        }
        String lib = args[1];
        int doneSoFar = Integer.parseInt(args[2]);
        int total = Integer.parseInt(args[3]);
        ParsedRest rest = parseRest(args, 4);
        try (var flix = newFlix(lib, rest.stubsDir, context)) {
            List<Path> stubs = stubSources(rest.stubsDir);
            for (Path stub : stubs) flix.addFile(stub, context);
            try {
                for (int i = 0; i < rest.files.size(); i++) {
                    Path file = Path.of(rest.files.get(i));
                    int n = doneSoFar + i + 1;
                    System.err.printf("  [%d/%d] checking%n", n, total);
                    System.err.flush();
                    checkOne(flix, file, context);
                }
            } finally {
                for (Path stub : stubs) flix.remFile(stub);
            }
        }
    }

    private record ParsedRest(Path stubsDir, List<String> files) {}

    private static ParsedRest parseRest(String[] args, int start) {
        Path stubs = null;
        List<String> files = new ArrayList<>();
        for (int i = start; i < args.length; i++) {
            if (args[i].equals("--stubs")) {
                if (i + 1 >= args.length) throw new IllegalArgumentException("--stubs needs a directory");
                stubs = Path.of(args[++i]);
            } else {
                files.add(args[i]);
            }
        }
        return new ParsedRest(stubs, files);
    }

    /** Top-level {@code *.flix} companions under the stubs dir (modules must match filenames). */
    private static List<Path> stubSources(Path stubsDir) throws Exception {
        if (stubsDir == null || !Files.isDirectory(stubsDir)) return List.of();
        try (var stream = Files.list(stubsDir)) {
            return stream
                .filter(p -> p.getFileName().toString().endsWith(".flix"))
                .sorted()
                .toList();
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

    @SuppressWarnings("unchecked")
    private static Flix newFlix(String lib, Path stubsDir, SecurityContext context) throws Exception {
        scala.collection.immutable.List<InstalledPackage> packages = List$.MODULE$.empty();
        Map<Mountpoint, PackageId> mounts = Map$.MODULE$.empty();
        if (stubsDir != null) {
            Path fpkgDir = stubsDir.resolve("fpkg");
            if (Files.isDirectory(fpkgDir)) {
                List<InstalledPackage> built = new ArrayList<>();
                Map<Mountpoint, PackageId> acc = Map$.MODULE$.empty();
                try (var stream = Files.list(fpkgDir)) {
                    for (Path fpkg : stream.filter(p -> p.toString().endsWith(".fpkg")).sorted().toList()) {
                        String mountName = fpkg.getFileName().toString().replaceFirst("\\.fpkg$", "");
                        String repo = "github:prettier-plugin-flix/" + mountName.toLowerCase() + "-stub";
                        // Known mapping for packages whose repo ids differ from the mount stem.
                        repo = switch (mountName) {
                            case "Foo" -> "github:prettier-plugin-flix/foo-stub";
                            case "VeryLongPackageName" -> "github:prettier-plugin-flix/verylong-stub";
                            case "pkg" -> "github:prettier-plugin-flix/pkg-stub";
                            default -> repo;
                        };
                        Option<PackageId> id = PackageId.mkPackageId(repo);
                        Option<Mountpoint> mp = Mountpoint.mkMountpoint(mountName);
                        if (id.isEmpty() || mp.isEmpty()) {
                            throw new IllegalArgumentException("bad stub package " + fpkg + " as " + mountName);
                        }
                        built.add(InstalledPackage.apply(fpkg, id.get(), context, Map$.MODULE$.empty()));
                        acc = acc.$plus(new Tuple2<>(mp.get(), id.get()));
                    }
                }
                packages = CollectionConverters.asScala(built).toList();
                mounts = acc;
                System.err.printf("stubs: mounted %d package(s) from %s%n", built.size(), fpkgDir);
                System.err.flush();
            }
        }
        var flix = new Flix(packages, List$.MODULE$.empty(), mounts);
        // progress=false keeps the daemon's stdout clean for the AUDIT protocol.
        // incremental=true: LibAll + stubs stay warm across CHECK; without it each
        // snippet re-typechecks the whole standard library (~0.8–2s vs ~0.1s).
        var base = baseOptions(lib);
        flix.setOptions(base.copy(
            base.lib(),
            base.build(),
            base.compilerTop(),
            base.entryPoint(),
            base.githubToken(),
            true,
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

    private static void runDaemon(SecurityContext context, String lib, Path stubsDir) throws Exception {
        try (var flix = newFlix(lib, stubsDir, context);
             var in = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
            List<Path> stubs = stubSources(stubsDir);
            for (Path stub : stubs) flix.addFile(stub, context);
            if (!stubs.isEmpty()) {
                System.err.printf("stubs: loaded %d companion source(s)%n", stubs.size());
                System.err.flush();
            }
            try {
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
                    List<Path> files = new ArrayList<>();
                    for (String part : line.substring("CHECK ".length()).trim().split("\\|")) {
                        if (!part.isBlank()) files.add(Path.of(part.trim()));
                    }
                    if (files.isEmpty()) {
                        System.out.println("AUDIT ERR bad-command");
                        System.out.flush();
                        continue;
                    }
                    Path file = files.get(0);
                    n++;
                    System.err.printf("  [%d] checking%n", n);
                    System.err.flush();
                    try {
                        String diagnostics = checkOne(flix, files, context);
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
            } finally {
                for (Path stub : stubs) flix.remFile(stub);
            }
        }
    }

    /**
     * add → check → rem the snippet (+ optional per-snippet locals). Shared stubs
     * and LibAll stay on the instance; do <strong>not</strong> {@code clearCaches()}
     * — that forces a full stdlib re-check (~1–2s/file with LibAll).
     */
    private static String checkOne(Flix flix, List<Path> files, SecurityContext context) throws Exception {
        for (Path file : files) flix.addFile(file, context);
        try {
            var checked = flix.check();
            var messages = checked._2();
            String text = messages.isEmpty()
                ? ""
                : CompilationMessage.formatAll(messages, flix.getFormatter(), checked._1());
            Files.writeString(files.get(0).resolveSibling("diagnostics.txt"), text, StandardCharsets.UTF_8);
            return text;
        } finally {
            for (Path file : files) flix.remFile(file);
        }
    }

    /** Batch/args mode: one snippet path, no per-snippet locals. */
    private static String checkOne(Flix flix, Path file, SecurityContext context) throws Exception {
        return checkOne(flix, List.of(file), context);
    }
}
