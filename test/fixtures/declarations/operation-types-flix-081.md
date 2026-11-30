---
title: "Format Flix 0.81 effect operation types"
description: "Exercise accepted operation type syntax; the compiler rejects several cases for unresolved names or incompatible kinds."
group: "Types and constraints"
minVersion: "0.81.0"
options: { flixVersion: "0.81.0", printWidth: 60 }
---

## Input

```flix
eff Operations {
    def apply(): Result[IoError, Bool]
    def arrow(): VeryLongInputType -> VeryLongOtherType -> VeryLongReturnType
    def effect(): Int32 -> Int32 \ IO
    def ascribed(): a: Type
    def unary(): not a
    def conjunction(): a and b
    def disjunction(): a or b
    def exclusive(): a xor b
    def intersection(): a & b
    def sum(): a + b
    def regionAnd(): a rvand b
    def regionAdd(): a rvadd b
}
```

## Output

```flix
eff Operations {
    def apply(): Result[IoError, Bool]
    def arrow(): VeryLongInputType ->
        VeryLongOtherType ->
            VeryLongReturnType
    def effect(): Int32 -> Int32 \ IO
    def ascribed(): a: Type
    def unary(): not a
    def conjunction(): a and b
    def disjunction(): a or b
    def exclusive(): a xor b
    def intersection(): a & b
    def sum(): a + b
    def regionAnd(): a rvand b
    def regionAdd(): a rvadd b
}
```
