---
title: Keep multiple pipeline block comments in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /* first */ /* second */
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x -> /* first */ /* second */
                g(x)
        );
    x
}
```
