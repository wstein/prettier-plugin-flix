---
compiler: { stubs: [compact-pipe] }
title: Count the pipeline callback arrow comment when fitting
options: { printWidth: 47 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x -> // comment
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a |> f(x ->  // comment
        g(x));
    missingValues
}
```

```flix printWidth=46
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x ->  // comment
            g(x));
    missingValues
}
```
