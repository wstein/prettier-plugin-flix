---
compiler: { stubs: [compact-pipe] }
title: Preserve comments before a pipeline binding
options: { printWidth: 40 }
---

## Input

```flix
def example( /* note */ a: Int32): Int32 = { /* note */  let x = a |> f(_x -> extraordinarilyLongFunctionName() |> VeryLongModuleName.extraordinarilyLongFunctionName(y -> y)) // note
; x }
```

## Output

```flix
def example(
    /* note */ a: Int32
): Int32 = {
    /* note */ let x =
        a
            |> f(
                _x ->
                    extraordinarilyLongFunctionName()
                        |> VeryLongModuleName.extraordinarilyLongFunctionName(
                            y -> y
                        )
            );  // note
    x
}
```
