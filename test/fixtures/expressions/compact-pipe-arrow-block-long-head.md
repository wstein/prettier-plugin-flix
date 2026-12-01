---
compiler: { stubs: [compact-pipe] }
title: Fit the call opener before a long pipeline block comment head
options: { printWidth: 49 }
---

## Input

```flix
def example(a: Int32): Int32 = { let x = a |> f(abcdefghijklmnopqrstuv -> /* note */
 g(abcdefghijklmnopqrstuv)); x }
```

## Output

```flix
def example(a: Int32): Int32 = {
    let x = a
        |> f(abcdefghijklmnopqrstuv -> /* note */
            g(abcdefghijklmnopqrstuv)
        );
    x
}
```

```flix printWidth=48
def example(a: Int32): Int32 = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /* note */
            g(abcdefghijklmnopqrstuv)
    );
    x
}
```

```flix printWidth=44
def example(a: Int32): Int32 = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /* note */
            g(abcdefghijklmnopqrstuv)
    );
    x
}
```

```flix printWidth=43
def example(a: Int32): Int32 = {
    let x = a
        |> f(
            abcdefghijklmnopqrstuv -> /* note */
                g(abcdefghijklmnopqrstuv)
        );
    x
}
```
