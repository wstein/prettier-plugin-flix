---
title: Keep a pipeline arrow block comment with a fitting head
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /* note */
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x -> /* note */
        g(x)
    );
    x
}
```

```flix printWidth=80
def f() = {
    let x = a |> f(x -> /* note */
        g(x)
    );
    x
}
```
