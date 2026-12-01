---
title: Leading `*` `/` and `++` when chains wrap
description: "Multiplication, division, and vector append wrap before each operator, matching flix format's prettyBinary for MultExpr and AngledPlusExpr."
options: { printWidth: 40 }
---

## Input

```flix
def mul(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32, deltaDeltaDelta: Int32): Int32 = alphaAlphaAlpha * betaBetaBeta * gammaGammaGamma * deltaDeltaDelta

def div(alphaAlphaAlpha: Int32, betaBetaBeta: Int32, gammaGammaGamma: Int32, deltaDeltaDelta: Int32): Int32 = alphaAlphaAlpha / betaBetaBeta / gammaGammaGamma / deltaDeltaDelta

def angled(alphaAlphaAlpha: Vector[Int32], betaBetaBeta: Vector[Int32], gammaGammaGamma: Vector[Int32], deltaDeltaDelta: Vector[Int32]): Vector[Int32] = alphaAlphaAlpha ++ betaBetaBeta ++ gammaGammaGamma ++ deltaDeltaDelta
```

## Output

```flix
def mul(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 =
    alphaAlphaAlpha
        * betaBetaBeta
        * gammaGammaGamma
        * deltaDeltaDelta

def div(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 =
    alphaAlphaAlpha
        / betaBetaBeta
        / gammaGammaGamma
        / deltaDeltaDelta

def angled(
    alphaAlphaAlpha: Vector[Int32],
    betaBetaBeta: Vector[Int32],
    gammaGammaGamma: Vector[Int32],
    deltaDeltaDelta: Vector[Int32]
): Vector[Int32] =
    alphaAlphaAlpha
        ++ betaBetaBeta
        ++ gammaGammaGamma
        ++ deltaDeltaDelta
```

```flix printWidth=80
def mul(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 = alphaAlphaAlpha * betaBetaBeta * gammaGammaGamma * deltaDeltaDelta

def div(
    alphaAlphaAlpha: Int32,
    betaBetaBeta: Int32,
    gammaGammaGamma: Int32,
    deltaDeltaDelta: Int32
): Int32 = alphaAlphaAlpha / betaBetaBeta / gammaGammaGamma / deltaDeltaDelta

def angled(
    alphaAlphaAlpha: Vector[Int32],
    betaBetaBeta: Vector[Int32],
    gammaGammaGamma: Vector[Int32],
    deltaDeltaDelta: Vector[Int32]
): Vector[Int32] =
    alphaAlphaAlpha ++ betaBetaBeta ++ gammaGammaGamma ++ deltaDeltaDelta
```
