---
compiler: { stubs: [compact-pipe] }
title: Keep pipeline arrow comments with a fitting callback head
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x /* note */ -> // comment
 g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x /* note */ ->  // comment
        g(x));
    x
}
```

```flix printWidth=80
def example(a: Int32): Int32 = {
    let x = a |> f(x /* note */ ->  // comment
        g(x));
    x
}
```
