---
title: Keep a leading pipeline arrow comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x /* note */ -> // comment
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x /* note */ ->  // comment
                g(x)
        );
    x
}
```
