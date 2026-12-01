---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline arrow doc comment with a fitting head
options: { printWidth: 100 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(x -> /// note
 g(x)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(x -> /// note
        g(x)
    );
    x
}
```
