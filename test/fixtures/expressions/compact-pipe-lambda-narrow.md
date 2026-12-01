---
compiler: { stubs: [compact-pipe] }
title: Fall back for a wide nested pipeline callback
options: { printWidth: 40 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(_x -> extraordinarilyLongFunctionName() |> VeryLongModuleName.extraordinarilyLongFunctionName(y -> y)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a |> f(_x ->
        extraordinarilyLongFunctionName()
            |> VeryLongModuleName.extraordinarilyLongFunctionName(
                y -> y
            ));
    x
}
```
