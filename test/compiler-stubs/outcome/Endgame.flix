pub type alias Endgame = { pixels = Int32, ticks = Int32, kills = Int32 }
pub type alias Outcome = { endgame = Endgame }
pub def emptyEndgame(): Endgame = { pixels = 0, ticks = 0, kills = 0 }
