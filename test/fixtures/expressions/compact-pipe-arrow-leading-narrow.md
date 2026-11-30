---
title: Fit both pipeline arrow comments in the shortened head
options: { printWidth: 41 }
---

## Input

```flix
def f() = { let missingValues = a |> f(x /* note */ -> // comment1
 g(x)); missingValues }
```

## Output

```flix
def f() = {
    let missingValues = a
        |> f(x /* note */ ->  // comment1
            g(x));
    missingValues
}
```

```flix printWidth=40
def f() = {
    let missingValues = a
        |> f(
            x /* note */ ->  // comment1
                g(x)
        );
    missingValues
}
```
