---
title: Keep an own-line pipeline arrow comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = {let x = a |> f(x
 // note
 -> // tail
 g(x)); x}
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x
            // note
            ->  // tail
                g(x)
        );
    x
}
```
