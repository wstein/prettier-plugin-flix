---
compiler: { stubs: [compact-pipe] }
title: Fall back when the shortened pipeline comment head is too wide
options: { printWidth: 41 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x -> // comment123456789012
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x ->  // comment123456789012
            g(x));
    missingValues
}
```

```flix printWidth=40
def example(a: Int32): Int32 = {
    let missingValues = a |> f(
        x ->  // comment123456789012
            g(x));
    missingValues
}
```
