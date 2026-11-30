---
title: Count the pipeline arrow block comment in the fitting head
options: { printWidth: 46 }
---

## Input

```flix
def f() = { let missingValues = a |> f(x -> /* note */
 g(x)); missingValues }
```

## Output

```flix
def f() = {
    let missingValues = a |> f(x -> /* note */
        g(x)
    );
    missingValues
}
```

```flix printWidth=45
def f() = {
    let missingValues = a
        |> f(x -> /* note */
            g(x)
        );
    missingValues
}
```
