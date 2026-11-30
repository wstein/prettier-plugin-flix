---
title: Keep a pipeline super call in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> super(y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
    let x =
        a
            |> super(
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
