---
title: Fall back for a wide nested pipeline callback
options: { printWidth: 40 }
---

## Input

```flix
def f() = { let x = a |> f(x -> extraordinarilyLongFunctionName() |> VeryLongModuleName.extraordinarilyLongFunctionName(y -> y)); x }
```

## Output

```flix
def f() = {
    let x = a |> f(x ->
        extraordinarilyLongFunctionName()
            |> VeryLongModuleName.extraordinarilyLongFunctionName(
                y -> y
            ));
    x
}
```
