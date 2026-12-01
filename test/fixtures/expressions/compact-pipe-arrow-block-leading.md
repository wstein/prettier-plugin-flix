---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline parameter block comment before an arrow block comment
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x /* first */ -> /* note */
 g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x /* first */ -> /* note */
        g(x)
    );
    x
}
```
