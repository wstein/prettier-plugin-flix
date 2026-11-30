---
title: Fit pipeline doc comment heads independently
options: { printWidth: 44 }
---

## Input

```flix
def f() = { let missingValues = a |> f(x -> /// note
 g(x)); missingValues }
```

## Output

```flix
def f() = {
    let missingValues = a |> f(x -> /// note
        g(x)
    );
    missingValues
}
```

```flix printWidth=43
def f() = {
    let missingValues = a
        |> f(x -> /// note
            g(x)
        );
    missingValues
}
```
