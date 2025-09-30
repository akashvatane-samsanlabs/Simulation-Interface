# RS-485 ↔ Node.js ↔ React Starter

This project lets your **React app** talk to an **RS-485 serial device** via a **Node.js backend**.  
Backend uses `serialport` to read/write bytes and a WebSocket to stream data to/from the browser.

## What’s inside
```
rs485-react-starter/
  backend/        # Node.js server (serial + WebSocket + optional Modbus demo)
  frontend/       # Vite + React app
```

## Prerequisites
- Node.js **v18+** (LTS 20 recommended)
- A USB-RS485 adapter installed (Windows: shows as COMx; Linux: /dev/ttyUSB0)
- Your device’s serial settings (baud, parity, stop bits)

## 1) Configure backend
```bash
cd backend
cp .env.example .env
# edit .env to set SERIAL_PORT (e.g., COM5 or /dev/ttyUSB0) and baud/parity
npm install
npm run dev
# -> http://localhost:8080/health
# -> WebSocket on ws://localhost:8081
```

> If your RS-485 dongle requires manual **RTS** toggling for TX enable, set `SERIAL_USE_RTS=1` in `.env`. Most adapters auto-handle this, so keep it 0 unless needed.

## 2) Run frontend
```bash
cd ../frontend
cp .env.example .env
npm install
npm run dev
# opens http://localhost:5173
```

Use the UI to send **HEX** frames (e.g., a Modbus RTU request) or **ASCII** commands. Incoming bytes appear in the log (hex + ASCII).

## Optional: Modbus RTU helper
If your device speaks **Modbus RTU**, you can enable a quick REST helper:
- Set `MODBUS_ENABLED=1` in `backend/.env` and adjust `MODBUS_UNIT_ID`
- Restart backend
- Try: `GET http://localhost:8080/modbus/holding-registers?address=0&length=2`

## Tips
- Windows: check COM port via Device Manager → Ports (COM & LPT).
- Linux: `dmesg | grep tty` after plugging the dongle.
- Ensure bus termination (120 Ω) and biasing according to your RS-485 topology.
- Half-duplex: only one side should talk at a time. The starter queues writes and drains before releasing RTS (if enabled).

## Security
This starter opens WebSocket on localhost without auth (for local dev). If exposing remotely, put it behind a secure server with TLS and authentication.

## Troubleshooting
- **EACCES / Permission denied** (Linux/macOS): run as a user with serial permissions (e.g., `sudo usermod -a -G dialout $USER`, then re-login).
- **Nothing received**: verify baud/parity/stop bits, check wiring (A/B polarity), and confirm the dongle supports auto direction.
- **CRC for Modbus**: the HEX example assumes you already include the proper CRC in your request when using the raw HEX sender.
