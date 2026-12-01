---
compiler: { packages: [Foo], stubs: [field] }
title: Tokens whose meaning depends on surrounding whitespace
description: "One example checks the tight qualifier and field-access arrow alongside a spaced lambda arrow."
---

## Input

```flix
mod S {
    use Foo::Bar.{baz,qux}
    pub def f(s: S[r]): Int32 \ Read[r] = s->field + (x -> x)(baz() + qux())
}
```

## Output

```flix
mod S {
    use Foo::Bar.{baz, qux}
    pub def f(s: S[r]): Int32 \ Read[r] = s->field + (x -> x)(baz() + qux())
}
```
