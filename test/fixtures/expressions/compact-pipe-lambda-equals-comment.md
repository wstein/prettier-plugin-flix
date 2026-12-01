---
compiler: { stubs: [compact-pipe] }
title: Preserve a comment after the binding equals
options: { printWidth: 60 }
---

## Input

```flix
def example(a: Int32): Int32 = {let x = // note
 a |> f(y -> veryLongFunctionName(anotherLongFunctionName(y))); x}
```

## Output

```flix
def example(a: Int32): Int32 = {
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
