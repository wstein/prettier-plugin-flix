import ca.uwaterloo.flix.api.Flix;
import ca.uwaterloo.flix.api.Version;
import ca.uwaterloo.flix.language.CompilationMessage;
import ca.uwaterloo.flix.language.ast.shared.SecurityContext;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import scala.collection.immutable.List$;
import scala.collection.immutable.Map$;

/**
 * Checks each Flix source path in isolation with one JVM. Args: expectedVersion,
 * then absolute paths. For every path writes sibling {@code diagnostics.txt} (empty when
 * clean) or {@code crash.txt} when the compiler throws.
 */
public class FlixFixtureAudit {
    public static void main(String[] args) throws Exception {
        if (args.length < 1) {
            throw new IllegalArgumentException("usage: FlixFixtureAudit <version> [file.flix]...");
        }
        String version = Version.CurrentVersion().toString();
        if (!version.equals(args[0])) {
            throw new IllegalArgumentException("Expected Flix " + args[0] + ", got " + version);
        }
        var context = (SecurityContext) Class.forName(SecurityContext.class.getName() + "$Unrestricted$")
            .getField("MODULE$").get(null);
        for (String arg : List.of(args).subList(1, args.length)) {
            var file = Path.of(arg);
            try {
                check(file, context);
            } catch (Throwable error) {
                var trace = new StringWriter();
                error.printStackTrace(new PrintWriter(trace));
                Files.writeString(file.resolveSibling("crash.txt"), trace.toString(), StandardCharsets.UTF_8);
            }
        }
    }

    private static void check(Path file, SecurityContext context) throws Exception {
        try (var flix = new Flix(List$.MODULE$.empty(), List$.MODULE$.empty(), Map$.MODULE$.empty())) {
            flix.addFile(file, context);
            var checked = flix.check();
            var messages = checked._2();
            String text = messages.isEmpty()
                ? ""
                : CompilationMessage.formatAll(messages, flix.getFormatter(), checked._1());
            Files.writeString(file.resolveSibling("diagnostics.txt"), text, StandardCharsets.UTF_8);
        }
    }
}
