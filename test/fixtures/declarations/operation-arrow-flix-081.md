---
title: "Wrap Flix 0.81 operation arrow types"
description: "Keep operation return types and arrow effects stable across widths."
group: "Types and constraints"
minVersion: "0.81.0"
options: { flixVersion: "0.81.0", printWidth: 60 }
---

## Input

```flix
eff Operations {
    def arrow(): Array[Int32, Static] -> Array[Int32, Static] -> Array[Int32, Static]
    def effect(): Int32 -> Int32 \ IO + IO
    def intersection(): Int32 -> Int32 \ IO & IO
    def complement(): Int32 -> Int32 \ ~ IO
    def ascribed(): Int32: Type
    def apply(): Result[IoError, Bool]
}
```

## Output

```flix
eff Operations {
    def arrow(): Array[Int32, Static] ->
        Array[Int32, Static] ->
            Array[Int32, Static]
    def effect(): Int32 -> Int32 \ IO + IO
    def intersection(): Int32 -> Int32 \ IO & IO
    def complement(): Int32 -> Int32 \ ~ IO
    def ascribed(): Int32: Type
    def apply(): Result[IoError, Bool]
}
```
