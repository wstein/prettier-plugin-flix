---
title: Keep a pipeline callback with another argument in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y)), other); x}
```

## Output

```flix
def f() = {
    let x =
        a
            |> f(
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    ),
                other
            );
    x
}
```
