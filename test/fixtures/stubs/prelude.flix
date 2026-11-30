/// Shared audit stubs for fixture snippets (Flix 0.81, LibAll).
/// Modules live in sibling `Name.flix` files (Flix requires matching paths).
/// Packages (`Foo`, `VeryLongPackageName`, `pkg`) are under fpkg/.
///
/// Short free names (`a`, `f`, `g`, …) are NOT here — they collide with fixture
/// `def`s. The audit writes a per-snippet `Locals.flix` for those instead.

// Long fixture-local helpers (unlikely to be redeclared as `def` in snippets)
def veryLongFunctionName(x: a): a = x
def anotherLongFunctionName(x: a): a = x
def extraordinarilyLongFunctionName(): Int32 = 0
def someFunction(x: a): a = x
def firstIncrementFunction(x: Int32): Int32 = x + 1
def secondIncrementFunction(x: Int32): Int32 = x + 1
def thirdIncrementFunction(x: Int32): Int32 = x + 1
def veryLongOperationNameWithCallback(_cb: a -> b \ ef): Int32 = 0
def mapValues(x: a): a = x
def keepMatching(x: a): a = x
def recvN(_n: Int32): List[Int32] = Nil
def assertEq(_expected: a, _actual: a): Unit = ()
def assertTrue(_x: Bool): Unit = ()
def assertFalse(_x: Bool): Unit = ()
def emptyEndgame(): Endgame = Endgame.Empty
def groupWithHelper(x: a): a = x
def guide(x: a): a = x
def checkTheRoute(x: a): a = x
def anotherLongArgumentName(): Int32 = 0
def someLongConstantValueName(): Int32 = 0
def anotherLongConstantValueName(): Int32 = 0
def someLongFunctionName(x: a): a = x
def argumentNumberOne(): Int32 = 0
def argumentNumberTwo(): Int32 = 0
def helper10(x: a): a = x
def epsilonEpsilon(): Int32 = 0
def someLong(): Int32 = 0
def argumentOne(): Int32 = 0
def argumentTwo(): Int32 = 0
def someVeryLongArgumentNameHere(): Int32 = 0
def anotherLongArgumentThatCanMove(): Int32 = 0
def alphaAlphaAlpha(): Int32 = 0
def betaBetaBeta(): Int32 = 0
def gammaGammaGamma(): Int32 = 0
def deltaDeltaDelta(): Int32 = 0
def veryLongNameAAAAAAAA(): Int32 = 0
def veryLongNameBBBBBBBB(): Int32 = 0
def veryLongNameCCCCCCCC(): Int32 = 0
def veryLongNameDDDDDDDD(): Int32 = 0
def aaaaaaaaaaaaaaaa(): Int32 = 0
def bbbbbbbbbbbbbbbbbbbb(): Int32 = 0
def cccccccccccccccccccc(): Int32 = 0
def dddddddddddddddddddd(): Int32 = 0
def rrrrrrrrrrrrrrrrr(): Int32 = 0
def bbbbbbbbbb(): Int32 = 0
def firstValueOfList(): Int32 = 0
def secondValueOfList(): Int32 = 0
def thirdValueOfList(): Int32 = 0
def platformNumber(): Int32 = 0
def header(): String = ""
def location(): String = ""
def verification(): Bool = true
def leadsTo(): Int32 = 0
def screens(): Int32 = 0
def width(): Int32 = 0
def height(): Int32 = 0
def size(): Int32 = 0
def side(): Int32 = 0
def sum(): Int32 = 0
def lhs1(): Int32 = 0
def lhs2(): Int32 = 0
def rhs1(): Int32 = 0
def rhs2(): Int32 = 0
def other(): Int32 = 0
def first(): Int32 = 0
/// Not named `handle` — align-handler-clauses.md defines its own `def handle`.
def handleValue(x: a): a = x
def success(): Bool = true
def fail(): Bool = false
def sub(x: Int32, y: Int32): Int32 = x - y

pub enum T { case T }
pub struct FieldStruct[r] { field: Int32 }
pub type alias S = FieldStruct
pub type alias BallSpec = { pos = (Int32, Int32), vel = (Int32, Int32), r = Int32 }
pub type alias Ball = { x = Int32, y = Int32, dx = Int32, dy = Int32, radius = Int32, tint = Int32 }

/// Names fixtures use as Flix types that are not plain LibAll aliases.
pub type alias FileRead = Unit
pub type alias FileWrite = Unit
pub type alias FilePermission = Unit
pub type alias FileStat = Unit

pub enum Deadline { case Deadline }
pub enum Shuffle { case Shuffle }
pub enum Network { case Network }
/// `Canvas` is an effect in handler fixtures (not an enum).
pub enum Admin { case Admin }
pub enum BoolExp { case BoolExp }
pub enum B { case B(Int32) }
pub enum I4 { case I4(Int32) }
pub enum SecSet { case SecSet }
pub enum FloorPlan { case FloorPlan }
pub enum Outcome { case Outcome }
pub enum Endgame { case Empty }
pub enum Num { case Num }
pub enum VeryLongInputType { case VeryLongInputType }
pub enum VeryLongOtherType { case VeryLongOtherType }
pub enum VeryLongReturnType { case VeryLongReturnType }
pub enum Txxxxxxxxxxxxx { case Txxxxxxxxxxxxx }
pub enum Vxxxxxxxxxxxxxxxx { case Vxxxxxxxxxxxxxxxx }
pub enum Vxxxxxxxxxxxxxxxxxxxxx { case Vxxxxxxxxxxxxxxxxxxxxx }
pub enum Vxxxxxxxxxxxxxxxxxxxxxx { case Vxxxxxxxxxxxxxxxxxxxxxx }
pub enum Vxxxxxxxxxxxxxxxxx { case Vxxxxxxxxxxxxxxxxx }
pub enum Aaaaaaaaaaaaaa { case Aaaaaaaaaaaaaa }
pub enum Bbbbbbbbbbbbbbb { case Bbbbbbbbbbbbbbb }
pub enum Cccccccccccccc { case Cccccccccccccc }
pub enum Ddddddddddddddd { case Ddddddddddddddd }
pub enum Eeeeeeeeeeeeee { case Eeeeeeeeeeeeee }

pub enum Expr {
    case Cst(Int32)
    case Var(String)
}

eff Ask { def ask(): String }
eff Tell { def tell(x: String): Unit }
/// Drawing ops used by `runWithNoOp` / align-commented-rows handlers.
eff Canvas {
    def clear(c: Int32): Unit
    def fill(c: Int32): Unit
    def fillAlpha(c: Int32, a: Int32): Unit
    def rect(x: Int32, y: Int32, w: Int32, h: Int32): Unit
    def ellipse(x: Int32, y: Int32, w: Int32, h: Int32): Unit
    def text(s: String, x: Int32, y: Int32): Unit
    def textSize(px: Int32): Unit
    def dimensions(): (Int32, Int32)
}
/// Second, disjoint op set in align-handler-clauses `def handle` (audit renames).
eff CanvasAlign {
    def short(): Unit
    def longer(x: Int32): Int32
    def a(): Unit
    def entry(): Unit
    def byName(): Unit
    def wideName(): Unit
}
eff CanvasEff { def draw(): Unit }
eff FilePermissionEff { def check(): Unit }
