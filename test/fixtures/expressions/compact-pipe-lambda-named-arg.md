---
compiler: { stubs: [compact-pipe] }
title: Keep a named pipeline argument in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> named(callback = y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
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
                    )
            );
    x
}
```
