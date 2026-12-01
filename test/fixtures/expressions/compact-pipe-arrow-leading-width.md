---
compiler: { stubs: [compact-pipe] }
title: Count both pipeline arrow comments when fitting
options: { printWidth: 58 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x /* note */ -> // comment
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a |> f(x /* note */ ->  // comment
        g(x));
    missingValues
}
```

```flix printWidth=57
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x /* note */ ->  // comment
            g(x));
    missingValues
}
```
