---
compiler: { stubs: [compact-pipe] }
title: Keep a nested pipeline line comment fallback stable
options: { printWidth: 46 }
---

## Input

```flix
def example(a: Int32): Int32 = { if (ok()) { let x = a |> f(abcdefghijklmnopqrstuv -> // note
 g(abcdefghijklmnopqrstuv)); x } else 0 }
```

## Output

```flix
def example(a: Int32): Int32 = {
    if (ok()) {
        let x = a |> f(
            abcdefghijklmnopqrstuv ->  // note
                g(abcdefghijklmnopqrstuv));
        x
    } else 0
}
```
