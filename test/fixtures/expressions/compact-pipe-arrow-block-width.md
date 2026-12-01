---
compiler: { stubs: [compact-pipe] }
title: Count the pipeline arrow block comment in the fitting head
options: { printWidth: 46 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x -> /* note */
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a |> f(x -> /* note */
        g(x)
    );
    missingValues
}
```

```flix printWidth=45
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x -> /* note */
            g(x)
        );
    missingValues
}
```
