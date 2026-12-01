---
compiler: { stubs: [compact-pipe] }
title: Keep multiple pipeline arrow comments in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> f(x /* one */ /* two */ -> // tail
 g(x)); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            x /* one */ /* two */ ->  // tail
                g(x)
        );
    x
}
```
