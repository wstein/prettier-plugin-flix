---
title: Preserve comments before a pipeline binding
options: { printWidth: 40 }
---

## Input

```flix
def f( /* note */ ) = { /* note */  let x = a |> f(x -> extraordinarilyLongFunctionName() |> VeryLongModuleName.extraordinarilyLongFunctionName(y -> y)) // note
; x }
```

## Output

```flix
def f( /* note */) = {
    /* note */ let x =
        a
            |> f(
                x ->
                    extraordinarilyLongFunctionName()
                        |> VeryLongModuleName.extraordinarilyLongFunctionName(
                            y -> y
                        )
            );  // note
    x
}
```
