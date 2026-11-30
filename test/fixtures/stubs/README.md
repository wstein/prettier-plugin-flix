# Fixture audit stubs

Companion Flix sources and packages used by `npm run audit:fixture-flix` so
fixture snippets resolve names, types, effects, and packages under Flix 0.81
with LibAll.

| Path | Role |
|------|------|
| `prelude.flix` | Top-level defs, enums, effects shared by many fixtures |
| `Color.flix`, `Namespace.flix`, … | One public module per file (Flix requires matching paths) |
| `per-fixture/<path>.flix` | Optional stub for one fixture only (`expressions/foo.md` → `per-fixture/expressions/foo.flix`) |
| `fpkg/Foo.fpkg` | Mounted as package `Foo` (`Bar.before` / `after` / …) |
| `fpkg/VeryLongPackageName.fpkg` | Mounted as `VeryLongPackageName` |
| `fpkg/pkg.fpkg` | Mounted as `pkg` |
| `packages/*/` | Sources used to rebuild the `.fpkg` files |

Rebuild a package after editing its sources:

```sh
java -jar "$FLIX_AUDIT_JAR" build-pkg   # from packages/<name>/
cp artifact/package.fpkg ../../fpkg/<MountName>.fpkg
```

Pass `--no-stubs` to audit snippets alone. Default lib is `all`.

## How stubs attach

Fixtures do **not** import stubs. `npm run audit:fixture-flix` always loads
every top-level `*.flix` under this directory and mounts `fpkg/*.fpkg` for each
snippet. A matching `per-fixture/…` file is loaded only for that fixture’s
snippets (not shared). Per-snippet `Locals.flix` files are generated in the
temp audit dir when a free name needs a companion (value-position names are
rewritten to `name()` because Flix 0.81 has no bare `def a: Int32 = 0`). When
one snippet needs two different impls for the same primitive, the value side
gets a plain unique name such as `a_value` — no modules or namespaces.

The audit rewrite also (1) adds a synthetic `: Unit = { let _audit = …; () }`
(or `discard`) when a fixture omits Flix 0.81’s required return ascription, and
(2) renames an outer `def f` to `_audit_f` when the body calls `f(…)` with
arguments, so the call can resolve to a stub instead of the wrapper.
