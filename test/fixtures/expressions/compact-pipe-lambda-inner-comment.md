---
title: Preserve an inline comment in a pipeline callback
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> f(y -> /* note */ veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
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
