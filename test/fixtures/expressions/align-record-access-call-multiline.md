---
title: Align multiline record fields with access and call values
description: Record field separators align when short selections and calls fit.
group: "Record field alignment"
compiler: { version: "0.81.0", stubs: [ball, color] }
options: { printWidth: 80 }
---

## Input

```flix
def ballR(spec: BallSpec): Ball = match (spec#pos, spec#vel) {
    case ((x, y), (dx, dy)) => {
        x = x,
        y = y,
        dx = dx,
        dy = dy,
        radius = spec#r,
        tint = Color.white()
    }
}
```

## Output

```flix
def ballR(spec: BallSpec): Ball = match (spec#pos, spec#vel) {
    case ((x, y), (dx, dy)) => {
        x      = x,
        y      = y,
        dx     = dx,
        dy     = dy,
        radius = spec#r,
        tint   = Color.white()
    }
}
```

```flix printWidth=100
def ballR(spec: BallSpec): Ball = match (spec#pos, spec#vel) {
    case ((x, y), (dx, dy)) => {
        x      = x,
        y      = y,
        dx     = dx,
        dy     = dy,
        radius = spec#r,
        tint   = Color.white()
    }
}
```
