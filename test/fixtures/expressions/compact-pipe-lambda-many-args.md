---
title: Keep multi-argument pipeline calls in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> f(first, y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
    let x =
        a
            |> f(
                first,
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
