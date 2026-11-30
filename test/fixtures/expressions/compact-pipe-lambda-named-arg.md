---
title: Keep a named pipeline argument in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> f(callback = y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
    let x =
        a
            |> f(
                callback = y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
