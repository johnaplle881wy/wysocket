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
let guestCounter = 1;
const onlineUsers = new Map(); 

io.on("connection", (socket) => {

    console.log("Client connected:", socket.id); 
    socket.on("authenticate", (data) => {

        const token = data?.token;

        if (!token) { 
            const guestName = "Guest " + guestCounter++;
            socket.user = {
                type: "guest",
                name: guestName
            };

            console.log(`${guestName} connected`);

            io.emit("user_status_update", {
                message: `${guestName} connected`
            });

        } else { 
            const username = data.username || "UnknownUser";

            socket.user = {
                type: "auth",
                name: username
            };

            console.log(`${username} connected with token`);

            io.emit("user_status_update", {
                message: `${username} connected`
            });
        }

        onlineUsers.set(socket.id, socket.user);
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
    socket.on("disconnect", () => {

        const user = onlineUsers.get(socket.id);

        if (user) {
            console.log(`${user.name} disconnected`);

            io.emit("user_status_update", {
                message: `${user.name} disconnected`
            });

            onlineUsers.delete(socket.id);
        }

    });

}); 
app.get("/", (req, res) => {
    res.send("Not Found, Found");
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log("Server running on port", PORT);
});
