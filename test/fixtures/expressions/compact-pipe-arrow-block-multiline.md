---
title: Keep a multiline pipeline block comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /* note
 more */
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x -> /* note
 more */
                g(x)
        );
    x
}
```
