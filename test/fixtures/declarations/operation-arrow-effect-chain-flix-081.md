---
compiler: { stubs: [network, file-effects] }
title: "Keep an operation arrow chain together before a wrapped effect"
description: "Move a fitting operation return arrow chain to a continuation line before its effect."
group: "Types and constraints"
minVersion: "0.81.0"
options: { flixVersion: "0.81.0", printWidth: 40 }
---

## Input

```flix
eff E { def readLongName(x: Int32): Int32 -> Int32 -> Int32 \ Network + FileRead + FileWrite }
```

## Output

```flix
eff E {
    def readLongName(x: Int32):
        Int32 -> Int32 -> Int32
        \ Network + FileRead + FileWrite
}
```
