---
title: "Keep a return type arrow chain on the signature line when only the effect set wraps"
description: "A return type arrow chain of two or more arrows that fits after the parameters stays there when no `with` list is present and only the effect set wraps."
group: "Types and constraints"
options: { printWidth: 40 }
---

## Input

```flix
mod Output {
    pub def handleWithFileWriteAbort(file: String, f: a -> b \ ef): a -> b -> b \ (ef - Logger) + Fs.FileWrite + Abort =
        x -> _ -> Logger.handleWithFileWriteAbort(file, f)(x)

    pub def handleWithFileWrite(file: String, f: a -> b \ ef): a -> b -> b \ (ef - Logger) + Fs.FileWrite =
        x -> _ -> Logger.handleWithFileWrite(file, f)(x)
}
```

## Output

```flix
mod Output {
    pub def handleWithFileWriteAbort(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b
        \ (ef - Logger)
            + Fs.FileWrite
            + Abort =
        x ->
            _ ->
                Logger.handleWithFileWriteAbort(
                    file,
                    f
                )(x)

    pub def handleWithFileWrite(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b
        \ (ef - Logger) + Fs.FileWrite =
        x ->
            _ ->
                Logger.handleWithFileWrite(
                    file,
                    f
                )(x)
}
```

```flix printWidth=50
mod Output {
    pub def handleWithFileWriteAbort(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b
        \ (ef - Logger) + Fs.FileWrite + Abort =
        x ->
            _ ->
                Logger.handleWithFileWriteAbort(
                    file,
                    f
                )(x)

    pub def handleWithFileWrite(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b
        \ (ef - Logger) + Fs.FileWrite =
        x ->
            _ ->
                Logger.handleWithFileWrite(
                    file,
                    f
                )(x)
}
```

```flix printWidth=60
mod Output {
    pub def handleWithFileWriteAbort(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b \ (ef - Logger) + Fs.FileWrite + Abort =
        x ->
            _ -> Logger.handleWithFileWriteAbort(file, f)(x)

    pub def handleWithFileWrite(
        file: String,
        f: a -> b \ ef
    ): a -> b -> b \ (ef - Logger) + Fs.FileWrite =
        x -> _ -> Logger.handleWithFileWrite(file, f)(x)
}
```
