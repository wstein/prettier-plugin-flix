---
compiler: { stubs: [compact-pipe] }
title: Compact pipeline callbacks
options: { printWidth: 100 }
---

## Input

```flix
def example(): List[(String, String)] = {let missing = screens() |> List.flatMap(source -> screens() |> List.filterMap(target -> if (leadsTo(paths(), source, target)) None else Some((source, target)))); missing}
```

## Output

```flix
def example(): List[(String, String)] = {
    let missing = screens() |> List.flatMap(source ->
        screens() |> List.filterMap(target ->
            if (leadsTo(paths(), source, target)) None else Some((source, target))));
    missing
}
```

```flix printWidth=80
def example(): List[(String, String)] = {
    let missing = screens() |> List.flatMap(source ->
        screens() |> List.filterMap(target ->
            if (leadsTo(paths(), source, target))
                None
            else
                Some((source, target))));
    missing
}
```
