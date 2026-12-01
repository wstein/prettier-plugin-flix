---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline arrow comment on its own line in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> f(x
 /* note */ -> // tail
 g(x)); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            x
            /* note */ ->  // tail
                g(x)
        );
    x
}
```
