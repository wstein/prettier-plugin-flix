pub def f(k: Int32 -> Int32): Int32 -> Int32 = k
pub def g(x: Int32): Int32 = x
pub def veryLongFunctionName(x: Int32): Int32 = x
pub def anotherLongFunctionName(x: Int32): Int32 = x
pub def extraordinarilyLongFunctionName(): Int32 = 0
pub def screens(): List[String] = Nil
pub def paths(): List[(String, String)] = Nil
pub def leadsTo(_paths: List[(String, String)], _s: String, _t: String): Bool = false
pub def ok(): Bool = true
pub def other(): Int32 = 0
pub def anotherValue(): Int32 = 0
pub def first(): Int32 = 0
pub def named(arg: { callback = Int32 -> Int32 }): Int32 -> Int32 = arg#callback
pub def start(k: Int32 -> Int32, initial: Int32): Int32 -> Int32 = x -> k(initial + x)
pub def endWith(initial: Int32, k: Int32 -> Int32): Int32 -> Int32 = x -> k(initial + x)
