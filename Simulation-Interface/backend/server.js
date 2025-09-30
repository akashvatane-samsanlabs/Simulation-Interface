import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { SerialPort } from 'serialport';
import { WebSocketServer } from 'ws';

// --- Config ---
const HTTP_PORT = 8080;
const WS_PORT = 8081;
const SERIAL_PORT = process.platform === 'win32' ? 'COM3' : '/dev/ttyUSB0';
const BAUD_RATE = 9600;

// --- Hex response values for each floor state ---
const HEX_IDLE = {
  0: "20030E0000000000080000000001EE0000A146",
  1: "20030E0000000100160000000001EE0000241A",
  2: "20030E0000000200500000000001EE0000313D",
  3: "20030E0000000301E20000000001EE000048A3",
  4: "20030E00000004048F0000000001ED00004255",
  5: "20030E0000000504A00000000001ED00009E98",
  6: "20030E0000000605D80000000001EE0000321B",
};

const HEX_MOVING = {
  0: "20030E0000000000080000000001EE00000BD0",
  1: "20030E000000010016FFB5FBF101EE0000AF3F",
  2: "20030E000000020050FFB5FBF101EE0000F2AC",
  3: "20030E0000000301E2FF9CFA8901ED0000622B",
  4: "20030E00000004048F003402D101EE00003A66",
  5: "20030E0000000504A0FF9CFA8901ED00004410",
  6: "20030E0000000605D80000000001EE0000321B",
};

// --- Lift State ---
let currentFloor = 0;
let targetFloor = 0;
let isMoving = false;
let direction = "↑";
let doors = "closed";
let previousFloor = 0;

// --- Express ---
const app = express();
app.use(cors());
app.use(express.json());
app.listen(HTTP_PORT, () => {
  console.log(`[http] Listening on http://localhost:${HTTP_PORT}`);
});

// --- WebSocket ---
const wss = new WebSocketServer({ port: WS_PORT });
console.log(`[ws] Listening on ws://localhost:${WS_PORT}`);

function broadcast(msg) {
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(JSON.stringify(msg));
    }
  }
}

// --- SerialPort ---
let port = new SerialPort({ path: SERIAL_PORT, baudRate: BAUD_RATE });

port.on("open", () => {
  console.log(`[serial] Port ${SERIAL_PORT} opened successfully`);
});

port.on("error", (err) => {
  console.error(`[serial] Error on port ${SERIAL_PORT}:`, err.message);
});

port.on("data", (data) => {
  const hex = data.toString("hex").toUpperCase();
  console.log(`[serial] Received raw data: ${hex}`);

  const expectedRequest = "20030000000702B9";

  if (hex === expectedRequest) {
    let responseHex;
    if (isMoving) {
      responseHex = HEX_MOVING[currentFloor];
    } else {
      responseHex = HEX_IDLE[currentFloor];
    }

    console.log(`[serial] Sending HEX: ${responseHex} | Floor=${currentFloor}, Moving=${isMoving}`);
    writeSerial(Buffer.from(responseHex, "hex"));
  }
});

async function writeSerial(buf) {
  return new Promise((resolve, reject) => {
    port.write(buf, (err) => {
      if (err) {
        console.error("[serial] Write failed:", err.message);
        reject(err);
      } else {
        console.log("[serial] Write successful");
        resolve();
      }
    });
  });
}

// Move the lift step-by-step. IMPORTANT: final floor sends arrival (idle) immediately
function moveLift(target) {
  // 🚫 Ignore if already moving
  if (isMoving) return;

  // 🚫 Ignore if doors open
  if (doors === "open") {
    console.log("[sim] Ignored request → doors are open");
    return;
  }

  // 🚫 Ignore if same floor
  if (target === currentFloor) {
    console.log(`[sim] Already at floor ${currentFloor}, no movement`);
    return;
  }

  targetFloor = target;
  isMoving = true;
  doors = "closed";

  const step = targetFloor > currentFloor ? 1 : -1;
  direction = step > 0 ? "↑" : "↓";

  console.log(`[sim] Moving from ${currentFloor} → ${targetFloor}`);

  const interval = setInterval(() => {
    previousFloor = currentFloor;
    currentFloor += step;

    // ✅ Reached target → stop
    if (currentFloor === targetFloor) {
      clearInterval(interval);
      isMoving = false;
      console.log(`[sim] Arrived at target floor ${currentFloor}`);

      // 🚪 doors open at arrival
      doors = "open";
      broadcast({
        type: "floorUpdate",
        currentFloor,
        previousFloor,
        direction,
        state: "idle",
        doors: "open",
      });

      // 🚪 close doors after 2s
      setTimeout(() => {
        doors = "closed";
        broadcast({
          type: "floorUpdate",
          currentFloor,
          previousFloor: currentFloor,
          direction,
          state: "idle",
          doors: "closed",
        });
      }, 2000);

      return; // ⛔ stop here
    }

    // Still moving → send update
    broadcast({
      type: "floorUpdate",
      currentFloor,
      previousFloor,
      direction,
      state: "moving",
      doors: "closed",
    });
    console.log(`[sim] Tick -> moved to floor ${currentFloor} (still moving to ${targetFloor})`);
  }, 1000);
}



// --- WS connection handling ---
wss.on("connection", (ws) => {
  console.log("[ws] Client connected");

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      console.log("[ws] Received from client:", msg);
      if (msg.type === "moveToFloor" && doors === "closed" && !isMoving) {
        moveLift(msg.targetFloor);
      } else {
        console.log("[ws] Unknown client message type:", msg.type);
      }
    } catch (e) {
      console.error("[ws] Error parsing client message:", e.message);
    }
  });

  // initial sync for new client
  ws.send(
    JSON.stringify({
      type: "floorUpdate",
      currentFloor,
      previousFloor,
      direction,
      isMoving,
      isArrived: false,
      doors,
    })
  );
});