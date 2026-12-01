---
compiler: { stubs: [compact-pipe] }
title: Keep non-pipeline operators in ordinary layout
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32 -> Int32): Int32 -> Int32 = {let x = a >> f(y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def example(a: Int32 -> Int32): Int32 -> Int32 = {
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
