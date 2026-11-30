---
title: Count both pipeline arrow comments when fitting
options: { printWidth: 58 }
---

## Input

```flix
def f() = { let missingValues = a |> f(x /* note */ -> // comment
 g(x)); missingValues }
```

## Output

```flix
def f() = {
    let missingValues = a |> f(x /* note */ ->  // comment
        g(x));
    missingValues
}
```

```flix printWidth=57
def f() = {
    let missingValues = a
        |> f(x /* note */ ->  // comment
            g(x));
    missingValues
}
```
