pub def assertEq(expected: {expected = a}, actual: a): Unit \ Assert with Eq[a], ToString[a] =
    Assert.assertEq(expected, actual)

pub def assertTrue(cond: Bool): Unit \ Assert = Assert.assertTrue(cond)

pub def assertFalse(cond: Bool): Unit \ Assert = Assert.assertFalse(cond)

pub def fail(msg: String): Unit \ Assert = Assert.fail(msg)

pub def success(msg: String): Unit \ Assert = Assert.success(msg)

/// `run e with handle` desugars through a Unit -> _ wrapper for KeyNotFound.
pub def handle(f: Unit -> b \ ef): b \ (ef - KeyNotFound) =
    run f() with handler KeyNotFound {
        def keyNotFound(msg, _k) = bug!(msg)
    }
