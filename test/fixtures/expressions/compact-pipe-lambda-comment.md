---
title: Keep a comment on a pipeline callback arrow
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> // comment
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x ->  // comment
        g(x));
    x
}
```

```flix printWidth=80
def f() = {
    let x = a |> f(x ->  // comment
        g(x));
    x
}
```
