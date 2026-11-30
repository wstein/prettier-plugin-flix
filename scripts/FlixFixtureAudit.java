import ca.uwaterloo.flix.api.Flix;
import ca.uwaterloo.flix.api.Version;
import ca.uwaterloo.flix.api.InstalledPackage;
import ca.uwaterloo.flix.language.ast.shared.PackageId;
import ca.uwaterloo.flix.language.ast.shared.Mountpoint;
import java.util.zip.ZipOutputStream;
import java.util.zip.ZipEntry;
import scala.Tuple2;
import ca.uwaterloo.flix.language.ast.shared.SecurityContext;
import ca.uwaterloo.flix.util.Options;
import com.google.gson.Gson;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import scala.collection.immutable.List$;
import scala.collection.immutable.Map$;
import scala.jdk.javaapi.CollectionConverters;

/** Check independent source sets with one incremental compiler and its standard library. */
public class FlixFixtureAudit {
    record Example(String snippet, List<String> stubs) {}
    record Diagnostic(String kind, String code, String file, int line, String message) {}
    record Result(boolean ok, List<Diagnostic> diagnostics) {}

    /** Flix packages are ZIP archives. Build selected test packages from their checked-in sources. */
    private static Flix compiler(SecurityContext context, String[] args) throws Exception {
        var packages = new ArrayList<InstalledPackage>();
        var mounts = Map$.MODULE$.<Mountpoint, PackageId>empty();
        for (int i = 2; i < args.length; i++) {
            var directory = Path.of(args[i]);
            var name = directory.getFileName().toString();
            var archive = Path.of(args[1]).resolveSibling(name + ".fpkg");
            try (var zip = new ZipOutputStream(Files.newOutputStream(archive));
                 var files = Files.walk(directory)) {
                for (var source : files.filter(Files::isRegularFile).sorted().toList()) {
                    zip.putNextEntry(new ZipEntry(directory.relativize(source).toString().replace('\\', '/')));
                    Files.copy(source, zip);
                    zip.closeEntry();
                }
            }
            var id = PackageId.mkPackageId("github:prettier-plugin-flix/" + name.toLowerCase(java.util.Locale.ROOT) + "-stub").get();
            var mount = Mountpoint.mkMountpoint(name).get();
            packages.add(InstalledPackage.apply(archive, id, context, Map$.MODULE$.empty()));
            mounts = mounts.$plus(new Tuple2<>(mount, id));
        }
        return new Flix(CollectionConverters.asScala(packages).toList(), List$.MODULE$.empty(), mounts);
    }

    public static void main(String[] args) throws Exception {
        if (!Version.CurrentVersion().toString().equals(args[0])) {
            throw new IllegalArgumentException("Expected Flix " + args[0] + ", found " + Version.CurrentVersion());
        }
        var context = (SecurityContext) Class.forName(SecurityContext.class.getName() + "$Unrestricted$")
            .getField("MODULE$").get(null);
        var gson = new Gson();
        var cases = gson.fromJson(Files.readString(Path.of(args[1])), Example[].class);
        try (var flix = compiler(context, args)) {
            flix.setOptions(Options.Default());
            int completed = 0;
            for (var example : cases) {
                var files = new ArrayList<>(example.stubs());
                files.add(example.snippet());
                for (String file : files) flix.addFile(Path.of(file), context);
                var messages = flix.check()._2();
                var diagnostics = new ArrayList<Diagnostic>();
                for (var message : CollectionConverters.asJava(messages)) {
                    diagnostics.add(new Diagnostic(message.kind().toString(), message.code().toString(), message.source().name(),
                        message.loc().startLine(), message.summary()));
                }
                Files.writeString(Path.of(example.snippet()).resolveSibling("result.json"),
                    gson.toJson(new Result(messages.isEmpty(), diagnostics)));
                for (String file : files) flix.remFile(Path.of(file));
                System.out.println("AUDIT_DONE " + ++completed);
            }
        }
    }
}
