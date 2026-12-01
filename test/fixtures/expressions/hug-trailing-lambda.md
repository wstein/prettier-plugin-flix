---
compiler: { stubs: [visit-list] }
title: A trailing multi-line lambda stays on the call line
description: "The call keeps the trailing lambda beside its other argument, even though the lambda body spans lines."
---

## Input

```flix
def f(xs: List[Int32]): Unit \ IO = visit(xs, x -> {
println(x);
println(x)
})
```

## Output

```flix
def f(xs: List[Int32]): Unit \ IO = visit(xs, x -> {
    println(x);
    println(x)
})
```
