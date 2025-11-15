const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

app.use(cors());
app.use(express.static("public"));

// Required for Fly.io
const PORT = process.env.PORT || 8080;
const HOST = "0.0.0.0";

// In-memory data
let users = {};              // socket.id -> { username, isMod }
let bannedUsers = new Set();
let polls = [];

// Hardcoded moderators
const MODS = {
  "admin": "password123",
  "swarup": "modlowtide"
};

io.on("connection", socket => {
  console.log("New connection:", socket.id);

  // LOGIN
  socket.on("login", ({ username, password }) => {
    if (!username) return;

    if (bannedUsers.has(username)) {
      socket.emit("banned");
      return;
    }

    const isMod = MODS[username] && MODS[username] === password;
    users[socket.id] = { username, isMod };

    socket.emit("loginSuccess", {
      username,
      isMod,
      id: socket.id
    });

    io.emit("userJoined", username);

    socket.emit("loadPolls", polls);
    io.emit("updateUsers", Object.entries(users).map(([id, u]) => ({ id, username: u.username })));

    console.log(`${username} joined (${isMod ? "Moderator" : "User"})`);
  });

  // CHAT
  socket.on("message", msg => {
    const user = users[socket.id];
    if (!user || bannedUsers.has(user.username)) return;
    io.emit("message", { user: user.username, text: msg });
  });

  // BAN
  socket.on("banUser", target => {
    const mod = users[socket.id];
    if (mod?.isMod) {
      bannedUsers.add(target);
      io.emit("userBanned", target);
      console.log(`${target} banned by ${mod.username}`);
    }
  });

  // POLLS
  socket.on("newPoll", poll => {
    polls.push(poll);
    io.emit("newPoll", poll);
  });

  socket.on("pollUpdate", updatedPoll => {
    const index = polls.findIndex(p => p.id === updatedPoll.id);
    if (index !== -1) polls[index] = updatedPoll;
    io.emit("pollUpdate", updatedPoll);
  });

  // MESSAGE IN A BOTTLE
  socket.on("sendBottle", bottle => {
    const recipient = io.sockets.sockets.get(bottle.to);
    if (recipient) {
      recipient.emit("receiveBottle", bottle);
      console.log(`Bottle sent ${bottle.from} → ${bottle.to}`);
    }
  });

  socket.on("disconnect", () => {
    const user = users[socket.id];
    if (user) {
      io.emit("userLeft", user.username);
      delete users[socket.id];
      io.emit("updateUsers", Object.entries(users).map(([id, u]) => ({ id, username: u.username })));
      console.log(`${user.username} disconnected`);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`🌴 Low Tide server running on ${HOST}:${PORT}`);
});
