---
title: Fit the call opener before a long pipeline block comment head
options: { printWidth: 49 }
---

## Input

```flix
def f() = { let x = a |> f(abcdefghijklmnopqrstuv -> /* note */
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(abcdefghijklmnopqrstuv -> /* note */
            g(x)
        );
    x
}
```

```flix printWidth=48
def f() = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /* note */
            g(x)
    );
    x
}
```

```flix printWidth=44
def f() = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /* note */
            g(x)
    );
    x
}
```

```flix printWidth=43
def f() = {
    let x = a
        |> f(
            abcdefghijklmnopqrstuv -> /* note */
                g(x)
        );
    x
}
```
