pub eff Canvas {
    def clear(c: Unit): Unit
    def fill(c: Unit): Unit
    def fillAlpha(c: Unit, a: Int32): Unit
    def rect(x: Int32, y: Int32, w: Int32, h: Int32): Unit
    def ellipse(x: Int32, y: Int32, w: Int32, h: Int32): Unit
    def text(s: String, x: Int32, y: Int32): Unit
    def textSize(px: Int32): Unit
    def dimensions(): (Int32, Int32)
}
