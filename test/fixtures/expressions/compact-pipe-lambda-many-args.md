---
compiler: { stubs: [compact-pipe] }
title: Keep multi-argument pipeline calls in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = a |> endWith(first(), y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x =
        a
            |> endWith(
                first(),
                y ->
                    veryLongFunctionName(
                        anotherLongFunctionName(y)
                    )
            );
    x
}
```
