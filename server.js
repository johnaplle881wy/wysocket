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
        origin: "*",
        methods: ["GET", "POST"]
    }
});

const onlineUsers = new Map();  
 
const validUsers = new Map([
    ["user1_token", { username: "User1", role: "user" }],
    ["user2_token", { username: "User2", role: "user" }],
    ["admin_token", { username: "Admin", role: "admin" }]
]);
 
const availableActions = [
    { type: "notification", message: "Welcome to the platform!" },
    { type: "alert", message: "Check out our new features" },
    { type: "message", text: "Don't forget to complete your profile" },
    { type: "tip", content: "You can customize your settings anytime" },
    { type: "update", info: "New version available" }
];

io.on("connection", (socket) => {
    console.log("Client connected:", socket.id);
    
    let isAuthenticated = false;
    
    socket.on("authenticate", (data) => {
        const token = data?.token;
        const username = data?.username; 
        if (isAuthenticated || socket.user) {
            socket.emit("auth_status", { 
                success: false, 
                message: "Already authenticated" 
            });
            return;
        } 
        if (!token) {
            socket.emit("auth_status", { 
                success: false, 
                message: "Authentication required. Please provide a valid token." 
            });
            console.log(`Connection rejected: No token provided from ${socket.id}`);
            return;
        }
         
        const userInfo = validUsers.get(token);
        if (!userInfo) {
            socket.emit("auth_status", { 
                success: false, 
                message: "Invalid token. Authentication failed." 
            });
            console.log(`Connection rejected: Invalid token from ${socket.id}`);
            return;
        }
         
        isAuthenticated = true;
        socket.user = {
            type: "auth",
            name: username || userInfo.username,
            role: userInfo.role,
            token: token
        };
        
        onlineUsers.set(socket.id, socket.user);
         
        socket.emit("auth_status", { 
            success: true, 
            message: "Authentication successful",
            user: socket.user
        });
        
        console.log(`${socket.user.name} (${socket.user.role}) authenticated and connected`);
         
        broadcastUserList();
         
        sendActionsToUser(socket);
        
    });
    
    socket.on("send_message", (data) => { 
        if (!isAuthenticated || !socket.user) {
            socket.emit("error", { message: "Not authenticated" });
            return;
        }
        
        const user = onlineUsers.get(socket.id);
        if (!user) return;
        
        const messagePayload = {
            from: user.name,
            message: data.message,
            timestamp: new Date(),
            role: user.role
        };
        
        console.log("Message from", user.name, ":", messagePayload);
         
        io.emit("receive_message", messagePayload);
    });
    
    socket.on("admin_action", (data) => { 
        if (!isAuthenticated || !socket.user) {
            socket.emit("error", { message: "Not authenticated" });
            return;
        }
        
        const user = onlineUsers.get(socket.id); 
        if (user.role !== "admin") {
            socket.emit("error", { message: "Unauthorized: Admin privileges required" });
            console.log(`Unauthorized admin action attempt by ${user.name}`);
            return;
        }
        
        const { targetUsername, action, payload } = data;
        
        console.log("Admin Action by", user.name, ":", data);
        
        if (!targetUsername) { 
            io.emit("action_to_user", {
                action,
                payload,
                from: user.name
            });
            console.log("Action sent to ALL users");
            return;
        } 
        let found = false;
        for (let [socketId, targetUser] of onlineUsers.entries()) {
            if (targetUser.name === targetUsername) {
                io.to(socketId).emit("action_to_user", {
                    action,
                    payload,
                    from: user.name
                });
                console.log(`Action sent to ${targetUsername}`);
                found = true;
                break;
            }
        }
        
        if (!found) {
            socket.emit("error", { message: "User not found" });
            console.log("User not found:", targetUsername);
        }
    });
     
    socket.on("trigger_actions", (data) => {
        if (!isAuthenticated || !socket.user) {
            socket.emit("error", { message: "Not authenticated" });
            return;
        }
        
        const user = onlineUsers.get(socket.id);
        
        if (user.role !== "admin") {
            socket.emit("error", { message: "Unauthorized: Admin privileges required" });
            return;
        }
        
        const { targetUsername, actionType } = data;
        
        if (targetUsername) {
            // Send specific action to specific user
            for (let [socketId, targetUser] of onlineUsers.entries()) {
                if (targetUser.name === targetUsername) {
                    sendSpecificAction(socketId, actionType);
                    socket.emit("action_result", { 
                        success: true, 
                        message: `Action ${actionType} sent to ${targetUsername}` 
                    });
                    break;
                }
            }
        } else {
            // Send specific action to all users
            broadcastActionToAll(actionType);
            socket.emit("action_result", { 
                success: true, 
                message: `Action ${actionType} sent to all users` 
            });
        }
    });
    
    socket.on("disconnect", () => {
        const user = onlineUsers.get(socket.id);
        if (user) {
            console.log(`${user.name} (${user.role}) disconnected`);
            onlineUsers.delete(socket.id);
            broadcastUserList();
        } else {
            console.log("Unauthenticated client disconnected:", socket.id);
        }
    });
}); 
function sendActionsToUser(socket) {
    let delay = 1000; 
    
    availableActions.forEach((action, index) => {
        setTimeout(() => {
            if (socket.connected && socket.user) {
                socket.emit("action_to_user", {
                    action: action.type,
                    payload: action,
                    timestamp: new Date(),
                    sequence: index + 1,
                    total: availableActions.length
                });
                console.log(`Sent ${action.type} action to ${socket.user.name}`);
            }
        }, delay);
        
        delay += 2000; // Add 2 seconds between each action
    });
}

// Function to send specific action to a user
function sendSpecificAction(socketId, actionType) {
    const action = availableActions.find(a => a.type === actionType);
    if (action) {
        io.to(socketId).emit("action_to_user", {
            action: action.type,
            payload: action,
            timestamp: new Date(),
            triggered: true
        });
    }
}

// Function to broadcast a specific action to all users
function broadcastActionToAll(actionType) {
    const action = availableActions.find(a => a.type === actionType);
    if (action) {
        io.emit("action_to_user", {
            action: action.type,
            payload: action,
            timestamp: new Date(),
            broadcast: true
        });
    }
} 
function broadcastUserList() {
    const users = Array.from(onlineUsers.values());
    io.emit("admin_user_list", users);
}

app.get("/", (req, res) => {
    res.send("Socket.IO Server - Authenticated Users Only");
});

app.get("/users", (req, res) => {
    const users = Array.from(onlineUsers.values());
    res.json({ 
        total: users.length,
        users: users 
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log("Server running on port", PORT);
    console.log("Available actions for authenticated users:", availableActions.map(a => a.type));
});
