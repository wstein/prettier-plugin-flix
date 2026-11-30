---
title: Keep a pipeline parameter block comment before an arrow block comment
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x /* first */ -> /* note */
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x /* first */ -> /* note */
        g(x)
    );
    x
}
```
