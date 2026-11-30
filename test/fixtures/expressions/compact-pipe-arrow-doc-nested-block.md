---
title: Keep a nested pipeline doc comment fallback stable
options: { printWidth: 46 }
---

## Input

```flix
def f() = { if (ok) { let x = a |> f(abcdefghijklmnopqrstuv -> /// note
 g(x)); x } else 0 }
```

## Output

```flix
def f() = {
    if (ok) {
        let x = a |> f(
            abcdefghijklmnopqrstuv -> /// note
                g(x)
        );
        x
    } else 0
}
```
