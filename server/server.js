
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import OpenAI from "openai";

dotenv.config();

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.get("/", (req, res) => {
  res.send("CoolRouteAI Backend is running!");
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        error: "Pesan tidak boleh kosong",
      });
    }

    const response = await openai.responses.create({
      model: "gpt-4.1-mini",
      instructions:
        "Kamu adalah CoolRoute AI, asisten cerdas yang membantu pengguna memahami rute, cuaca panas, pohon, keteduhan, dan perjalanan. Jawab dalam bahasa Indonesia dengan ramah. Jangan mengarang data cuaca atau kondisi jalan secara real-time.",
      input: message,
    });

    res.json({
      reply: response.output_text,
    });
  } catch (error) {
    console.error("OpenAI Error:", error.message);

    res.status(500).json({
      error: "Maaf, AI Agent sedang mengalami masalah.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`CoolRouteAI Backend berjalan di http://localhost:${PORT}`);
});
