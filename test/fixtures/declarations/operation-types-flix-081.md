---
compiler: { stubs: [operation-types, bool-index, restrictable-expr] }
title: "Format Flix 0.81 effect operation types"
description: "Operation results use value types, with Boolean, effect and case-set operators at their respective kinds."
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
    def ascribed(): Int32: Type
    def unary(): B[not false]
    def conjunction(): B[true and false]
    def disjunction(): B[true or false]
    def exclusive(): B[true xor false]
    def intersection(): Unit -> Unit \ (IO & Chan)
    def sum(): Unit -> Unit \ (IO + Chan)
    def regionAnd(): Expr[<Expr.Var> rvand <Expr.Cst>]
    def regionAdd(): Expr[<Expr.Var> rvadd <Expr.Cst>]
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
    def ascribed(): Int32: Type
    def unary(): B[not false]
    def conjunction(): B[true and false]
    def disjunction(): B[true or false]
    def exclusive(): B[true xor false]
    def intersection(): Unit -> Unit \ (IO & Chan)
    def sum(): Unit -> Unit \ (IO + Chan)
    def regionAnd(): Expr[<Expr.Var> rvand <Expr.Cst>]
    def regionAdd(): Expr[<Expr.Var> rvadd <Expr.Cst>]
}
```
