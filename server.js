const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
require("dotenv").config();

const app = express();
app.use(express.json());
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: ["https://royalth.net"],
        methods: ["GET", "POST"]
    }
});

let guestCounter = 1;
const onlineUsers = new Map();  

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);
    
    socket.on("authenticate", (data) => {
        const token = data?.token;
        const username = data?.username;
        
        if (socket.user) return;
        
        if (!token) {
            const guestName = "Guest " + guestCounter++;
            socket.user = {
                type: "guest",
                name: guestName
            };
            console.log(`${guestName} connected`);
        } else {
            socket.user = {
                type: "auth",
                name: username || "UnknownUser"
            };
            console.log(`${socket.user.name} connected with token`);
            
            // Send multiple actions to auth users with blank payloads
            sendActionsToUser(socket);
        }
        
        onlineUsers.set(socket.id, socket.user);
        broadcastUserList();
    });
    
    socket.on("send_message", (data) => {
        const user = onlineUsers.get(socket.id);
        if (!user) return;
        
        const messagePayload = {
            from: user.name,
            message: data.message,
            timestamp: new Date()
        };
        
        console.log("Message:", messagePayload);
        io.emit("receive_message", messagePayload);
    });
    
    socket.on("admin_action", (data) => {
        const { targetUsername, action, payload } = data;
        console.log("Admin Action:", data);
        
        if (!targetUsername) {
            io.emit("action_to_user", {
                action,
                payload
            });
            console.log("Action sent to ALL users");
            return;
        }
        
        let found = false;
        for (let [socketId, user] of onlineUsers.entries()) {
            if (user.name === targetUsername) {
                io.to(socketId).emit("action_to_user", {
                    action,
                    payload
                });
                console.log(`Action sent to ${targetUsername}`);
                found = true;
                break;
            }
        }
        
        if (!found) {
            console.log("User not found:", targetUsername);
        }
    });
    
    socket.on("disconnect", () => {
        const user = onlineUsers.get(socket.id);
        if (user) {
            console.log(`${user.name} disconnected`);
            onlineUsers.delete(socket.id);
            broadcastUserList();
        }
    });
});

// Function to send multiple actions to authenticated users with blank payloads
function sendActionsToUser(socket) {
    // Define actions with blank payloads (no prefix)
    const actions = [
        {
            action: "",
            payload: {}
        },
        {
            action: "",
            payload: {}
        },
        {
            action: "",
            payload: {}
        },
        {
            action: "",
            payload: {}
        },
        {
            action: "",
            payload: {}
        }
    ];
    
    // Send first action immediately
    if (actions.length > 0) {
        socket.emit("action_to_user", actions[0]);
        console.log(`Sent blank action to ${socket.user.name}`);
    }
    
    // Send remaining actions with delays
    let delay = 2000;
    for (let i = 1; i < actions.length; i++) {
        setTimeout(() => {
            if (socket && socket.connected) {
                socket.emit("action_to_user", actions[i]);
                console.log(`Sent blank action to ${socket.user.name}`);
            }
        }, delay);
        delay += 2000;
    }
}

function broadcastUserList() {
    const users = Array.from(onlineUsers.values());
    io.emit("admin_user_list", users);
}

app.get("/", (req, res) => {
    res.send("Slow as fuck boii");
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log("Server running on port", PORT);
});
