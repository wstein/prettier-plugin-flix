pub def recvN(n: Int32, rx: Receiver[Int32]): List[Int32] \ { Chan, NonDet } =
    if (n <= 0) Nil else Channel.recv(rx) :: recvN(n - 1, rx)

pub def sendN(rx: Receiver[Int32], n: Int32, tx: Sender[List[Int32]]): Unit \ { Chan, NonDet } =
    Channel.send(recvN(n, rx), tx)
