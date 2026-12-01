---
title: "Keep signature breaks stable when a block comment sits before `=`"
description: "A block comment between a braced effect set and `=` must count in the trailer width so the first pass matches the second (#92 comment-site)."
group: "Calls and function signatures"
options: { printWidth: 60 }
---

## Input

```flix
mod M {
    pub def shuffle(rc1: Region[r1], d: MutDeque[a, r2]): MutDeque[a, r1] \ { Read[r2], Read[r1], Write[r1], Math.Shuffle } /* note */ = region rc3 {
        let arr = MutDeque.toArray(rc3, d) !> Array.shuffle;
        let result = MutDeque.empty(rc1);
        Array.forEach(x -> MutDeque.pushBack(x, result), arr);
        result
    }
}
```

## Output

```flix
mod M {
    pub def shuffle(
        rc1: Region[r1],
        d: MutDeque[a, r2]
    ): MutDeque[a, r1] \ {
        Read[r2],
        Read[r1],
        Write[r1],
        Math.Shuffle
    } /* note */ = region rc3 {
        let arr = MutDeque.toArray(rc3, d) !> Array.shuffle;
        let result = MutDeque.empty(rc1);
        Array.forEach(
            x -> MutDeque.pushBack(x, result),
            arr
        );
        result
    }
}
```

```flix printWidth=40
mod M {
    pub def shuffle(
        rc1: Region[r1],
        d: MutDeque[a, r2]
    ): MutDeque[a, r1] \ {
        Read[r2],
        Read[r1],
        Write[r1],
        Math.Shuffle
    } /* note */ = region rc3 {
        let arr =
            MutDeque.toArray(rc3, d)
                !> Array.shuffle;
        let result =
            MutDeque.empty(rc1);
        Array.forEach(
            x ->
                MutDeque.pushBack(
                    x,
                    result
                ),
            arr
        );
        result
    }
}
```
