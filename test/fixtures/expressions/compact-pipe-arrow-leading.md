---
title: Keep pipeline arrow comments with a fitting callback head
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
    let x = a |> f(x /* note */ ->  // comment
        g(x));
    x
}
```

```flix printWidth=80
def f() = {
    let x = a |> f(x /* note */ ->  // comment
        g(x));
    x
}
```
