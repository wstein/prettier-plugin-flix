---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline callback with another argument in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> start(y -> veryLongFunctionName(anotherLongFunctionName(y)), other()); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x =
        a
            |> start(
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    ),
                other()
            );
    x
}
```
