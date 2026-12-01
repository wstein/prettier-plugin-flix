---
compiler: { stubs: [compact-pipe] }
title: Preserve an inline comment in a pipeline callback
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> f(y -> /* note */ veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x =
        a
            |> f(
                y ->
                    /* note */ veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
