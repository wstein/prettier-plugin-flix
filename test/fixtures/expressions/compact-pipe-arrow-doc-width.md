---
compiler: { stubs: [compact-pipe] }
title: Fit pipeline doc comment heads independently
options: { printWidth: 44 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x -> /// note
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a |> f(x -> /// note
        g(x)
    );
    missingValues
}
```

```flix printWidth=43
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x -> /// note
            g(x)
        );
    missingValues
}
```
