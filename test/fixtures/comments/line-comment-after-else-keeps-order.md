---
title: A line comment after else stays in front of the comments in the else branch
description: "The comment after else is deferred to the end of the line, so a later block comment in the branch must not end up in front of it. The branch starts on its own line."
group: "Calls, blocks, and control flow"
---

## Input

```flix
def inline(): Int32 = if (true) 1 else // note
    2 /* B */

def inner(): Int32 = if (true) 1 else // note
    Int32.max(2 /* B */, 3)

def afterBlock(): Int32 = if (true) { 1 } else // note
    2 /* B */

def alone(): Int32 = if (true) 1 else // note
    2

def blockOnly(): Int32 = if (true) 1 else
    2 /* B */

def lead(): Int32 = if (true) 1 else // note
    /* B */ 2

def leadInner(): Int32 = if (true) 1 else // note
    Int32.abs(/* B */ 2)

def blockTrail(): Int32 = if (true) 1 else /* c */
    2 /* B */

def blockThenLine(): Int32 = if (true) 1 else /* c */
    2 // d
```

## Output

```flix
def inline(): Int32 = if (true)
    1
else  // note
    2 /* B */

def inner(): Int32 = if (true)
    1
else  // note
    Int32.max(2 /* B */, 3)

def afterBlock(): Int32 = if (true) { 1 } else  // note
    2 /* B */

def alone(): Int32 = if (true) 1 else 2  // note

def blockOnly(): Int32 = if (true) 1 else 2 /* B */

def lead(): Int32 = if (true)
    1
else  // note
    /* B */ 2

def leadInner(): Int32 = if (true)
    1
else  // note
    Int32.abs(/* B */ 2)

def blockTrail(): Int32 = if (true) 1 else /* c */ 2 /* B */

def blockThenLine(): Int32 = if (true) 1 else /* c */ 2  // d
```

```flix printWidth=40
def inline(): Int32 = if (true)
    1
else  // note
    2 /* B */

def inner(): Int32 = if (true)
    1
else  // note
    Int32.max(2 /* B */, 3)

def afterBlock(): Int32 = if (true) {
    1
} else  // note
    2 /* B */

def alone(): Int32 = if (true) 1 else 2  // note

def blockOnly(): Int32 =
    if (true) 1 else 2 /* B */

def lead(): Int32 = if (true)
    1
else  // note
    /* B */ 2

def leadInner(): Int32 = if (true)
    1
else  // note
    Int32.abs(/* B */ 2)

def blockTrail(): Int32 =
    if (true) 1 else /* c */ 2 /* B */

def blockThenLine(): Int32 =
    if (true) 1 else /* c */ 2  // d
```

```flix printWidth=60
def inline(): Int32 = if (true)
    1
else  // note
    2 /* B */

def inner(): Int32 = if (true)
    1
else  // note
    Int32.max(2 /* B */, 3)

def afterBlock(): Int32 = if (true) { 1 } else  // note
    2 /* B */

def alone(): Int32 = if (true) 1 else 2  // note

def blockOnly(): Int32 = if (true) 1 else 2 /* B */

def lead(): Int32 = if (true)
    1
else  // note
    /* B */ 2

def leadInner(): Int32 = if (true)
    1
else  // note
    Int32.abs(/* B */ 2)

def blockTrail(): Int32 = if (true) 1 else /* c */ 2 /* B */

def blockThenLine(): Int32 = if (true) 1 else /* c */ 2  // d
```

```flix printWidth=100
def inline(): Int32 = if (true)
    1
else  // note
    2 /* B */

def inner(): Int32 = if (true)
    1
else  // note
    Int32.max(2 /* B */, 3)

def afterBlock(): Int32 = if (true) { 1 } else  // note
    2 /* B */

def alone(): Int32 = if (true) 1 else 2  // note

def blockOnly(): Int32 = if (true) 1 else 2 /* B */

def lead(): Int32 = if (true)
    1
else  // note
    /* B */ 2

def leadInner(): Int32 = if (true)
    1
else  // note
    Int32.abs(/* B */ 2)

def blockTrail(): Int32 = if (true) 1 else /* c */ 2 /* B */

def blockThenLine(): Int32 = if (true) 1 else /* c */ 2  // d
```
