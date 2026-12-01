---
compiler: { stubs: [trailing-lambda] }
title: "Wrap a call before an oversized trailing lambda"
description: "A trailing block-bodied lambda stays on the call line only when the call prefix fits."
---

## Input

```flix
def demo(): Unit \ IO = veryLongOperationNameWithCallback("a message for the callback", message -> {
    println(message);
    println(message)
})
```

## Output

```flix
def demo(): Unit \ IO = veryLongOperationNameWithCallback(
    "a message for the callback",
    message -> {
        println(message);
        println(message)
    }
)
```

```flix printWidth=100
def demo(): Unit \ IO = veryLongOperationNameWithCallback("a message for the callback", message -> {
    println(message);
    println(message)
})
```
