---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline doc comment with a block comment in ordinary layout
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x /* note */ -> /// note
 g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            x /* note */ -> /// note
                g(x)
        );
    x
}
```
