---
title: A comment after a block's closing brace does not expand the block
description: "The comment follows the closing brace. It does not force the body of a short block onto multiple lines."
group: "Calls, blocks, and control flow"
---

## Input

```flix
def a(): Unit \ IO = { println(1) } // c

def b(): Unit \ IO = if (true) { println(1) } /* c */ else { println(2) }
```

## Output

```flix
def a(): Unit \ IO = { println(1) }  // c

def b(): Unit \ IO = if (true) { println(1) } /* c */ else { println(2) }
```
