---
title: Use ordinary layout for a definition body pipeline
options: { printWidth: 60 }
---

## Input

```flix
def f() = a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y)))
```

## Output

```flix
def f() =
    a
        |> f(
            y ->
                veryLongFunctionName(
                    anotherLongFunctionName(y)
                )
        )
```
