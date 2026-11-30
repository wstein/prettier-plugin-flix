---
title: Preserve a comment after the binding equals
options: { printWidth: 60 }
---

## Input

```flix
def f() = {let x = // note
 a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def f() = {
    let x =  // note
        a
            |> f(
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
