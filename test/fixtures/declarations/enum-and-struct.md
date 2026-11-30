---
title: Enum cases and struct fields
description: "The formatter lays out enum cases and struct fields without changing the declared shapes."
---

## Input

```flix
enum Shape with Eq{case Circle(Float64),case Square(Float64)}
struct Point[r]{x:Float64,y:Float64}
```

## Output

```flix
enum Shape with Eq { case Circle(Float64), case Square(Float64) }
struct Point[r] { x: Float64, y: Float64 }
```
