pub type alias Port = Receiver[Unit]
pub type alias Deadline = Int32

pub def foo(c: Port, _d: Deadline): Unit \ { Chan, NonDet } = Channel.recv(c)

pub def act(c: Port, f: Int32 -> Int32): Unit \ { Chan, NonDet } =
    foo(c, f(0))
