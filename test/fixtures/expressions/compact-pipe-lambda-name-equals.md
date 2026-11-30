---
title: Keep a pipeline lambda with an argument value in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y)) = anotherValue); x}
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
                    ) = anotherValue
            );
    x
}
```
