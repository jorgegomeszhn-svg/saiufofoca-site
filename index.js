import { createServer } from "node:http";
import { Server } from "socket.io";

const httpServer = createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify({ online: true, service: "saiufofoca" }));
});

const io = new Server(httpServer, { cors: { origin: "*", methods: ["GET", "POST"] } });

io.on("connection", socket => {
  socket.on("join-room", ({ room, profile }) => {
    const safeRoom = String(room || "FOFOCA").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24);
    socket.data.room = safeRoom;
    socket.data.profile = profile;
    const peers = [...(io.sockets.adapter.rooms.get(safeRoom) || [])]
      .filter(id => id !== socket.id)
      .map(id => ({ id, profile: io.sockets.sockets.get(id)?.data.profile }));
    socket.join(safeRoom);
    socket.emit("room-peers", peers);
    socket.to(safeRoom).emit("peer-joined", { id: socket.id, profile });
    io.to(safeRoom).emit("room-count", (io.sockets.adapter.rooms.get(safeRoom) || new Set()).size);
  });
  socket.on("signal", ({ to, data }) => io.to(to).emit("signal", { from: socket.id, data }));
  socket.on("chat-message", message => {
    const room = socket.data.room;
    if (room) io.to(room).emit("chat-message", {
      id: socket.id,
      name: socket.data.profile?.name || "Visitante",
      text: String(message || "").slice(0, 500)
    });
  });
  socket.on("disconnect", () => {
    const room = socket.data.room;
    if (!room) return;
    socket.to(room).emit("peer-left", socket.id);
    queueMicrotask(() => io.to(room).emit("room-count", (io.sockets.adapter.rooms.get(room) || new Set()).size));
  });
});

httpServer.listen(process.env.PORT || 3001, "0.0.0.0");
