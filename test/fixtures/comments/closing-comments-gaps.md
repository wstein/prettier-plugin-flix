---
title: Blank lines between closing comments stay stable
description: "Preserve one blank line between comments before a closing delimiter."
group: "Calls, blocks, and control flow"
---

## Input

```flix
def rules(): #{ P(Int32) } = #{
    P(1).
    // first

    // second
}

def block(): Unit = {
    ()
    // first

    // second
}
```

## Output

```flix
def rules(): #{ P(Int32) } = #{
    P(1).
    // first

    // second
}

def block(): Unit = {
    ()
    // first

    // second
}
```
