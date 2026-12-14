// Unit tests must inject local fakes. Make accidental network attempts fail
// even if the application catches the socket error.
import { Socket } from "node:net";
Socket.prototype.connect = function blockedConnection() {
  process.exitCode = 1;
  throw new Error("Network disabled during unit tests. Inject a fake transport.");
};
