---
compiler: { stubs: [compact-pipe] }
title: Keep a parameter block comment beside a pipeline arrow with a line comment
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x /* note */ -> // note
 g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x /* note */ ->  // note
        g(x));
    x
}
```
