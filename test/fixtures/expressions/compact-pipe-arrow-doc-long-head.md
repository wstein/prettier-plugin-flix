---
title: Fit the pipeline call opener before a long doc comment head
options: { printWidth: 47 }
---

## Input

```flix
def f() = { let x = a |> f(abcdefghijklmnopqrstuv -> /// note
 g(x)); x }
```

## Output

```flix
def f() = {
    let x = a
        |> f(abcdefghijklmnopqrstuv -> /// note
            g(x)
        );
    x
}
```

```flix printWidth=46
def f() = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /// note
            g(x)
    );
    x
}
```

```flix printWidth=40
def f() = {
    let x = a
        |> f(
            abcdefghijklmnopqrstuv -> /// note
                g(x)
        );
    x
}
```

```flix printWidth=42
def f() = {
    let x = a |> f(
        abcdefghijklmnopqrstuv -> /// note
            g(x)
    );
    x
}
```
