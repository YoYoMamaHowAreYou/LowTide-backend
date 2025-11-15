const socket = io("https://YOUR-RENDER-APP.onrender.com");


let username = "";
let isMod = false;
let polls = [];
let bottles = [];
let lastBottleSent = 0;
let toxicityModel;

window.users = [];
window.myUserId = null;

const threshold = 0.85;

// LOAD TOXICITY MODEL
async function loadToxicityModel() {
  toxicityModel = await toxicity.load(threshold);
  console.log("Toxicity model loaded.");
}
loadToxicityModel();

async function isToxic(text) {
  if (!toxicityModel) return false;
  const predictions = await toxicityModel.classify([text]);
  return predictions.some(p => p.results[0].match);
}


// ---- LOGIN ----
function login() {
  const userInput = document.getElementById("username").value.trim();
  const pass = prompt("Enter password (leave blank if not mod):") || "";
  socket.emit("login", { username: userInput, password: pass });
}

socket.on("loginSuccess", data => {
  username = data.username;
  isMod = data.isMod;
  window.myUserId = data.id;

  document.getElementById("login-card").style.display = "none";
  document.getElementById("main-container").style.display = "flex";

  if (isMod) {
    document.getElementById("mod-controls").style.display = "block";
  }
});

socket.on("updateUsers", list => {
  window.users = list;  // Already contains { id, username }
});


// ---- CHAT ----
function addSystemMessage(text) {
  const div = document.createElement("div");
  div.classList.add("message");
  div.style.background = "#ffd6a5";
  div.innerText = text;
  document.getElementById("messages").appendChild(div);
}

socket.on("message", msg => {
  const div = document.createElement("div");
  div.classList.add("message");
  div.innerHTML = `<strong>${msg.user}:</strong> ${msg.text}`;
  document.getElementById("messages").appendChild(div);
});

socket.on("userJoined", name => addSystemMessage(`${name} joined.`));
socket.on("userLeft", name => addSystemMessage(`${name} left.`));
socket.on("userBanned", name => addSystemMessage(`${name} was banned.`));
socket.on("banned", () => alert("You are banned from Low Tide 🌴"));

async function sendMessage() {
  const input = document.getElementById("message-input");
  const msg = input.value.trim();
  if (!msg) return;

  if (await isToxic(msg)) return alert("That message is toxic 😬");

  socket.emit("message", msg);
  input.value = "";
}

function logout() { window.location.reload(); }
function banUser() {
  const target = prompt("Enter username to ban:");
  if (target) socket.emit("banUser", target);
}


// ---- POLLS ----
socket.on("loadPolls", serverPolls => {
  polls = serverPolls;
  renderPolls();
});

socket.on("newPoll", poll => {
  polls.push(poll);
  renderPolls();
});

socket.on("pollUpdate", upd => {
  const i = polls.findIndex(p => p.id === upd.id);
  if (i !== -1) polls[i] = upd;
  renderPolls();
});

async function createPoll() {
  const question = document.getElementById("pollQuestion").value.trim();
  const options = document.getElementById("pollOptions")
    .value.split(",").map(o => o.trim()).filter(o => o);

  if (!question || options.length < 2)
    return alert("Enter a question + at least 2 options!");

  if (await isToxic(question)) return alert("Toxic poll question 😬");
  for (let opt of options)
    if (await isToxic(opt)) return alert("One of the options is toxic 😬");

  const poll = {
    id: Date.now(),
    question,
    options,
    votes: Array(options.length).fill(0)
  };

  socket.emit("newPoll", poll);

  document.getElementById("pollQuestion").value = "";
  document.getElementById("pollOptions").value = "";
}

function renderPolls() {
  const container = document.getElementById("pollContainer");
  container.innerHTML = "";

  polls.forEach(poll => {
    const card = document.createElement("div");
    card.className = "poll-card";

    let html = `<h3>${poll.question}</h3>`;
    poll.options.forEach((opt, i) => {
      html += `<button class="poll-btn" onclick="vote(${poll.id},${i})">
                 ${opt} (${poll.votes[i]})
               </button>`;
    });

    card.innerHTML = html;
    container.appendChild(card);
  });
}

function vote(pollId, index) {
  const poll = polls.find(p => p.id === pollId);
  if (!poll) return;

  poll.votes[index]++;
  renderPolls();
  socket.emit("pollUpdate", poll);
}


// ---- MESSAGE IN A BOTTLE ----
async function sendBottle() {
  const message = document.getElementById("bottleInput").value.trim();
  if (!message) return alert("Type something!");

  if (await isToxic(message)) return alert("Toxic message 😬");

  const now = Date.now();
  if (now - lastBottleSent < 24 * 60 * 60 * 1000)
    return alert("Only one bottle per 24h!");

  if (window.users.length < 2)
    return alert("No one else online 😔");

  const candidates = window.users.filter(u => u.id !== window.myUserId);
  if (candidates.length === 0) return alert("No valid recipient 😔");

  const recipient = candidates[Math.floor(Math.random() * candidates.length)];

  const bottle = {
    from: "Anonymous",
    to: recipient.id,
    message,
    timestamp: now
  };

  socket.emit("sendBottle", bottle);

  lastBottleSent = now;
  document.getElementById("bottleInput").value = "";
  alert("Bottle sent! 🌊");
}

socket.on("receiveBottle", bottle => {
  bottles.push(bottle);
  renderBottles();
});

function renderBottles() {
  const list = document.getElementById("bottleList");
  list.innerHTML = "";

  bottles.forEach(b => {
    const li = document.createElement("li");
    li.textContent = `${b.message} — 🌊 Anonymous`;
    list.appendChild(li);
  });
}
