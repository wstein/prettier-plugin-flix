---
title: "Call a superclass constructor"
group: "Additional language constructs"
source: "https://github.com/flix/flix/blob/v0.80.0/main/test/ca/uwaterloo/flix/language/phase/TestResolver.scala#L3372"
---

## Input

```flix
import java.lang.Object

def foo(): Unit \ IO =
    let _ = new Object { def new(): Object \ IO = super() };
    ()
```

## Output

```flix
import java.lang.Object

def foo(): Unit \ IO =
    let _ = new Object { def new (): Object \ IO = super() };
    ()
```
