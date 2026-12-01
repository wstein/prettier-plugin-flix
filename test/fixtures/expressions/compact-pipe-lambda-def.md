---
compiler: { stubs: [compact-pipe] }
title: Use ordinary layout for a definition body pipeline
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y)))
```

## Output

```flix
def example(a: Int32): Int32 =
    a
        |> f(
            y ->
                veryLongFunctionName(
                    anotherLongFunctionName(y)
                )
        )
```
