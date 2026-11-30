---
title: Keep short pipeline callbacks flat
options: { printWidth: 40 }
---

## Input

```flix
def f() = { let x = a |> f(x -> g(x)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x -> g(x));
    x
}
```
