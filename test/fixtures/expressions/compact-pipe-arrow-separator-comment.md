---
compiler: { stubs: [compact-pipe] }
title: Preserve a pipeline callback comment before the separator
options: { printWidth: 60 }
---

## Input

```flix
def example // note
(a: Int32): Int32 = { let missingValues = a |> f(x -> // comment123456789012
 g(x)) // note
; missingValues }
```

## Output

```flix
def example  // note
(a: Int32): Int32 = {
    let missingValues = a
        |> f(
            x ->  // comment123456789012
                g(x)
        );  // note
    missingValues
}
```
