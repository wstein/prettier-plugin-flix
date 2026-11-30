---
title: Keep a same-line pipeline block comment and body together
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /* note */ g(x)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x -> /* note */ g(x));
    x
}
```
