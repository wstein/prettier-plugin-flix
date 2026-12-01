---
compiler: { stubs: [compact-pipe] }
title: Fit both pipeline arrow comments in the shortened head
options: { printWidth: 41 }
---

## Input

```flix
def example(a: Int32): Int32 = { let missingValues = a |> f(x /* note */ -> // comment1
 g(x)); missingValues }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let missingValues = a
        |> f(x /* note */ ->  // comment1
            g(x));
    missingValues
}
```

```flix printWidth=40
def example(a: Int32): Int32 = {
    let missingValues = a |> f(
        x /* note */ ->  // comment1
            g(x));
    missingValues
}
```
