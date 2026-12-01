---
compiler: { stubs: [compact-pipe] }
title: Keep another pipeline callback comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x -> // comment
 g(x) /* body */); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            x ->  // comment
                g(x) /* body */
        );
    x
}
```
