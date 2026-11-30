---
title: Keep multiple pipeline arrow comments in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = {let x = a |> f(x /* one */ /* two */ -> // tail
 g(x)); x}
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x /* one */ /* two */ ->  // tail
                g(x)
        );
    x
}
```
