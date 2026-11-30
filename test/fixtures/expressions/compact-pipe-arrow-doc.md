---
title: Keep a pipeline arrow doc comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /// note
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x -> /// note
                g(x)
        );
    x
}
```
