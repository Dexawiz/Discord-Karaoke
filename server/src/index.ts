import express from "express";

const app = express();
const PORT = 3000;

app.use(express.json());

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        service: "discord-karaoke"
    });
});

app.get("/api/info", (req, res) => {
    res.json({
        name: "discord-karaoke",
        version: "2.0.0",
        description: "A karaoke bot for Discord",
    });
});


app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
