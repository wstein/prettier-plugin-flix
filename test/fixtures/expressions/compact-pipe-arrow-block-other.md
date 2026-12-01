---
compiler: { stubs: [compact-pipe] }
title: Keep another comment in a pipeline block callback in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x -> /* note */
 g(x) /* body */); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            x -> /* note */
                g(x) /* body */
        );
    x
}
```
