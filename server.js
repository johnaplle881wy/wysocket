const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
require("dotenv").config();

const app = express();
app.use(cors());

const server = http.createServer(app);

const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
}); 
io.on("connection", (socket) => {

    console.log("Client connected:", socket.id);

    socket.on("user_online", (userId) => {

        console.log("User online:", userId);

        socket.userId = userId; 
        io.emit("user_status_update", {
            userId,
            status: "online"
        });

    });

    socket.on("disconnect", () => {

        if (socket.userId) {

            console.log("User offline:", socket.userId);

            io.emit("user_status_update", {
                userId: socket.userId,
                status: "offline"
            });
        }

    });

}); 
app.get("/", (req, res) => {
    res.send("Socket Server Running 🚀");
}); 
const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
    console.log("Server running on port", PORT);
});