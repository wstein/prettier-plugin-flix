---
compiler: { stubs: [compact-pipe] }
title: Keep a same-line pipeline block comment and body together
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x -> /* note */ g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x -> /* note */ g(x));
    x
}
```
