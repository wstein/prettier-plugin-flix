---
title: Preserve a pipeline callback comment before the separator
options: { printWidth: 60 }
---

## Input

```flix
def f // note
() = { let missingValues = a |> f(x -> // comment123456789012
 g(x)) // note
; missingValues }
```

## Output

```flix
def f  // note
() = {
    let missingValues = a
        |> f(
            x ->  // comment123456789012
                g(x)
        );  // note
    missingValues
}
```
