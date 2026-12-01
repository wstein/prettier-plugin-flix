---
compiler: { stubs: [outcome] }
title: Record lambda in a multiline call
description: A multiline call keeps the record opener with the lambda and places following arguments on separate lines.
options: { printWidth: 80 }
---

## Input

```flix
pub def endgame(runs: List[Outcome]): Endgame = List.foldLeft((total, r) -> { pixels = total#pixels + r#endgame#pixels, ticks = total#ticks + r#endgame#ticks, kills = total#kills + r#endgame#kills }, emptyEndgame(), runs)
```

## Output

```flix
pub def endgame(runs: List[Outcome]): Endgame =
    List.foldLeft(
        (total, r) -> {
            pixels = total#pixels + r#endgame#pixels,
            ticks = total#ticks + r#endgame#ticks,
            kills = total#kills + r#endgame#kills
        },
        emptyEndgame(),
        runs
    )
```

```flix printWidth=100
pub def endgame(runs: List[Outcome]): Endgame =
    List.foldLeft(
        (total, r) -> {
            pixels = total#pixels + r#endgame#pixels,
            ticks = total#ticks + r#endgame#ticks,
            kills = total#kills + r#endgame#kills
        },
        emptyEndgame(),
        runs
    )
```
