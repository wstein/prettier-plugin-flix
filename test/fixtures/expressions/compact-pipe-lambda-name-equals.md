---
compiler: { stubs: [compact-pipe] }
title: Keep a pipeline lambda with an argument value in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> named(callback = y -> veryLongFunctionName(anotherLongFunctionName(y) + anotherValue())); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x =
        a
            |> named(
                callback = y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                            + anotherValue()
                    )
            );
    x
}
```
