---
compiler: { stubs: [compact-pipe] }
title: Keep short pipeline callbacks flat
options: { printWidth: 40 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x -> g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x -> g(x));
    x
}
```
