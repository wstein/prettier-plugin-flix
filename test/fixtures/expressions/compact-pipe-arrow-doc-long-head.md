---
compiler: { stubs: [compact-pipe] }
title: Fit the pipeline call opener before a long line comment head
options: { printWidth: 47 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(abcdefghijklmnopqrstuv -> // note
 g(abcdefghijklmnopqrstuv)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(abcdefghijklmnopqrstuv ->  // note
            g(abcdefghijklmnopqrstuv));
    x
}
```

```flix printWidth=46
def example(a: Int32): Int32 = {
    let x = a |> f(
        abcdefghijklmnopqrstuv ->  // note
            g(abcdefghijklmnopqrstuv));
    x
}
```

```flix printWidth=40
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            abcdefghijklmnopqrstuv ->  // note
                g(
                    abcdefghijklmnopqrstuv
                )
        );
    x
}
```

```flix printWidth=42
def example(a: Int32): Int32 = {
    let x = a |> f(
        abcdefghijklmnopqrstuv ->  // note
            g(abcdefghijklmnopqrstuv));
    x
}
```
