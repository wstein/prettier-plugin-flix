---
title: Keep another comment in a pipeline block callback in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> /* note */
 g(x) /* body */); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x -> /* note */
                g(x) /* body */
        );
    x
}
```
