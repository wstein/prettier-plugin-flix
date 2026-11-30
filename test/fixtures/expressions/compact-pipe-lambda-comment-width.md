---
title: Count the pipeline callback arrow comment when fitting
options: { printWidth: 47 }
---

## Input

```flix
def f() = { let missingValues = a |> f(x -> // comment
 g(x)); missingValues }
```

## Output

```flix
def f() = {
    let missingValues = a |> f(x ->  // comment
        g(x));
    missingValues
}
```

```flix printWidth=46
def f() = {
    let missingValues = a
        |> f(x ->  // comment
            g(x));
    missingValues
}
```
