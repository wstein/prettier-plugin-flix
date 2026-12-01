---
compiler: { stubs: [field] }
title: A line comment right after a field-access arrow keeps the arrow tight
description: "The line comment needs a following newline, while the arrow must stay immediately adjacent to the comment."
group: "Whitespace-sensitive operators"
---

## Input

```flix
mod S {
    pub def f(s: S[r]): Int32 \ Read[r] = s->// keep
    field

    pub def g(s: S[r]): Int32 \ Read[r] = s->/* c */field
}
```

## Output

```flix
mod S {
    pub def f(s: S[r]): Int32 \ Read[r] = s->// keep
    field

    pub def g(s: S[r]): Int32 \ Read[r] = s->/* c */field
}
```
