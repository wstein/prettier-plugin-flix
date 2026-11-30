---
title: Keep non-pipeline operators in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = a >> f(y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
    let x =
        a
            >> f(
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
