---
title: Keep another pipeline callback comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def f() = { let x = a |> f(x -> // comment
 g(x) /* body */); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(
            x ->  // comment
                g(x) /* body */
        );
    x
}
```
