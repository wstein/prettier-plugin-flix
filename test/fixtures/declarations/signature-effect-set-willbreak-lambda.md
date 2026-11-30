---
compiler: { stubs: [channel-wait] }
title: "Count a willBreak lambda body in the hugged-body trailer"
description: "A trailing lambda that always breaks still shares the `=` line via placeBody; dropping the willBreak check makes the effect-set break non-idempotent at width 33."
group: "Calls and function signatures"
options: { printWidth: 33 }
---

## Input

```flix
def wait(c: Port, _: Deadline): Unit \ { Chan, NonDet } = act(c, x -> {
    let y = x;
    y
})
```

## Output

```flix
def wait(
    c: Port,
    _: Deadline
): Unit \ { Chan, NonDet } = act(
    c,
    x -> {
        let y = x;
        y
    }
)
```
