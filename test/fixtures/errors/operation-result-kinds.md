---
title: Operation result kinds rejected by Flix
description: "These operation signatures parse and format. The compiler rejects Boolean and case-set results because an operation must return a value type."
minVersion: "0.81.0"
compiler: { stubs: [restrictable-expr], errors: [{ code: E3512, line: 2 }, { code: E3512, line: 3 }, { code: E3512, line: 4 }, { code: E3512, line: 5 }, { code: E3512, line: 6 }] }
---

## Input

```flix
eff Invalid {
    def andResult(): true and false
    def orResult(): true or false
    def xorResult(): true xor false
    def intersect(): <Expr.Var> rvand <Expr.Cst>
    def union(): <Expr.Var> rvadd <Expr.Cst>
}
```

## Output

```flix
eff Invalid {
    def andResult(): true and false
    def orResult(): true or false
    def xorResult(): true xor false
    def intersect(): <Expr.Var> rvand <Expr.Cst>
    def union(): <Expr.Var> rvadd <Expr.Cst>
}
```
