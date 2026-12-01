---
compiler: { stubs: [field] }
title: A field-access arrow stays tight between comments at narrow widths
description: "A narrow line width can wrap the signature without inserting space around the commented field-access arrow."
group: "Whitespace-sensitive operators"
---

## Input

```flix
mod S {
    pub def longField(s: S[r]): Int32 \ Read[r] = s/* receiver */->// field
    veryLongFieldName
}
```

## Output

```flix
mod S {
    pub def longField(s: S[r]): Int32 \ Read[r] = s/* receiver */->// field
    veryLongFieldName
}
```

```flix printWidth=20
mod S {
    pub def longField(
        s: S[r]
    ): Int32
        \ Read[
            r
        ] = s/* receiver */->// field
    veryLongFieldName
}
```
