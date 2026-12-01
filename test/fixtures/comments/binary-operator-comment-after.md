---
title: Comment after a binary operator keeps a trailing break
description: "A line comment that trails the operator, or an own-line comment before the next operand, keeps the operator at the end of the preceding line so the comment stays attached and formatting stays idempotent. List-append `:::` matches binary ops, including inside string interpolations where hardline must stay hard."
options: { printWidth: 40 }
---

## Input

```flix
def trail(alphaAlphaAlpha: Int32, betaBetaBeta: Int32): Int32 = alphaAlphaAlpha + // note
    betaBetaBeta

def ownLine(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32): Int32 = alphaAlphaAlpha +
    // note
    betaBetaBeta + gammaGammaGamma

def appendTrail(xs: List[Int32], ys: List[Int32]): List[Int32] = xs ::: // note
    ys

def appendOwn(): List[Int32] = (1 :: 2 :: Nil) :::
    // note
    (3 :: 4 :: Nil) ::: Nil

def appendLead(xs: List[Int32], ys: List[Int32]): List[Int32] = xs
    // note
    ::: ys

def interpPlus(a: Int32, b: Int32): String = "${a +
    // note
    b}"

def interpAppend(xs: List[Int32], ys: List[Int32]): String = "${xs :::
    // note
    ys}"
```

## Output

```flix
def trail(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32
): Int32 = alphaAlphaAlpha +  // note
    betaBetaBeta

def ownLine(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32
): Int32 = alphaAlphaAlpha +
    // note
    betaBetaBeta
    + gammaGammaGamma

def appendTrail(
    xs: List[Int32],
    ys: List[Int32]
): List[Int32] = xs :::  // note
    ys

def appendOwn(): List[Int32] = (
    1 :: 2 :: Nil
) :::
    // note
    (3 :: 4 :: Nil)
    ::: Nil

def appendLead(
    xs: List[Int32],
    ys: List[Int32]
): List[Int32] = xs
    // note
    ::: ys

def interpPlus(
    a: Int32,
    b: Int32
): String = "${a +
    // note
    b}"

def interpAppend(
    xs: List[Int32],
    ys: List[Int32]
): String = "${xs :::
    // note
    ys}"
```
