---
title: Keep a pipeline arrow comment on its own line in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = {let x = a |> f(x
 /* note */ -> // tail
 g(x)); x}
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x
            /* note */ ->  // tail
                g(x)
        );
    x
}
```
